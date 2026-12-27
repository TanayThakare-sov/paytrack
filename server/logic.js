const DAY = 86400000;
const round = n => Math.round(n * 100) / 100;
export const paid = i => round(i.payments.reduce((s, p) => s + p.amount, 0));
export const balance = i => round(i.amount - paid(i));
export const daysLate = i => Math.max(0, Math.floor((Date.now() - i.dueDate) / DAY));

// Rule-based score 0-100: share of past-due invoices paid late or still open, plus delay length
export function riskScore(invoices) {
  const due = invoices.filter(i => daysLate(i) > 0);
  if (!due.length) return 0;
  const delays = due.map(i => {
    const end = balance(i) > 0 ? Date.now() : Math.max(...i.payments.map(p => +p.date));
    return Math.max(0, Math.floor((end - i.dueDate) / DAY));
  });
  const lateShare = delays.filter(d => d > 0).length / due.length;
  const average = delays.reduce((a, b) => a + b, 0) / due.length;
  return Math.round(lateShare * 60 + Math.min(average, 60) / 60 * 40);
}
