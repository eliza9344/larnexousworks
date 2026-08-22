const bcrypt=require('bcryptjs');const db=require('./src/db');
(async()=>{
 let company=db.prepare(`SELECT * FROM companies ORDER BY id LIMIT 1`).get();
 if(!company){const r=db.prepare(`INSERT INTO companies(name,address,country,email,base_currency,timezone,invoice_prefix,invoice_terms,payment_details,daily_reminder_time) VALUES (?,?,?,?,?,?,?,?,?,?)`).run('WorkOps Demo Company','Business Center','Pakistan','admin@workops.local','EUR','Asia/Karachi','INV','Payment due within 14 days.','Bank transfer details go here.','19:00');company=db.prepare(`SELECT * FROM companies WHERE id=?`).get(r.lastInsertRowid);}
 const cid=company.id;
 for(const name of ['Management','Finance','Marketing','IT & Cybersecurity','Software Development']) db.prepare(`INSERT OR IGNORE INTO departments(company_id,name) VALUES (?,?)`).run(cid,name);
 const adminHash=await bcrypt.hash('Admin123!',12),empHash=await bcrypt.hash('Employee123!',12);
 let admin=db.prepare(`SELECT * FROM users WHERE company_id=? AND email=?`).get(cid,'admin@workops.local');
 if(!admin){const dep=db.prepare(`SELECT id FROM departments WHERE company_id=? AND name='Management'`).get(cid);const r=db.prepare(`INSERT INTO users(company_id,department_id,full_name,email,password_hash,job_title,role,status,timezone) VALUES (?,?,?,?,?,?,?,'active',?)`).run(cid,dep.id,'Demo Administrator','admin@workops.local',adminHash,'Company Administrator','admin',company.timezone);admin=db.prepare(`SELECT * FROM users WHERE id=?`).get(r.lastInsertRowid);}
 let employee=db.prepare(`SELECT * FROM users WHERE company_id=? AND email=?`).get(cid,'employee@workops.local');
 if(!employee){const dep=db.prepare(`SELECT id FROM departments WHERE company_id=? AND name='Marketing'`).get(cid);const r=db.prepare(`INSERT INTO users(company_id,department_id,manager_user_id,full_name,email,password_hash,job_title,role,status,timezone) VALUES (?,?,?,?,?,?,?,?,?,?)`).run(cid,dep.id,admin.id,'Demo Employee','employee@workops.local',empHash,'Marketing Executive','employee','active',company.timezone);employee=db.prepare(`SELECT * FROM users WHERE id=?`).get(r.lastInsertRowid);}
 for(const name of ['Employee Salaries','Software','SaaS Tools','Hosting','Domains','Cloud Services','Advertising','Marketing','Office Expenses','Equipment','Travel','Contractors','Legal','Accounting','Banking Fees','Taxes','Utilities','Miscellaneous'])db.prepare(`INSERT OR IGNORE INTO expense_categories(company_id,name) VALUES (?,?)`).run(cid,name);
 let client=db.prepare(`SELECT * FROM clients WHERE company_id=? AND name='Demo Client'`).get(cid);
 if(!client){const r=db.prepare(`INSERT INTO clients(company_id,name,contact_person,email,currency,account_manager_user_id,billing_cycle,monthly_value,status) VALUES (?,?,?,?,?,?,?,?,?)`).run(cid,'Demo Client','Client Contact','client@example.com','EUR',admin.id,'monthly',500,'active');client=db.prepare(`SELECT * FROM clients WHERE id=?`).get(r.lastInsertRowid);}
 const existing=db.prepare(`SELECT COUNT(*) c FROM recurring_task_templates WHERE company_id=?`).get(cid).c;
 if(!existing){
  const ins=db.prepare(`INSERT INTO recurring_task_templates(company_id,title,description,assigned_user_id,client_id,priority,category,recurrence_type,interval_value,day_of_month,start_date,due_time,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const start=new Date().toISOString().slice(0,8)+'01';
  ins.run(cid,'Generate Demo Client Invoice','Prepare and review monthly invoice.',admin.id,client.id,'high','Finance','monthly',1,1,start,'12:00',admin.id);
  ins.run(cid,'Prepare Demo Client Monthly Report','Compile monthly client performance report.',employee.id,client.id,'high','Client Report','monthly',1,1,start,'17:00',admin.id);
  ins.run(cid,'Send Next Month Content — Demo Client','Finalize and send next month content package.',employee.id,client.id,'high','Content','monthly',1,25,start,'17:00',admin.id);
  ins.run(cid,'Review Company Finance','Review revenue, expenses, tools and unpaid invoices.',admin.id,null,'high','Finance','monthly',1,1,start,'17:00',admin.id);
 }
 
 let op=db.prepare(`SELECT * FROM operational_templates WHERE company_id=? AND name='Monthly Client Management'`).get(cid);
 if(!op){const r=db.prepare(`INSERT INTO operational_templates(company_id,name,description,created_by) VALUES (?,?,?,?)`).run(cid,'Monthly Client Management','Reusable workflow for monthly invoicing, reporting and content delivery.',admin.id);op=db.prepare(`SELECT * FROM operational_templates WHERE id=?`).get(r.lastInsertRowid);const oi=db.prepare(`INSERT INTO operational_template_items(company_id,template_id,title,category,recurrence_type,interval_value,day_of_month,due_time,priority,assigned_user_id) VALUES (?,?,?,?,?,1,?,?,?,?)`);oi.run(cid,op.id,'Generate Client Invoice','Finance','monthly',1,'12:00','high',admin.id);oi.run(cid,op.id,'Send Client Bill','Finance','monthly',1,'15:00','high',admin.id);oi.run(cid,op.id,'Prepare Monthly Client Report','Client Report','monthly',1,'17:00','high',employee.id);oi.run(cid,op.id,'Prepare & Send Next Month Content','Content','monthly',25,'17:00','high',employee.id);}

 for(const p of ['gmail','outlook','google_drive','onedrive','google_calendar','outlook_calendar'])db.prepare(`INSERT OR IGNORE INTO integrations(company_id,provider,status) VALUES (?,?,'not_configured')`).run(cid,p);
 console.log('Seed complete.');
 console.log('Admin: admin@workops.local / Admin123!');
 console.log('Employee: employee@workops.local / Employee123!');
})();
