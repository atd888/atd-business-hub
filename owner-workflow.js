/* Owner-only follow-ups, private photos, aggregate counts and record exports. */
(()=>{'use strict';
 const $=id=>document.getElementById(id),endpoint='https://ujopvetvzfxgcxrphonx.supabase.co/functions/v1/atd-enquiry-tools';
 const today=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);};
 let loading=false;
 async function call(body){if(!currentUser||!supabaseClient)throw new Error('Sign in first.');const {data:{session}}=await supabaseClient.auth.getSession();if(!session)throw new Error('Please sign in again.');const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',apikey:configValues().key,Authorization:'Bearer '+session.access_token},body:JSON.stringify(body),credentials:'omit',signal:AbortSignal.timeout(25000)});const result=await response.json();if(!response.ok||!result.ok)throw new Error(result.error||'ATD service unavailable');return result;}
 const panel=document.createElement('section');panel.className='card atd-priorities';panel.innerHTML='<div class="sectionhead"><h2>Needs your attention</h2><button class="btn secondary small" id="refreshPriorities" type="button">Refresh enquiries</button></div><div id="prioritySummary"></div><h3>Follow-ups</h3><p class="muted">Private reminders only. Nothing is emailed or booked automatically.</p><div id="ownerFollowups"></div>';
 $('dashboard').insertBefore(panel,$('dashboard').children[1]);
 const insights=document.createElement('section');insights.className='card atd-insights';insights.innerHTML='<div class="sectionhead"><h2>Where enquiries come from</h2><button class="btn secondary small" id="refreshInsights" type="button">Refresh figures</button></div><p class="muted">Last 30 days · aggregate activity counts, not unique people. Tracking starts with this release. Visitors who opt out are not included in browsing counts; confirmed enquiries are counted once by the server.</p><div id="insightResults" role="status">Use Refresh figures to load.</div>';$('dashboard').append(insights);
 const backup=document.createElement('section');backup.className='card';backup.innerHTML='<h3>Back up live enquiry records</h3><p>Download your cloud business records, website enquiries, photo index and activity totals. This includes private client details—keep the file in your private backup folder. It excludes sign-in accounts, server secrets and photo files.</p><button class="btn secondary" type="button" id="exportCloudRecords">Download business-record snapshot</button><p id="cloudBackupStatus" role="status"></p>';$('settings').append(backup);
 function reminders(){return state.calendar.filter(x=>x.type==='Follow-up'&&!x.done).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));}
 function render(){
  if(!currentUser){$('prioritySummary').textContent='Sign in to load your work.';$('ownerFollowups').replaceChildren();$('insightResults').textContent='Sign in to view figures.';return;}
  const rows=typeof bookingRows==='undefined'?[]:bookingRows,ready=rows.filter(x=>x.status==='pending'&&ATDOwnerScope.requestPurpose(x).type!=='appointment'&&ATDOwnerScope.verificationState(x).canQuote&&!state.quotes.some(q=>q.bookingRequestId===x.id));
  const sent=state.quotes.filter(x=>x.type==='Quotation'&&x.status==='Sent'),due=reminders().filter(x=>x.date<=today());
  $('prioritySummary').innerHTML='<div class="enquiry-overview"><div><strong>'+ready.length+'</strong><span>Website enquiries needing a quote</span></div><div><strong>'+sent.length+'</strong><span>Sent quotations awaiting a reply</span></div><div><strong>'+due.length+'</strong><span>Follow-ups due</span></div></div><button class="btn secondary" type="button" data-workflow-goto="bookings">Review website enquiries</button> <button class="btn secondary" type="button" data-workflow-goto="quotes">Review quotations</button>';
  $('ownerFollowups').innerHTML=reminders().length?reminders().map(x=>'<div class="workflow-reminder"><div><strong>'+esc(x.title)+'</strong><p>'+esc(x.date)+(x.date<today()?' · Overdue':x.date===today()?' · Today':'')+'</p><p>'+esc(x.notes||'')+'</p></div><button class="btn secondary small" type="button" data-followup-done="'+esc(x.id)+'">Mark done</button></div>').join(''):'<p class="muted">No open follow-ups. Add a reminder from a website enquiry.</p>';
  const jobs=state.calendar.filter(x=>x.type!=='Follow-up'&&!x.done&&x.date>=today()).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,5);
  $('dashJobs').innerHTML=jobs.length?jobs.map(x=>'<div class="workflow-reminder"><strong>'+esc(x.title)+'</strong><span>'+esc(x.date)+' · '+esc(x.customer||x.type||'')+'</span></div>').join(''):'<p class="muted">No upcoming jobs scheduled.</p>';
  document.querySelectorAll('.website-enquiry').forEach(card=>{if(card.querySelector('.workflow-controls'))return;const request=card.querySelector('[data-request]')?.dataset.request;if(!request)return;
   const controls=document.createElement('div');controls.className='workflow-controls';controls.innerHTML='<button class="btn secondary" type="button" data-view-private-photos="'+esc(request)+'">View attached photos</button><details><summary>Add a follow-up reminder</summary><form data-reminder-for="'+esc(request)+'"><label>Follow-up date<input type="date" name="date" required min="'+today()+'"></label><label>Private note<input name="note" maxlength="300" placeholder="For example: discuss the project scope"></label><button class="btn secondary" type="submit">Save reminder</button><p role="status"></p></form></details><div class="private-enquiry-photos" role="status"></div>';card.append(controls);
  });
 }
 const previousDashboard=renderDashboard;renderDashboard=function(){previousDashboard();render();};
 const previousRequests=renderBookingRequests;renderBookingRequests=function(){previousRequests();render();};
 document.addEventListener('click',async event=>{
  const goto=event.target.closest('[data-workflow-goto]');if(goto){showPage(goto.dataset.workflowGoto);return;}
  const done=event.target.closest('[data-followup-done]');if(done&&currentUser){const item=state.calendar.find(x=>x.id===done.dataset.followupDone&&x.type==='Follow-up');if(item){item.done=true;persist('calendar');}return;}
  const photos=event.target.closest('[data-view-private-photos]');if(!photos||!currentUser)return;const host=photos.closest('.workflow-controls').querySelector('.private-enquiry-photos');host.textContent='Loading private photos…';photos.disabled=true;
  try{const result=await call({action:'owner_photos',request_id:photos.dataset.viewPrivatePhotos});host.replaceChildren();if(!result.photos.length)host.textContent='No photos attached to this enquiry.';for(const [i,p]of result.photos.entries()){const url=new URL(p.url);if(url.origin!=='https://ujopvetvzfxgcxrphonx.supabase.co')throw new Error('Unexpected photo address');const a=document.createElement('a');a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';const image=document.createElement('img');image.src=url.href;image.alt='Private project photo '+(i+1);image.loading='lazy';a.append(image);host.append(a);}if(result.photos.length){const note=document.createElement('p');note.textContent='Private links expire after five minutes. Use View attached photos to refresh.';host.append(note);}}
  catch(error){host.textContent=error.message;}finally{photos.disabled=false;}
 });
 $('bookingTable').addEventListener('submit',event=>{const form=event.target.closest('[data-reminder-for]');if(!form||!currentUser)return;event.preventDefault();if(!form.reportValidity())return;const row=bookingRows.find(x=>x.id===form.dataset.reminderFor);if(!row)return;const date=form.elements.date.value;if(date<today()){form.querySelector('[role=status]').textContent='Choose today or a future date.';return;}const duplicate=reminders().find(x=>x.bookingRequestId===row.id&&x.date===date);if(duplicate){form.querySelector('[role=status]').textContent='A reminder is already saved for this enquiry on that date.';return;}state.calendar.push({id:id(),title:'Follow up — '+row.customer_name,date,type:'Follow-up',customer:row.customer_name,bookingRequestId:row.id,notes:form.elements.note.value.trim(),done:false});persist('calendar');});
 async function refresh(){if(!currentUser||loading)return;loading=true;try{await loadBookingRequests();render();}finally{loading=false;}}
 $('refreshPriorities').addEventListener('click',refresh);
 $('refreshInsights').addEventListener('click',async()=>{const host=$('insightResults');host.textContent='Loading…';try{const r=await call({action:'owner_counts'}),totals={};for(const row of r.counts){totals[row.source]||={};totals[row.source][row.event]=(totals[row.source][row.event]||0)+Number(row.total);}host.innerHTML=table(['Source','Page views','Form starts','Enquiries saved','Email confirmed'],['google','instagram','youtube','facebook','chatgpt','other','direct'].map(source=>'<tr><th>'+(source==='chatgpt'?'ChatGPT':source[0].toUpperCase()+source.slice(1))+'</th>'+['page_view','form_start','enquiry_saved','email_confirmed'].map(event=>'<td>'+(totals[source]?.[event]||0)+'</td>').join('')+'</tr>'));}catch(error){host.textContent=error.message;}});
 $('exportCloudRecords').addEventListener('click',async()=>{const status=$('cloudBackupStatus');status.textContent='Reading cloud records…';try{const result=await call({action:'owner_export'});const blob=new Blob([JSON.stringify(result,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='ATD-private-business-records-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);status.textContent='Snapshot downloaded. Keep it private with your source and photo backups. This is not a complete Supabase project restore backup.';}catch(error){status.textContent=error.message;}});
 window.addEventListener('atd:session-changed',()=>{render();if(currentUser)refresh();});
 render();if(currentUser)refresh();
 // Local history of the existing read-only owner export. Independent of cloud sync.
 const historyPanel=document.createElement('section');
 historyPanel.className='card';
 historyPanel.innerHTML='<h3>Automatic daily backups</h3><p>Up to 7 daily business-record snapshots in this browser, encrypted with a key kept here. Runs while signed in and open. Clearing site data removes these copies. Photo files and sign-in accounts are excluded.</p><p id="dailyStatus" role="status"></p><div id="dailyList"></div>';
 $('settings').append(historyPanel);
 const dailyStatus=$('dailyStatus'),dailyList=$('dailyList');
 let active=false;
 function openHistory(user){
  return new Promise((resolve,reject)=>{
   const req=indexedDB.open('atd-hub-history-'+user,1);
   req.onupgradeneeded=()=>req.result.createObjectStore('days');
   req.onsuccess=()=>resolve(req.result);
   req.onerror=()=>reject(req.error);
  });
 }
 function historyOp(db,mode,operation){
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('days',mode);
   tx.onabort=()=>reject(tx.error);
   const request=operation(tx.objectStore('days'));
   tx.oncomplete=()=>resolve(request.result);
  });
 }
 async function readDay(db,day){
  const row=await historyOp(db,'readonly',store=>store.get(day));
  const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:row.iv},row.key,row.bytes);
  const text=new TextDecoder().decode(bytes);
  if(JSON.parse(text).ok!==true)throw Error('Invalid snapshot');
  return text;
 }
 async function downloadDay(user,day){
  let db;
  try{
   if(currentUser?.id!==user)return;
   db=await openHistory(user);
   const text=await readDay(db,day);
   if(currentUser?.id!==user)return;
   const a=document.createElement('a');
   a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));
   a.download='ATD-private-business-records-'+day+'.json';
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }catch{dailyStatus.textContent='Cannot read this copy. Try another date or download live records.';}
  finally{db?.close();}
 }
 async function dailyBackup(){
  const user=currentUser?.id;
  if(!user){dailyList.replaceChildren();dailyStatus.textContent='';return;}
  if(active)return;
  active=true;
  let db;
  try{
   db=await openHistory(user);
   const day=today();
   const dates=()=>historyOp(db,'readonly',store=>store.getAllKeys());
   let days=await dates();
   const display=()=>{
    if(currentUser?.id!==user)return;
    dailyList.replaceChildren();
    for(const date of [...days].reverse()){
     const button=document.createElement('button');
     button.type='button';button.className='btn secondary small';
     button.textContent='Download private JSON · '+date;
     button.onclick=()=>downloadDay(user,date);
     dailyList.append(button);
    }
   };
   display();
   if(!days.includes(day)){
    if(currentUser?.id!==user)return;
    dailyStatus.textContent='Saving today’s snapshot…';
    const result=await call({action:'owner_export'});
    if(currentUser?.id!==user)return;
    if(result.ok!==true||Object.keys(result).length<2)throw Error('Empty export');
    const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(result)));
    if(currentUser?.id!==user)return;
    await historyOp(db,'readwrite',store=>store.put({key,iv,bytes},day));
   }
   await readDay(db,day);
   days=await dates();
   for(const old of days.slice(0,-7))await historyOp(db,'readwrite',store=>store.delete(old));
   days=days.slice(-7);display();
   if(currentUser?.id===user)dailyStatus.textContent='Verified backup · '+day;
  }catch{
   if(currentUser?.id===user)dailyStatus.textContent='Automatic backup unavailable. Download live records above. The Hub will retry.';
  }finally{db?.close();active=false;}
 }
 window.addEventListener('atd:session-changed',dailyBackup);
 setInterval(dailyBackup,3600000);
 dailyBackup();
})();
