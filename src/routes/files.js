const express=require('express');
const multer=require('multer');
const path=require('path');
const fs=require('fs');
const crypto=require('crypto');
const db=require('../db');
const {requireAuth,managementRoles,financeRoles}=require('../middleware/auth');
const router=express.Router();
const root=path.resolve(process.cwd(),process.env.UPLOAD_DIR||'./uploads');
fs.mkdirSync(root,{recursive:true});
const storage=multer.diskStorage({
  destination:(req,file,cb)=>{const dir=path.join(root,String(req.user.company_id));fs.mkdirSync(dir,{recursive:true});cb(null,dir);},
  filename:(req,file,cb)=>cb(null,`${Date.now()}-${crypto.randomBytes(8).toString('hex')}${path.extname(file.originalname).slice(0,10)}`)
});
const upload=multer({storage,limits:{fileSize:25*1024*1024},fileFilter:(req,file,cb)=>{
  const allowed=['application/pdf','image/png','image/jpeg','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/zip','text/plain'];
  cb(null,allowed.includes(file.mimetype));
}});
router.use(requireAuth);

function privileged(req){return managementRoles.includes(req.user.role)||financeRoles.includes(req.user.role);}
function canAccess(req,f){
  if(f.company_id!==req.user.company_id)return false;
  if(f.entity_type==='company_logo')return true;
  if(privileged(req))return true;
  if(f.entity_type==='task'){const t=db.prepare(`SELECT assigned_user_id FROM tasks WHERE id=? AND company_id=?`).get(f.entity_id,req.user.company_id);return !!t&&t.assigned_user_id===req.user.id;}
  if(f.entity_type==='ticket'){const t=db.prepare(`SELECT created_by,assigned_user_id FROM tickets WHERE id=? AND company_id=?`).get(f.entity_id,req.user.company_id);return !!t&&(t.created_by===req.user.id||t.assigned_user_id===req.user.id);}
  if(f.entity_type==='client_report'){const r=db.prepare(`SELECT assigned_user_id FROM client_reports WHERE id=? AND company_id=?`).get(f.entity_id,req.user.company_id);return !!r&&r.assigned_user_id===req.user.id;}
  if(f.entity_type==='content_cycle'){const c=db.prepare(`SELECT assigned_user_id FROM content_cycles WHERE id=? AND company_id=?`).get(f.entity_id,req.user.company_id);return !!c&&c.assigned_user_id===req.user.id;}
  return false;
}
function canUpload(req,type,id){
  if(type==='company_logo')return ['super_admin','admin'].includes(req.user.role)&&id===req.user.company_id;
  if(privileged(req))return true;
  if(type==='task'){const t=db.prepare(`SELECT assigned_user_id FROM tasks WHERE id=? AND company_id=?`).get(id,req.user.company_id);return !!t&&t.assigned_user_id===req.user.id;}
  if(type==='ticket'){const t=db.prepare(`SELECT created_by,assigned_user_id FROM tickets WHERE id=? AND company_id=?`).get(id,req.user.company_id);return !!t&&(t.created_by===req.user.id||t.assigned_user_id===req.user.id);}
  if(type==='client_report'){const r=db.prepare(`SELECT assigned_user_id FROM client_reports WHERE id=? AND company_id=?`).get(id,req.user.company_id);return !!r&&r.assigned_user_id===req.user.id;}
  if(type==='content_cycle'){const c=db.prepare(`SELECT assigned_user_id FROM content_cycles WHERE id=? AND company_id=?`).get(id,req.user.company_id);return !!c&&c.assigned_user_id===req.user.id;}
  return false;
}
router.post('/upload',upload.single('file'),(req,res)=>{
  if(req.body._csrf!==req.session.csrfToken){if(req.file)fs.unlink(req.file.path,()=>{});return res.status(403).send('Invalid CSRF token');}
  if(!req.file)return res.status(400).send('No valid file uploaded');
  const entityType=req.body.entity_type,entityId=Number(req.body.entity_id);
  if(!canUpload(req,entityType,entityId)){fs.unlink(req.file.path,()=>{});return res.sendStatus(403);}
  const r=db.prepare(`INSERT INTO files(company_id,entity_type,entity_id,original_name,stored_name,path,mime_type,size_bytes,uploaded_by) VALUES (?,?,?,?,?,?,?,?,?)`).run(req.user.company_id,entityType,entityId,req.file.originalname,req.file.filename,req.file.path,req.file.mimetype,req.file.size,req.user.id);
  if(entityType==='company_logo')db.prepare(`UPDATE companies SET logo_path=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(String(r.lastInsertRowid),req.user.company_id);
  if(entityType==='client_report')db.prepare(`UPDATE client_reports SET file_path=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND company_id=?`).run(String(r.lastInsertRowid),entityId,req.user.company_id);
  if(entityType==='tool_invoice')db.prepare(`UPDATE tool_invoices SET invoice_file_path=? WHERE id=? AND company_id=?`).run(String(r.lastInsertRowid),entityId,req.user.company_id);
  res.redirect(req.body.next||'/dashboard');
});
router.get('/:id/view',(req,res)=>{const f=db.prepare(`SELECT * FROM files WHERE id=? AND company_id=?`).get(req.params.id,req.user.company_id);if(!f||!canAccess(req,f)||!fs.existsSync(f.path))return res.sendStatus(404);res.type(f.mime_type||'application/octet-stream');res.sendFile(path.resolve(f.path));});
router.get('/:id',(req,res)=>{const f=db.prepare(`SELECT * FROM files WHERE id=? AND company_id=?`).get(req.params.id,req.user.company_id);if(!f||!canAccess(req,f)||!fs.existsSync(f.path))return res.sendStatus(404);res.download(f.path,f.original_name);});
module.exports=router;
