/* The mobile enquiry desk uses the Hub's existing signed-in records. */
(() => {
 'use strict';

 const form = $('quickLeadForm');
 const list = $('leadDeskList');
 const status = $('leadDeskStatus');
 const channelNames = {phone: 'Phone call', whatsapp: 'WhatsApp'};
 const sourceNames = {google: 'Google Search or Maps', recommendation: 'Recommendation', instagram: 'Instagram', facebook: 'Facebook', other: 'Other'};
 let contactMethod = '';

 function today() {
  const now = new Date();
  return new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
 }

 function quoteFor(enquiryId) {
  return state.quotes.find(quote => quote.customerEnquiryId === enquiryId && quote.type === 'Quotation' && quote.status !== 'Cancelled');
 }

 function closeForm() {
  form.reset();
  form.classList.add('hidden');
  contactMethod = '';
 }

 function openForm(channel) {
  if (!currentUser || !cloudReady) {
   status.textContent = 'Wait for your signed-in cloud records to load.';
   return;
  }
  if (!form.classList.contains('hidden') && contactMethod === channel) {
   $('leadName').focus();
   return;
  }
  contactMethod = channel;
  status.textContent = '';
  $('quickLeadHeading').textContent = channel === 'phone' ? 'Log a phone enquiry' : 'Log a WhatsApp enquiry';
  form.classList.remove('hidden');
  $('leadName').focus();
 }

 function nextReminder(enquiryId) {
  return state.calendar
   .filter(item => item.customerEnquiryId === enquiryId && item.type === 'Follow-up' && !item.done)
   .sort((a, b) => a.date.localeCompare(b.date))[0];
 }

 function saveReminder(event) {
  event.preventDefault();
  const reminderForm = event.target.closest('[data-lead-reminder]');
  if (!reminderForm || !currentUser || !cloudReady) return;
  const enquiry = state.enquiries.find(item => item.id === reminderForm.dataset.leadReminder);
  const date = reminderForm.elements.date.value;
  if (!enquiry || !date || date < today()) return;
  const existing = nextReminder(enquiry.id);
  if (existing) {
   existing.date = date;
  } else {
   state.calendar.push({id: id(), title: 'Follow up — ' + enquiry.name, date, type: 'Follow-up',
    customer: enquiry.name, customerEnquiryId: enquiry.id, done: false});
  }
  persist('calendar');
  status.textContent = 'Follow-up saved for ' + enquiry.name + '.';
 }

 function quoteEmail(quote) {
  const email = String(quote?.customerEmail || '').trim();
  if (!/^[^\s@?,&#]+@[^\s@?,&#]+\.[^\s@?,&#]+$/.test(email)) return '';
  const subject = 'ATD quotation ' + quote.id;
  const body = 'Hello ' + quote.customer + ',\n\n'
   + 'Thank you for asking ATD to quote for your project. Please see the attached quotation for the scope and payment stages.\n\n'
   + 'Reference: ' + quote.id + '\nTotal: ' + money(quote.total) + '\n\n'
   + 'Please let me know if you have any questions.\n\nLandi\nATD North London Painters';
  return 'mailto:' + encodeURIComponent(email).replace('%40', '@')
   + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
 }

 function render() {
  if (!currentUser || !cloudReady) {
   list.textContent = 'Your enquiries appear after cloud records load.';
   return;
  }
  const open = state.enquiries.filter(item => !['Won', 'Lost'].includes(item.status));
  const rows = open.map(enquiry => ({enquiry, reminder: nextReminder(enquiry.id), quote: quoteFor(enquiry.id)}));
  rows.reverse();
  rows.sort((a, b) => (a.reminder?.date || '9999').localeCompare(b.reminder?.date || '9999'));
  list.innerHTML = rows.map(({enquiry, reminder, quote}) => {
   const meta = [channelNames[enquiry.contactMethod], sourceNames[enquiry.source], enquiry.address].filter(Boolean).join(' · ');
   const phone = String(enquiry.phone || '').replace(/[\s().-]/g, '');
   const call = /^\+?\d{7,15}$/.test(phone)
    ? '<a class="btn secondary" href="tel:' + esc(phone) + '">Call</a>' : '';
   const emailDraft = quoteEmail(quote);
   const due = reminder ? (reminder.date < today() ? 'Overdue' : reminder.date === today() ? 'Due today' : 'Scheduled') + ' · ' + reminder.date : '';
   return `<article class="lead-card">
     <h3>${esc(enquiry.name)}</h3>
     <p>${statusPill(enquiry.status)} ${quote ? '· Quotation ' + esc(quote.status.toLowerCase()) : ''}</p>
     ${meta ? '<p class="muted">' + esc(meta) + '</p>' : ''}
     ${enquiry.description ? '<p>' + esc(enquiry.description) + '</p>' : ''}
     ${due ? '<p><strong>' + esc(due) + '</strong></p>' : ''}
     <div class="actions">
       <button type="button" class="btn secondary" data-lead-edit="${esc(enquiry.id)}">Edit enquiry</button>
       <button type="button" class="btn" data-lead-quote="${esc(enquiry.id)}">${quote ? 'Open quotation' : 'Prepare quote'}</button>
       ${quote ? '<button type="button" class="btn secondary" data-lead-print="' + esc(quote.id) + '">Print / save PDF</button>' : ''}
       ${emailDraft ? '<a class="btn secondary" href="' + esc(emailDraft) + '">Draft email</a>' : ''}
       ${call}
     </div>
     ${emailDraft ? '<p class="muted">Save the quotation as a PDF, then attach it to the draft email before sending.</p>' : ''}
     <details><summary>${reminder ? 'Reschedule follow-up' : 'Add follow-up'}</summary>
      <form data-lead-reminder="${esc(enquiry.id)}">
       <label>Follow-up date <input type="date" name="date" min="${today()}" value="${esc(reminder?.date || '')}" required></label>
       <button class="btn secondary" type="submit">Save date</button>
      </form>
     </details>
    </article>`;
  }).join('') || '<p class="muted">No open customer enquiries.</p>';
 }

 $('logPhone').onclick = () => openForm('phone');
 $('logWhatsApp').onclick = () => openForm('whatsapp');
 $('cancelQuickLead').onclick = closeForm;
 $('openWebsiteInbox').onclick = () => { showPage('bookings'); loadBookingRequests(); };
 form.addEventListener('submit', event => {
  event.preventDefault();
  if (!currentUser || !cloudReady || !channelNames[contactMethod]) return;
  const data = new FormData(form);
  const name = data.get('customer').trim(), description = data.get('description').trim();
  if (!name || !description) {
   status.textContent = 'Enter a customer name and the work requested.';
   return;
  }
  const item = {id: id(), name, description, contactMethod, source: data.get('source'),
   phone: data.get('phone').trim(), address: data.get('address').trim(), email: '',
   date: '', service: 'Other', status: 'New', photos: []};
  state.enquiries.push(item);
  try {
   persist('enquiries');
  } catch (error) {
   state.enquiries = state.enquiries.filter(enquiry => enquiry.id !== item.id);
   status.textContent = 'Could not save this enquiry on this device. Your entries are still here.';
   return;
  }
  closeForm();
  status.textContent = 'Enquiry saved on this device. Check Data & backup for cloud sync status.';
 });
 list.addEventListener('submit', saveReminder);
 list.addEventListener('click', event => {
  if (!currentUser || !cloudReady) return;
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.leadEdit) window.editEnquiry(button.dataset.leadEdit);
  if (button.dataset.leadQuote) window.makeQuote(button.dataset.leadQuote);
  if (button.dataset.leadPrint) window.printQuote(button.dataset.leadPrint);
 });
 const previousDashboard = renderDashboard;
 renderDashboard = function () {
  previousDashboard();
  render();
 };
 window.addEventListener('atd:session-changed', () => {
  if (!currentUser) {
   closeForm();
   status.textContent = '';
  }
  render();
 });
 render();
})();
