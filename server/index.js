import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import PDFDocument from 'pdfkit';
import { User, Customer, Invoice } from './models.js';
import { paid, balance, daysLate, riskScore } from './logic.js';
import { sendReminders, scheduleReminders } from './reminders.js';

const { MONGO_URI, JWT_SECRET, PORT = 5000 } = process.env;
if (!MONGO_URI || !JWT_SECRET) throw new Error('Copy .env.example to .env and fill it');

const app = express();
app.use(cors(), express.json());
app.use(express.static(import.meta.dirname + '/../client/dist'));
const fail = (res, code, message) => res.status(code).json({ message });
const session = u => ({ token: jwt.sign({ id: u.id, role: u.role }, JWT_SECRET, { expiresIn: '1d' }), name: u.name, role: u.role });

async function createUser(body, role) {
  const { name, email, password } = body ?? {};
  if (!name || !email || String(password).length < 6) throw Object.assign(new Error('Name, email and a 6+ character password are required'), { status: 400 });
  return User.create({ name, email, role, password: await bcrypt.hash(String(password), 10) });
}
// Only the first account can self-register; it becomes the owner
app.post('/api/auth/register', async (req, res) => {
  if (await User.exists({})) return fail(res, 403, 'Owner already exists. Please log in.');
  res.json(session(await createUser(req.body, 'owner')));
});
app.post('/api/auth/login', async (req, res) => {
  const user = await User.findOne({ email: String(req.body?.email).toLowerCase() });
  if (!user || !(await bcrypt.compare(String(req.body.password), user.password))) return fail(res, 401, 'Wrong email or password');
  res.json(session(user));
});

app.use('/api', (req, res, next) => {
  try { req.user = jwt.verify(req.headers.authorization?.split(' ')[1], JWT_SECRET); next(); }
  catch { fail(res, 401, 'Please log in again'); }
});
const owner = (req, res, next) => req.user.role === 'owner' ? next() : fail(res, 403, 'Owner only');

app.post('/api/auth/staff', owner, async (req, res) => {
  await createUser(req.body, 'staff');
  res.json({ message: 'Staff added' });
});
app.post('/api/customers', async (req, res) => {
  const { name, email, phone } = req.body;
  res.status(201).json(await Customer.create({ name, email, phone }));
});
app.get('/api/customers', async (req, res) => {
  const [customers, invoices] = await Promise.all([Customer.find().lean(), Invoice.find()]);
  res.json(customers.map(c => ({ ...c, risk: riskScore(invoices.filter(i => i.customer.equals(c._id))) })));
});
app.post('/api/invoices', async (req, res) => {
  const { customer, amount, dueDate } = req.body;
  if (!(await Customer.findById(customer))) return fail(res, 400, 'Choose a customer');
  res.status(201).json(await Invoice.create({ customer, amount, dueDate }));
});
app.get('/api/invoices', async (req, res) => {
  const list = await Invoice.find().populate('customer').sort('dueDate');
  res.json(list.map(i => ({ _id: i._id, customer: i.customer?.name, amount: i.amount, dueDate: i.dueDate, paid: paid(i), balance: balance(i), daysLate: balance(i) > 0 ? daysLate(i) : 0 })));
});
app.post('/api/invoices/:id/payments', async (req, res) => {
  const inv = await Invoice.findById(req.params.id);
  const amount = Number(req.body.amount);
  if (!inv) return fail(res, 404, 'Invoice not found');
  if (!(amount > 0 && amount <= balance(inv))) return fail(res, 400, `Enter an amount up to ${balance(inv)}`);
  inv.payments.push({ amount });
  await inv.save();
  res.json({ message: 'Payment saved' });
});
app.delete('/api/invoices/:id', owner, async (req, res) => {
  await Invoice.findByIdAndDelete(req.params.id);
  res.json({ message: 'Deleted' });
});
app.get('/api/invoices/:id/pdf', async (req, res) => {
  const inv = await Invoice.findById(req.params.id).populate('customer');
  if (!inv) return fail(res, 404, 'Invoice not found');
  res.type('pdf');
  const doc = new PDFDocument();
  doc.pipe(res);
  doc.fontSize(20).text('Invoice').moveDown().fontSize(12)
    .text(`Customer: ${inv.customer?.name}`).text(`Due date: ${inv.dueDate.toDateString()}`)
    .text(`Amount: Rs ${inv.amount}`).text(`Paid: Rs ${paid(inv)}`).text(`Balance: Rs ${balance(inv)}`);
  doc.end();
});
app.get('/api/dashboard', async (req, res) => {
  const ageing = { 'Not due': 0, '1-30 days': 0, '31-60 days': 0, '60+ days': 0 };
  for (const i of await Invoice.find()) {
    const d = daysLate(i);
    ageing[d === 0 ? 'Not due' : d <= 30 ? '1-30 days' : d <= 60 ? '31-60 days' : '60+ days'] += balance(i);
  }
  res.json(Object.entries(ageing).map(([name, amount]) => ({ name, amount })));
});
app.post('/api/reminders', owner, async (req, res) => res.json(await sendReminders()));

app.use((err, req, res, next) => fail(res, err.status || (['ValidationError', 'CastError'].includes(err.name) ? 400 : 500), err.message));

await mongoose.connect(MONGO_URI);
scheduleReminders();
app.listen(PORT, err => { if (err) throw err; console.log(`API running on port ${PORT}`); });
