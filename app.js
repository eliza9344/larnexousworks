require('dotenv').config();
const path = require('path');
const fs = require('fs');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cron = require('node-cron');
require('./src/db');
const { attachUser, csrf } = require('./src/middleware/auth');
const { runAutomationCycle } = require('./src/services/automation');

const app = express();
app.set('view engine','ejs');
app.set('views',path.join(__dirname,'views'));
app.set('trust proxy',1);

app.use(helmet({contentSecurityPolicy:false}));
app.use(rateLimit({windowMs:15*60*1000,limit:500,standardHeaders:true,legacyHeaders:false}));
app.use(express.urlencoded({extended:true,limit:'4mb'}));
app.use(express.json({limit:'4mb'}));
app.use(session({
  secret:process.env.SESSION_SECRET || 'development-secret-change-me',
  resave:false,saveUninitialized:false,
  cookie:{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',maxAge:1000*60*60*12}
}));
app.use('/public',express.static(path.join(__dirname,'public')));
const uploadDir=path.resolve(process.cwd(),process.env.UPLOAD_DIR||'./uploads');
fs.mkdirSync(uploadDir,{recursive:true});
app.use(attachUser);
app.use(csrf);
app.use((req,res,next)=>{res.locals.path=req.path;res.locals.query=req.query;res.locals.formatMoney=(n,c='')=>`${c?c+' ':''}${Number(n||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}`;next();});

app.use('/',require('./src/routes/auth'));
app.use('/',require('./src/routes/dashboard'));
app.use('/tasks',require('./src/routes/tasks'));
app.use('/clients',require('./src/routes/clients'));
app.use('/projects',require('./src/routes/projects'));
app.use('/finance',require('./src/routes/finance'));
app.use('/employees',require('./src/routes/employees'));
app.use('/tickets',require('./src/routes/tickets'));
app.use('/operations',require('./src/routes/operations'));
app.use('/reports',require('./src/routes/reports'));
app.use('/notifications',require('./src/routes/notifications'));
app.use('/calendar',require('./src/routes/calendar'));
app.use('/search',require('./src/routes/search'));
app.use('/notes',require('./src/routes/notes'));
app.use('/documents',require('./src/routes/documents')); 
app.use('/admin',require('./src/routes/admin'));
app.use('/files',require('./src/routes/files')); 

app.use((req,res)=>res.status(404).render('error',{title:'Not found',message:'The requested page does not exist.'}));
app.use((err,req,res,next)=>{console.error(err);res.status(500).render('error',{title:'Something went wrong',message:process.env.NODE_ENV==='development'?err.message:'An unexpected error occurred.'});});

cron.schedule('*/5 * * * *',()=>runAutomationCycle().catch(console.error));
setTimeout(()=>runAutomationCycle().catch(console.error),1500);

const port=Number(process.env.PORT||3000);
app.listen(port,()=>console.log(`WorkOps running at http://localhost:${port}`));
