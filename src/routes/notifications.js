const express=require('express');const db=require('../db');const {requireAuth}=require('../middleware/auth');const router=express.Router();router.use(requireAuth);
router.get('/',(req,res)=>{const rows=db.prepare(`SELECT * FROM notifications WHERE company_id=? AND user_id=? ORDER BY id DESC LIMIT 100`).all(req.user.company_id,req.user.id);res.render('notifications/index',{title:'Notifications',notifications:rows});});
router.post('/read-all',(req,res)=>{db.prepare(`UPDATE notifications SET is_read=1 WHERE company_id=? AND user_id=?`).run(req.user.company_id,req.user.id);res.redirect('/notifications');});
router.post('/:id/read',(req,res)=>{db.prepare(`UPDATE notifications SET is_read=1 WHERE id=? AND company_id=? AND user_id=?`).run(req.params.id,req.user.company_id,req.user.id);res.redirect(req.body.next||'/notifications');});
module.exports=router;
