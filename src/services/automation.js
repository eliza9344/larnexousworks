const db = require('../db');
const { DateTime } = require('luxon');
const { sendPendingTaskSummary, sendMail } = require('./email');
const { getRate } = require('./finance');

function dateForCompany(company) {
  return DateTime.now().setZone(company.timezone || 'UTC');
}

function recurrenceMatches(t, date) {
  const d = date.startOf('day');
  const start = t.start_date ? DateTime.fromISO(t.start_date, {zone: date.zoneName}) : null;
  const end = t.end_date ? DateTime.fromISO(t.end_date, {zone: date.zoneName}) : null;
  if (start && d < start.startOf('day')) return false;
  if (end && d > end.endOf('day')) return false;
  const n = Math.max(1, Number(t.interval_value || 1));
  const base = start || DateTime.fromSQL(t.created_at, {zone: date.zoneName});
  switch(t.recurrence_type) {
    case 'daily': return Math.floor(d.diff(base.startOf('day'),'days').days) % n === 0;
    case 'weekly': {
      const allowed = String(t.weekdays || base.weekday).split(',').map(Number);
      const weeks = Math.floor(d.startOf('week').diff(base.startOf('week'),'weeks').weeks);
      return weeks >= 0 && weeks % n === 0 && allowed.includes(d.weekday);
    }
    case 'monthly': {
      const months = (d.year-base.year)*12 + (d.month-base.month);
      const dom = Number(t.day_of_month || base.day);
      return months >= 0 && months % n === 0 && d.day === Math.min(dom,d.daysInMonth);
    }
    case 'quarterly': {
      const months = (d.year-base.year)*12 + (d.month-base.month);
      const dom = Number(t.day_of_month || base.day);
      return months >= 0 && months % (3*n) === 0 && d.day === Math.min(dom,d.daysInMonth);
    }
    case 'yearly': {
      const moy = Number(t.month_of_year || base.month);
      const dom = Number(t.day_of_month || base.day);
      return (d.year-base.year) >= 0 && (d.year-base.year)%n===0 && d.month===moy && d.day===Math.min(dom,d.daysInMonth);
    }
    default: return false;
  }
}

function generateRecurringTasksForCompany(company) {
  const today = dateForCompany(company).startOf('day');
  const templates = db.prepare(`SELECT * FROM recurring_task_templates WHERE company_id=? AND active=1`).all(company.id);
  const insert = db.prepare(`INSERT OR IGNORE INTO tasks
    (company_id,template_id,occurrence_date,title,description,assigned_user_id,department_id,client_id,project_id,created_by,start_date,due_date,due_time,priority,status,category)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'not_started',?)`);
  const notify = db.prepare(`INSERT INTO notifications(company_id,user_id,type,title,message,link) VALUES (?,?,?,?,?,?)`);
  db.transaction(() => {
    for (const t of templates) {
      if (!recurrenceMatches(t,today)) continue;
      const occ = today.toISODate();
      const result = insert.run(company.id,t.id,occ,t.title,t.description,t.assigned_user_id,t.department_id,t.client_id,t.project_id,t.created_by,occ,occ,t.due_time,t.priority,t.category);
      if (result.changes && t.assigned_user_id) { notify.run(company.id,t.assigned_user_id,'task_assigned','Recurring task created',t.title,`/tasks/${result.lastInsertRowid}`); const u=db.prepare(`SELECT id,email,full_name FROM users WHERE id=? AND company_id=?`).get(t.assigned_user_id,company.id); if(u) sendMail({companyId:company.id,userId:u.id,to:u.email,subject:`Recurring task — ${t.title}`,html:`<p>Hello ${u.full_name},</p><p>Your recurring task <strong>${t.title}</strong> is due today.</p><p><a href="${process.env.BASE_URL||'http://localhost:3000'}/tasks/${result.lastInsertRowid}">Open task</a></p>`,type:'task_assigned'}).catch(console.error); }
      if (result.changes) db.prepare(`UPDATE recurring_task_templates SET last_generated_date=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(occ,t.id);
    }
  })();
}

function ensureSalaryPeriods(company) {
  const now = dateForCompany(company).startOf('day');
  const salaries = db.prepare(`SELECT s.*,u.full_name FROM employee_salaries s JOIN users u ON u.id=s.user_id WHERE s.company_id=? AND s.active=1`).all(company.id);
  const insert = db.prepare(`INSERT OR IGNORE INTO salary_payments(company_id,salary_id,user_id,period_start,period_end,amount_original,currency_original,exchange_rate,amount_base_currency,status)
    VALUES (?,?,?,?,?,?,?,?,?,'pending')`);
  for (const s of salaries) {
    const effective=DateTime.fromISO(s.effective_date,{zone:company.timezone||'UTC'}).startOf('day');
    const ending=s.end_date?DateTime.fromISO(s.end_date,{zone:company.timezone||'UTC'}).endOf('day'):null;
    if(now<effective || (ending&&now>ending)) continue;
    let ps,pe;
    switch(s.payment_frequency){
      case 'weekly': ps=now.startOf('week'); pe=now.endOf('week'); break;
      case 'biweekly': {const anchor=effective.startOf('week'),weeks=Math.floor(now.startOf('week').diff(anchor,'weeks').weeks);if(weeks<0||weeks%2!==0)continue;ps=now.startOf('week');pe=ps.plus({days:13}).endOf('day');break;}
      case 'quarterly': ps=DateTime.fromObject({year:now.year,month:Math.floor((now.month-1)/3)*3+1,day:1},{zone:company.timezone||'UTC'});pe=ps.plus({months:3}).minus({days:1}).endOf('day');break;
      case 'annual': ps=DateTime.fromObject({year:now.year,month:effective.month,day:effective.day},{zone:company.timezone||'UTC'});if(now<ps)ps=ps.minus({years:1});pe=ps.plus({years:1}).minus({days:1}).endOf('day');break;
      case 'custom': continue;
      default: ps=now.startOf('month');pe=now.endOf('month');
    }
    if(ending&&ps>ending)continue;
    const period=ps.toISODate();
    const rate = getRate(company.id,s.currency,company.base_currency,period,1);
    insert.run(company.id,s.id,s.user_id,period,pe.toISODate(),s.amount,s.currency,rate,s.amount*rate);
  }
}

function ensureToolInvoices(company) {
  const now = dateForCompany(company);
  const period = now.toFormat('yyyy-MM');
  const tools = db.prepare(`SELECT * FROM tools WHERE company_id=? AND status='active' AND billing_frequency='monthly'`).all(company.id);
  const insert = db.prepare(`INSERT OR IGNORE INTO tool_invoices(company_id,tool_id,billing_period,amount_original,currency_original,exchange_rate,amount_base_currency,invoice_status,payment_status,invoice_date)
    VALUES (?,?,?,?,?,?,?,'missing','pending',?)`);
  for (const t of tools) {
    const rate = getRate(company.id,t.currency,company.base_currency,now.toISODate(),1);
    insert.run(company.id,t.id,period,t.cost,t.currency,rate,t.cost*rate,now.startOf('month').toISODate());
  }
}

function ensureRecurringInvoices(company) {
  const now = dateForCompany(company);
  const day = now.day;
  const templates = db.prepare(`SELECT * FROM invoices WHERE company_id=? AND recurring=1 AND recurrence_type='monthly'`).all(company.id);
  for (const inv of templates) {
    if (Number(inv.recurrence_day || 1) !== day) continue;
    const marker = `${inv.invoice_number}-AUTO-${now.toFormat('yyyyMM')}`;
    const exists = db.prepare(`SELECT 1 FROM invoices WHERE company_id=? AND notes LIKE ? LIMIT 1`).get(company.id,`%${marker}%`);
    if (exists) continue;
    const freshCompany=db.prepare(`SELECT invoice_prefix,invoice_next_number FROM companies WHERE id=?`).get(company.id);
    const number = `${freshCompany.invoice_prefix}-${String(freshCompany.invoice_next_number).padStart(5,'0')}`;
    const result = db.prepare(`INSERT INTO invoices(company_id,client_id,invoice_number,invoice_date,due_date,currency,subtotal,discount,tax_rate,tax_amount,total,outstanding,status,notes,created_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?, 'draft', ?,?)`).run(company.id,inv.client_id,number,now.toISODate(),now.plus({days:14}).toISODate(),inv.currency,inv.subtotal,inv.discount,inv.tax_rate,inv.tax_amount,inv.total,inv.total,`${inv.notes||''}\nGenerated from ${marker}`,inv.created_by);
    const items = db.prepare(`SELECT * FROM invoice_items WHERE invoice_id=?`).all(inv.id);
    const itemIns = db.prepare(`INSERT INTO invoice_items(company_id,invoice_id,description,quantity,unit_price,amount) VALUES (?,?,?,?,?,?)`);
    for(const it of items) itemIns.run(company.id,result.lastInsertRowid,it.description,it.quantity,it.unit_price,it.amount);
    db.prepare(`UPDATE companies SET invoice_next_number=invoice_next_number+1 WHERE id=?`).run(company.id);
  }
}


function advanceDue(date, type, interval=1, zone='UTC') {
  let d=DateTime.fromISO(date,{zone}); const n=Math.max(1,Number(interval||1));
  if(type==='weekly') d=d.plus({weeks:n}); else if(type==='quarterly') d=d.plus({months:3*n}); else if(type==='yearly') d=d.plus({years:n}); else d=d.plus({months:n});
  return d.toISODate();
}

function ensureRecurringExpenses(company) {
  const now=dateForCompany(company),today=now.toISODate();
  const templates=db.prepare(`SELECT * FROM expenses WHERE company_id=? AND recurring=1 AND next_due_date IS NOT NULL AND next_due_date<=?`).all(company.id,today);
  const ins=db.prepare(`INSERT INTO expenses(company_id,category_id,title,supplier,amount_original,currency_original,exchange_rate,amount_base_currency,tax_amount,expense_date,payment_date,payment_method,recurring,department_id,status,notes,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?,?)`);
  for(const e of templates){
    const marker=`Recurring expense #${e.id} due ${e.next_due_date}`;
    const exists=db.prepare(`SELECT 1 FROM expenses WHERE company_id=? AND recurring=0 AND notes LIKE ? LIMIT 1`).get(company.id,`%${marker}%`);
    if(!exists){const rate=getRate(company.id,e.currency_original,company.base_currency,e.next_due_date,e.exchange_rate||1);ins.run(company.id,e.category_id,e.title,e.supplier,e.amount_original,e.currency_original,rate,e.amount_original*rate,e.tax_amount,e.next_due_date,null,e.payment_method,e.department_id,'pending',`${e.notes||''}\n${marker}`,e.created_by);}
    const next=advanceDue(e.next_due_date,e.recurrence_type,e.recurrence_interval,company.timezone||'UTC');
    db.prepare(`UPDATE expenses SET next_due_date=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(next,e.id);
  }
}

function updateOverdueInvoices(company){
  const today=dateForCompany(company).toISODate();
  db.prepare(`UPDATE invoices SET status='overdue',updated_at=CURRENT_TIMESTAMP WHERE company_id=? AND due_date<? AND outstanding>0 AND status IN ('sent','approved','partially_paid')`).run(company.id,today);
}

function ensureRenewalNotifications(company){
  const now=dateForCompany(company).startOf('day'),today=now.toISODate();
  const notify=(uid,type,title,message,link)=>{if(!uid)return;const exists=db.prepare(`SELECT 1 FROM notifications WHERE company_id=? AND user_id=? AND type=? AND title=? AND message=? LIMIT 1`).get(company.id,uid,type,title,message);if(!exists)db.prepare(`INSERT INTO notifications(company_id,user_id,type,title,message,link) VALUES (?,?,?,?,?,?)`).run(company.id,uid,type,title,message,link);};
  const financeUsers=db.prepare(`SELECT id FROM users WHERE company_id=? AND status='active' AND role IN ('super_admin','admin','finance_manager')`).all(company.id);
  const tools=db.prepare(`SELECT * FROM tools WHERE company_id=? AND status='active' AND next_renewal_date IS NOT NULL`).all(company.id);
  for(const t of tools){const days=Math.round(DateTime.fromISO(t.next_renewal_date,{zone:company.timezone||'UTC'}).startOf('day').diff(now,'days').days);if([30,14,7,3,1,0].includes(days)){const msg=`${t.name} renews ${t.next_renewal_date} (${days===0?'today':days+' day(s)'})`;if(t.responsible_user_id)notify(t.responsible_user_id,'tool_renewal','Subscription renewal',msg,'/finance/tools');for(const u of financeUsers)notify(u.id,'tool_renewal','Subscription renewal',msg,'/finance/tools');}}
  const contracts=db.prepare(`SELECT cc.*,c.name client_name,c.account_manager_user_id FROM client_contracts cc JOIN clients c ON c.id=cc.client_id WHERE cc.company_id=? AND cc.status='active' AND cc.renewal_date IS NOT NULL`).all(company.id);
  for(const c of contracts){const days=Math.round(DateTime.fromISO(c.renewal_date,{zone:company.timezone||'UTC'}).startOf('day').diff(now,'days').days);if([30,14,7,3,1,0].includes(days))notify(c.account_manager_user_id,'contract_renewal','Client contract renewal',`${c.client_name}: ${c.name} renews ${c.renewal_date}` ,`/clients/${c.client_id}`);}
}

function ensureOverdueEscalations(company){
  if(!company.reminder_escalation)return; const now=dateForCompany(company),today=now.toISODate();
  const tasks=db.prepare(`SELECT t.*,u.manager_user_id,u.full_name FROM tasks t JOIN users u ON u.id=t.assigned_user_id WHERE t.company_id=? AND t.due_date<? AND t.status NOT IN ('completed','cancelled')`).all(company.id,today);
  for(const t of tasks){const days=Math.floor(now.startOf('day').diff(DateTime.fromISO(t.due_date,{zone:company.timezone||'UTC'}).startOf('day'),'days').days);let targets=[];if(days>=2&&t.manager_user_id)targets.push(t.manager_user_id);if(days>=5)targets.push(...db.prepare(`SELECT id FROM users WHERE company_id=? AND role IN ('super_admin','admin') AND status='active'`).all(company.id).map(x=>x.id));for(const uid of new Set(targets)){const title='Overdue task escalation';const msg=`${t.full_name}: ${t.title} is ${days} day(s) overdue`;const exists=db.prepare(`SELECT 1 FROM notifications WHERE company_id=? AND user_id=? AND type='overdue_escalation' AND title=? AND message=?`).get(company.id,uid,title,msg);if(!exists)db.prepare(`INSERT INTO notifications(company_id,user_id,type,title,message,link) VALUES (?,?,?,?,?,?)`).run(company.id,uid,'overdue_escalation',title,msg,`/tasks/${t.id}`);}}
}

async function sendDailyPendingEmailsForCompany(company) {
  if (!company.daily_reminder_enabled) return;
  const now = dateForCompany(company);
  if (company.reminder_exclude_weekends && [6,7].includes(now.weekday)) return;
  const [hh,mm] = String(company.daily_reminder_time || '19:00').split(':').map(Number);
  const target = now.set({hour:hh,minute:mm,second:0,millisecond:0});
  if (Math.abs(now.diff(target,'minutes').minutes) > 4.9) return;
  const today = now.toISODate();
  const users = db.prepare(`SELECT * FROM users WHERE company_id=? AND status='active'`).all(company.id);
  for (const user of users) {
    const already = db.prepare(`SELECT 1 FROM email_delivery_logs WHERE company_id=? AND user_id=? AND email_type='daily_pending_tasks' AND reference_date=? AND status='sent'`).get(company.id,user.id,today);
    if (already) continue;
    const baseWhere = `company_id=? AND assigned_user_id=? AND status NOT IN ('completed','cancelled')`;
    const overdue = db.prepare(`SELECT * FROM tasks WHERE ${baseWhere} AND due_date<? ORDER BY due_date ASC`).all(company.id,user.id,today);
    const dueToday = db.prepare(`SELECT * FROM tasks WHERE ${baseWhere} AND due_date=? ORDER BY priority DESC`).all(company.id,user.id,today);
    let upcoming=[];
    if (company.reminder_include_upcoming) {
      const end = now.plus({days:Number(company.reminder_upcoming_days||3)}).toISODate();
      upcoming = db.prepare(`SELECT * FROM tasks WHERE ${baseWhere} AND due_date>? AND due_date<=? ORDER BY due_date ASC`).all(company.id,user.id,today,end);
    }
    if (!overdue.length && !dueToday.length && !upcoming.length) continue;
    await sendPendingTaskSummary(company,user,overdue,dueToday,upcoming,today);
  }
}

async function runAutomationCycle() {
  const companies = db.prepare(`SELECT * FROM companies`).all();
  for (const c of companies) {
    try {
      generateRecurringTasksForCompany(c);
      ensureSalaryPeriods(c);
      ensureToolInvoices(c);
      ensureRecurringExpenses(c);
      ensureRecurringInvoices(c);
      updateOverdueInvoices(c);
      ensureRenewalNotifications(c);
      ensureOverdueEscalations(c);
      await sendDailyPendingEmailsForCompany(c);
    } catch (err) { console.error(`Automation failed for company ${c.id}:`, err); }
  }
}

module.exports = { runAutomationCycle, generateRecurringTasksForCompany, sendDailyPendingEmailsForCompany, recurrenceMatches };
