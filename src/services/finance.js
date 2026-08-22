const db = require('../db');

function getRate(companyId, from, to, date, fallback = 1) {
  if (!from || !to || from === to) return 1;
  const row = db.prepare(`SELECT rate FROM exchange_rates
    WHERE company_id=? AND from_currency=? AND to_currency=? AND rate_date<=?
    ORDER BY rate_date DESC LIMIT 1`).get(companyId, from, to, date || new Date().toISOString().slice(0,10));
  return row ? Number(row.rate) : Number(fallback || 1);
}

function convert(companyId, amount, from, to, date, manualRate) {
  const rate = manualRate ? Number(manualRate) : getRate(companyId, from, to, date, 1);
  return { rate, base: Number(amount || 0) * rate };
}

function getPnL(companyId, fromDate, toDate) {
  const revenue = db.prepare(`SELECT COALESCE(SUM(amount_base_currency),0) total
    FROM payments WHERE company_id=? AND payment_date BETWEEN ? AND ?`).get(companyId, fromDate, toDate).total;
  const expenses = db.prepare(`SELECT COALESCE(SUM(amount_base_currency),0) total
    FROM expenses WHERE company_id=? AND expense_date BETWEEN ? AND ? AND status!='cancelled'`).get(companyId, fromDate, toDate).total;
  const salaries = db.prepare(`SELECT COALESCE(SUM(amount_base_currency),0) total
    FROM salary_payments WHERE company_id=? AND COALESCE(payment_date,period_start) BETWEEN ? AND ? AND status IN ('paid','pending')`).get(companyId, fromDate, toDate).total;
  const toolCosts = db.prepare(`SELECT COALESCE(SUM(amount_base_currency),0) total
    FROM tool_invoices WHERE company_id=? AND COALESCE(payment_date,invoice_date, billing_period || '-01') BETWEEN ? AND ? AND payment_status!='cancelled'`).get(companyId, fromDate, toDate).total;
  const totalExpenses = Number(expenses) + Number(salaries) + Number(toolCosts);
  return { revenue:Number(revenue), expenses:Number(expenses), salaries:Number(salaries), tools:Number(toolCosts), totalExpenses, net:Number(revenue)-totalExpenses };
}

module.exports = { getRate, convert, getPnL };
