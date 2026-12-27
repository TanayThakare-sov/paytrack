import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { api } from './api';
import './style.css';

const money = n => '₹' + Number(n).toLocaleString('en-IN');
const risk = n => n >= 70 ? ['High', 'bad'] : n >= 35 ? ['Medium', 'warn'] : ['Low', 'good'];

function Form({ fields, label, onSubmit, children }) {
  return <form onSubmit={async e => {
    e.preventDefault(); const form = e.target;
    if (await onSubmit(Object.fromEntries(new FormData(form)))) form.reset();
  }}>
    {children}
    {fields.map(([name, type, text]) => <label key={name}>{text}<input name={name} type={type} required={name !== 'phone'} /></label>)}
    <button>{label}</button>
  </form>;
}

function Login({ message, onAuth }) {
  const [create, setCreate] = useState(false);
  const fields = [['email', 'email', 'Email'], ['password', 'password', 'Password']];
  return <div className="auth"><div className="card">
    <div className="logo">₹</div>
    <h1>{create ? 'Create your account' : 'Welcome back'}</h1>
    <p className="muted">{create ? 'Set up the owner account for PayTrack' : 'Sign in to PayTrack'}</p>
    {message && <p className="error" role="alert">{message}</p>}
    <Form key={String(create)} fields={create ? [['name', 'text', 'Full name'], ...fields] : fields} label={create ? 'Create account' : 'Sign in'} onSubmit={b => onAuth(create ? 'register' : 'login', b)} />
    <button className="link" onClick={() => setCreate(!create)}>{create ? 'Already have an account? Sign in' : 'First time? Create the owner account'}</button>
  </div></div>;
}

function App() {
  const [user, setUser] = useState(() => localStorage.token ? { role: localStorage.role } : null);
  const [data, setData] = useState({ invoices: [], customers: [], ageing: [] });
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [reminders, setReminders] = useState(null);
  const [paying, setPaying] = useState(null);

  const load = async () => {
    const [invoices, customers, ageing] = await Promise.all(['/invoices', '/customers', '/dashboard'].map(p => api(p)));
    setData({ invoices, customers, ageing });
  };
  const logout = () => { localStorage.clear(); setUser(null); setReminders(null); };
  const run = async (fn, done = '') => {
    try { await fn(); setMessage(done); return true; }
    catch (e) { setMessage(e.message); if (e.message === 'Please log in again') logout(); return false; }
  };
  const save = (path, body, done, method) => run(async () => { await api(path, body, method); await load(); }, done);
  useEffect(() => { if (user) run(load); }, [user]);

  if (!user) return <Login message={message} onAuth={(path, body) => run(async () => {
    const s = await api('/auth/' + path, body);
    localStorage.token = s.token; localStorage.role = s.role; setUser(s);
  })} />;

  const { invoices, customers, ageing } = data;
  const sum = (list, key) => list.reduce((s, i) => s + i[key], 0);
  const shown = invoices.filter(i => (i.customer || '').toLowerCase().includes(search.toLowerCase()) &&
    (filter === 'all' || (filter === 'paid' ? i.balance <= 0 : i.daysLate > 0)));
  const stats = [['To collect', money(sum(invoices, 'balance'))], ['Overdue', money(sum(invoices.filter(i => i.daysLate > 0), 'balance'))],
    ['Collected', money(sum(invoices, 'paid'))], ['High-risk customers', customers.filter(c => c.risk >= 70).length]];

  const exportCsv = () => {
    const cell = v => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const rows = [['Customer', 'Amount', 'Paid', 'Balance', 'Days late'], ...shown.map(i => [i.customer, i.amount, i.paid, i.balance, i.daysLate])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.map(r => r.map(cell).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = 'invoices.csv'; a.click();
  };
  const whatsapp = r => { const d = r.phone.replace(/\D/g, ''); return `https://wa.me/${d.length === 10 ? '91' + d : d}?text=${encodeURIComponent(r.text)}`; };

  return <>
    <nav><b><span className="logo small">₹</span> PayTrack</b><button className="ghost" onClick={logout}>Sign out</button></nav>
    <main>
      {message && <div className="toast" role="status" onClick={() => setMessage('')}>{message} ✕</div>}
      <div className="stats">{stats.map(([k, v]) => <div className="card" key={k}><span className="muted">{k}</span><strong>{v}</strong></div>)}</div>

      <div className="grid">
        <section className="card"><h2>Overdue by age</h2>
          <ResponsiveContainer height={230}><BarChart data={ageing}><XAxis dataKey="name" fontSize={12} /><YAxis fontSize={12} /><Tooltip /><Bar dataKey="amount" fill="#4f46e5" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer>
        </section>
        <section className="card"><h2>Customer risk</h2>
          <p className="muted">How likely a customer is to pay late, from 0 to 100.</p>
          {[...customers].sort((a, b) => b.risk - a.risk).map(c => <div className="row" key={c._id}>{c.name}<span className={'badge ' + risk(c.risk)[1]}>{risk(c.risk)[0]} · {c.risk}</span></div>)}
        </section>
        <section className="card"><h2>New customer</h2>
          <Form fields={[['name', 'text', 'Name'], ['email', 'email', 'Email'], ['phone', 'tel', 'Phone']]} label="Add customer" onSubmit={b => save('/customers', b, 'Customer added')} />
        </section>
        <section className="card"><h2>New invoice</h2>
          <Form fields={[['amount', 'number', 'Amount'], ['dueDate', 'date', 'Due date']]} label="Add invoice" onSubmit={b => save('/invoices', b, 'Invoice added')}>
            <label>Customer<select name="customer" required><option value="">Choose customer</option>{customers.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}</select></label>
          </Form>
        </section>
      </div>

      <section className="card"><h2>Invoices</h2>
        <div className="tools">
          <input placeholder="Search customer" aria-label="Search customer" value={search} onChange={e => setSearch(e.target.value)} />
          <select aria-label="Filter" value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All</option><option value="overdue">Overdue</option><option value="paid">Paid</option></select>
          <button className="ghost" onClick={exportCsv}>Export CSV</button>
          {user.role === 'owner' && <button onClick={() => run(async () => { const r = await api('/reminders', {}); setReminders(r.list); })}>Send reminders</button>}
        </div>
        {reminders && <div className="reminders">
          <div className="row"><b>{reminders.length ? `${reminders.length} overdue reminder(s)` : 'Nothing is overdue'}</b><button className="link" onClick={() => setReminders(null)}>Close</button></div>
          {reminders.map(r => <div className="row" key={r.id}><span>{r.text}<br /><small className="muted">{r.status}</small></span><span>
            {r.phone && <a href={whatsapp(r)} target="_blank" rel="noreferrer">WhatsApp</a>}
            {r.email && <a href={`mailto:${r.email}?subject=Payment reminder&body=${encodeURIComponent(r.text)}`}>Email</a>}
          </span></div>)}
        </div>}
        <div className="scroll"><table><thead><tr><th>Customer</th><th>Due</th><th>Balance</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {shown.map(i => <tr key={i._id}><td>{i.customer}</td><td>{new Date(i.dueDate).toLocaleDateString('en-IN')}</td><td>{money(i.balance)}</td>
            <td><span className={'badge ' + (i.balance <= 0 ? 'good' : i.daysLate ? 'bad' : 'warn')}>{i.balance <= 0 ? 'Paid' : i.daysLate ? `${i.daysLate} days late` : 'Due'}</span></td>
            <td>
              {i.balance > 0 && <button className="link" onClick={() => setPaying(i)}>Add payment</button>}
              <button className="link" onClick={() => run(async () => { location.href = URL.createObjectURL(await api(`/invoices/${i._id}/pdf`)); })}>PDF</button>
              {user.role === 'owner' && <button className="link danger" onClick={() => confirm('Delete this invoice?') && save('/invoices/' + i._id, null, 'Invoice deleted', 'DELETE')}>Delete</button>}
            </td></tr>)}
        </tbody></table></div>
        {!shown.length && <p className="muted">No invoices to show.</p>}
      </section>

      {user.role === 'owner' && <section className="card narrow"><h2>Add staff</h2>
        <Form fields={[['name', 'text', 'Name'], ['email', 'email', 'Email'], ['password', 'password', 'Password']]} label="Add staff" onSubmit={b => save('/auth/staff', b, 'Staff added')} />
      </section>}

      {paying && <div className="overlay"><div className="card narrow"><h2>Payment from {paying.customer}</h2>
        <p className="muted">Balance {money(paying.balance)}</p>
        <Form fields={[['amount', 'number', 'Amount received']]} label="Save payment" onSubmit={async b => { const ok = await save(`/invoices/${paying._id}/payments`, b, 'Payment saved'); if (ok) setPaying(null); return ok; }} />
        <button className="link" onClick={() => setPaying(null)}>Cancel</button>
      </div></div>}
    </main>
  </>;
}
createRoot(document.getElementById('root')).render(<App />);
