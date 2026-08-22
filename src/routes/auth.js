const express=require('express');
const bcrypt=require('bcryptjs');
const crypto=require('crypto');
const db=require('../db');
const {sendMail}=require('../services/email');
const router=express.Router();

router.get('/login',(req,res)=>{if(req.user)return res.redirect('/dashboard');res.render('auth/login',{title:'Sign in',error:null});});
router.post('/login',async(req,res)=>{
  const {email,password}=req.body;
  const user=db.prepare(`SELECT * FROM users WHERE lower(email)=lower(?) ORDER BY id LIMIT 1`).get(email||'');
  const ok=user&&user.status==='active'&&await bcrypt.compare(password||'',user.password_hash);
  db.prepare(`INSERT INTO login_history(company_id,user_id,email,ip_address,user_agent,success) VALUES (?,?,?,?,?,?)`).run(user?.company_id||null,user?.id||null,email||'',req.ip,req.get('user-agent')||'',ok?1:0);
  if(!ok)return res.status(401).render('auth/login',{title:'Sign in',error:'Invalid email/password or inactive account.'});
  req.session.regenerate(err=>{
    if(err)throw err;
    req.session.userId=user.id;req.session.companyId=user.company_id;
    db.prepare(`UPDATE users SET last_login_at=CURRENT_TIMESTAMP WHERE id=?`).run(user.id);
    res.redirect('/dashboard');
  });
});
router.post('/logout',(req,res)=>req.session.destroy(()=>res.redirect('/login')));
router.get('/forgot-password',(req,res)=>res.render('auth/forgot',{title:'Forgot password',message:null}));
router.post('/forgot-password',async(req,res)=>{const user=db.prepare(`SELECT * FROM users WHERE lower(email)=lower(?) AND status='active' ORDER BY id LIMIT 1`).get(req.body.email||'');if(user){const raw=crypto.randomBytes(32).toString('hex'),hash=crypto.createHash('sha256').update(raw).digest('hex'),expires=new Date(Date.now()+60*60*1000).toISOString();db.prepare(`INSERT INTO password_reset_tokens(user_id,token_hash,expires_at) VALUES (?,?,?)`).run(user.id,hash,expires);const base=process.env.BASE_URL||'http://localhost:3000';await sendMail({companyId:user.company_id,userId:user.id,to:user.email,subject:'Reset your WorkOps password',html:`<p>Hello ${user.full_name},</p><p>Use this link within one hour to reset your password:</p><p><a href="${base}/reset-password/${raw}">Reset password</a></p>`,type:'password_reset'});}res.render('auth/forgot',{title:'Forgot password',message:'If an active account matches that email, a password-reset link has been sent.'});});
router.get('/reset-password/:token',(req,res)=>{const hash=crypto.createHash('sha256').update(req.params.token).digest('hex');const row=db.prepare(`SELECT * FROM password_reset_tokens WHERE token_hash=? AND used=0 AND expires_at>?`).get(hash,new Date().toISOString());if(!row)return res.status(400).render('auth/reset',{title:'Reset password',token:null,error:'This password-reset link is invalid or expired.'});res.render('auth/reset',{title:'Reset password',token:req.params.token,error:null});});
router.post('/reset-password/:token',async(req,res)=>{const hash=crypto.createHash('sha256').update(req.params.token).digest('hex');const row=db.prepare(`SELECT * FROM password_reset_tokens WHERE token_hash=? AND used=0 AND expires_at>?`).get(hash,new Date().toISOString());if(!row)return res.status(400).render('auth/reset',{title:'Reset password',token:null,error:'This password-reset link is invalid or expired.'});if(String(req.body.password||'').length<10)return res.status(400).render('auth/reset',{title:'Reset password',token:req.params.token,error:'Use at least 10 characters.'});const passwordHash=await bcrypt.hash(req.body.password,12);db.transaction(()=>{db.prepare(`UPDATE users SET password_hash=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(passwordHash,row.user_id);db.prepare(`UPDATE password_reset_tokens SET used=1 WHERE id=?`).run(row.id);})();res.redirect('/login');});
module.exports=router;
