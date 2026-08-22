const express=require('express');
const db=require('../db');
const {requireAuth,managementRoles}=require('../middleware/auth');
const {getPnL}=require('../services/finance');
const {DateTime}=require('luxon');
const router=express.Router();
router.get('/',(req,res)=>res.redirect(req.user?'/dashboard':'/login'));
router.get('/dashboard',requireAuth,(req,res)=>{
 const cid=req.user.company_id; const today=DateTime.now().setZone(req.company.timezone||'UTC').toISODate();
 const monthStart=today.slice(0,7)+'-01'; const monthEnd=DateTime.fromISO(today).endOf('month').toISODate();
 const isManager=managementRoles.includes(req.user.role);
 const userFilter=isManager?'':' AND assigned_user_id='+Number(req.user.id);
 const stats={
  today:db.prepare(`SELECT COUNT(*) c FROM tasks WHERE company_id=? AND due_date=? AND status NOT IN ('completed','cancelled')${userFilter}`).get(cid,today).c,
  pending:db.prepare(`SELECT COUNT(*) c FROM tasks WHERE company_id=? AND status NOT IN ('completed','cancelled')${userFilter}`).get(cid).c,
  overdue:db.prepare(`SELECT COUNT(*) c FROM tasks WHERE company_id=? AND due_date<? AND status NOT IN ('completed','cancelled')${userFilter}`).get(cid,today).c,
  completedToday:db.prepare(`SELECT COUNT(*) c FROM tasks WHERE company_id=? AND completion_date=?${userFilter}`).get(cid,today).c,
  tickets:isManager?db.prepare(`SELECT COUNT(*) c FROM tickets WHERE company_id=? AND status NOT IN ('resolved','closed')`).get(cid).c:db.prepare(`SELECT COUNT(*) c FROM tickets WHERE company_id=? AND created_by=? AND status NOT IN ('resolved','closed')`).get(cid,req.user.id).c,
  invoices:isManager?db.prepare(`SELECT COUNT(*) c FROM invoices WHERE company_id=? AND status IN ('sent','partially_paid','overdue')`).get(cid).c:0
 };
 const tasks=db.prepare(`SELECT t.*,u.full_name assignee,c.name client_name,p.name project_name FROM tasks t LEFT JOIN users u ON u.id=t.assigned_user_id LEFT JOIN clients c ON c.id=t.client_id LEFT JOIN projects p ON p.id=t.project_id WHERE t.company_id=? AND t.status NOT IN ('completed','cancelled')${userFilter} ORDER BY CASE WHEN t.due_date<? THEN 0 WHEN t.due_date=? THEN 1 ELSE 2 END,t.due_date LIMIT 20`).all(cid,today,today);
 const tickets=isManager?db.prepare(`SELECT t.*,u.full_name creator FROM tickets t JOIN users u ON u.id=t.created_by WHERE t.company_id=? AND t.status NOT IN ('resolved','closed') ORDER BY CASE priority WHEN 'critical' THEN 0 WHEN 'urgent' THEN 1 WHEN 'high' THEN 2 ELSE 3 END,created_at DESC LIMIT 8`).all(cid):[];
 const renewals=isManager?db.prepare(`SELECT * FROM tools WHERE company_id=? AND status='active' AND next_renewal_date IS NOT NULL AND next_renewal_date<=? ORDER BY next_renewal_date LIMIT 8`).all(cid,DateTime.fromISO(today).plus({days:30}).toISODate()):[];
 const pnl=isManager?getPnL(cid,monthStart,monthEnd):null;
 res.render('dashboard',{title:'Dashboard',stats,tasks,tickets,renewals,pnl,today,isManager});
});
module.exports=router;
