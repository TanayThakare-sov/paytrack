import cron from 'node-cron';
import nodemailer from 'nodemailer';
import { Invoice } from './models.js';
import { balance, daysLate } from './logic.js';

export async function sendReminders() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  const mail = SMTP_HOST && nodemailer.createTransport({ host: SMTP_HOST, port: Number(SMTP_PORT), auth: { user: SMTP_USER, pass: SMTP_PASS } });
  const list = [];
  for (const inv of await Invoice.find().populate('customer')) {
    if (balance(inv) <= 0 || !daysLate(inv) || !inv.customer) continue;
    const { name, email, phone } = inv.customer;
    const text = `Dear ${name}, a payment of Rs ${balance(inv)} is overdue by ${daysLate(inv)} days. Kindly pay soon.`;
    let status = !mail ? 'Not sent: SMTP settings not loaded' : !email ? 'Not sent: no customer email' : 'Ready to send';
    if (mail && email) {
      if (inv.lastReminded && Date.now() - inv.lastReminded < 3 * 86400000) status = 'Emailed recently';
      else try {
        await mail.sendMail({ from: SMTP_USER, to: email, subject: 'Payment reminder', text });
        inv.lastReminded = new Date();
        await inv.save();
        status = 'Emailed';
      } catch (e) { console.error('Reminder failed:', e.message); status = 'Email failed'; }
    }
    list.push({ id: inv.id, name, email, phone, text, status });
  }
  return { list };
}
export const scheduleReminders = () => cron.schedule('0 9 * * *', sendReminders);
