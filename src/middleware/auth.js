const crypto = require('crypto');
const db = require('../db');

const managementRoles = ['super_admin','admin','project_manager','finance_manager','department_manager'];
const financeRoles = ['super_admin','admin','finance_manager'];

function attachUser(req,res,next){
  res.locals.user=null; res.locals.company=null; res.locals.isManager=false; res.locals.canFinance=false;
  if(!req.session || !req.session.userId) return next();
  const user=db.prepare(`SELECT * FROM users WHERE id=? AND company_id=?`).get(req.session.userId,req.session.companyId);
  if(!user || user.status!=='active'){ req.session.destroy(()=>{}); return next(); }
  const company=db.prepare(`SELECT * FROM companies WHERE id=?`).get(user.company_id);
  req.user=user; req.company=company;
  res.locals.user=user; res.locals.company=company;
  res.locals.isManager=managementRoles.includes(user.role);
  res.locals.canFinance=financeRoles.includes(user.role) || permission(user,'finance.view');
  const unread=db.prepare(`SELECT COUNT(*) c FROM notifications WHERE company_id=? AND user_id=? AND is_read=0`).get(user.company_id,user.id).c;
  res.locals.unreadNotifications=unread;
  next();
}

function requireAuth(req,res,next){ if(!req.user) return res.redirect('/login'); next(); }
function requireRole(...roles){ return (req,res,next)=> roles.includes(req.user.role) ? next() : res.status(403).render('error',{title:'Access denied',message:'You do not have permission to access this area.'}); }
function requireManager(req,res,next){ return managementRoles.includes(req.user.role) ? next() : res.status(403).render('error',{title:'Access denied',message:'Manager access required.'}); }
function requireFinance(req,res,next){ return financeRoles.includes(req.user.role) || permission(req.user,'finance.view') ? next() : res.status(403).render('error',{title:'Access denied',message:'Finance permission required.'}); }
function permission(user,key){ try { const p=JSON.parse(user.permissions_json||'{}'); return p[key]===true; } catch {return false;} }

function csrf(req,res,next){
  if(!req.session.csrfToken) req.session.csrfToken=crypto.randomBytes(24).toString('hex');
  res.locals.csrfToken=req.session.csrfToken;
  if(['POST','PUT','PATCH','DELETE'].includes(req.method)){
    if(String(req.get('content-type')||'').startsWith('multipart/form-data')) return next();
    const token=req.body?._csrf || req.get('x-csrf-token');
    if(token!==req.session.csrfToken) return res.status(403).send('Invalid CSRF token');
  }
  next();
}

module.exports={attachUser,requireAuth,requireRole,requireManager,requireFinance,permission,csrf,managementRoles,financeRoles};
