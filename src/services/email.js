const nodemailer = require('nodemailer');
const db = require('../db');
require('dotenv').config();

function transporter() {
  if (!process.env.SMTP_HOST) return null;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE).toLowerCase() === 'true',
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
  });
}

async function sendMail({ companyId, userId=null, to, subject, html, type='general', referenceDate=null }) {
  const tx = transporter();
  if (!tx) {
    db.prepare(`INSERT INTO email_delivery_logs(company_id,user_id,email_type,recipient,subject,status,error_message,reference_date)
      VALUES (?,?,?,?,?,'skipped',?,?)`).run(companyId,userId,type,to,subject,'SMTP is not configured',referenceDate);
    return { sent:false, skipped:true };
  }
  try {
    await tx.sendMail({ from: process.env.SMTP_FROM || 'WorkOps <no-reply@localhost>', to, subject, html });
    db.prepare(`INSERT INTO email_delivery_logs(company_id,user_id,email_type,recipient,subject,status,reference_date)
      VALUES (?,?,?,?,?,'sent',?)`).run(companyId,userId,type,to,subject,referenceDate);
    return { sent:true };
  } catch (err) {
    db.prepare(`INSERT INTO email_delivery_logs(company_id,user_id,email_type,recipient,subject,status,error_message,reference_date)
      VALUES (?,?,?,?,?,'failed',?,?)`).run(companyId,userId,type,to,subject,err.message,referenceDate);
    return { sent:false,error:err.message };
  }
}

function taskRowsHtml(tasks) {
  return tasks.map(t => `<tr><td style="padding:8px;border-bottom:1px solid #eee">${escapeHtml(t.title)}</td><td style="padding:8px;border-bottom:1px solid #eee">${escapeHtml(t.due_date || 'No date')}</td><td style="padding:8px;border-bottom:1px solid #eee">${escapeHtml(t.priority || 'normal')}</td></tr>`).join('');
}
function escapeHtml(s='') { return String(s).replace(/[&<>'"]/g,c=>({ '&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;' }[c])); }

async function sendPendingTaskSummary(company, user, overdue, dueToday, upcoming, date) {
  const base = process.env.BASE_URL || 'http://localhost:3000';
  const subject = `Pending Tasks — ${date}`;
  const section = (name, rows) => rows.length ? `<h3>${name}</h3><table style="width:100%;border-collapse:collapse"><tr><th align="left">Task</th><th align="left">Due</th><th align="left">Priority</th></tr>${taskRowsHtml(rows)}</table>` : '';
  const html = `<div style="font-family:Arial,sans-serif;max-width:720px;margin:auto"><h2>${escapeHtml(company.name)} — Pending Work</h2><p>Hello ${escapeHtml(user.full_name)},</p><p>You have incomplete work requiring attention.</p>${section('Overdue',overdue)}${section('Due Today',dueToday)}${section('Upcoming',upcoming)}<p style="margin-top:24px"><a href="${base}/tasks?mine=1" style="background:#111827;color:#fff;padding:12px 18px;text-decoration:none;border-radius:8px">Open My Tasks</a></p></div>`;
  return sendMail({companyId:company.id,userId:user.id,to:user.email,subject,html,type:'daily_pending_tasks',referenceDate:date});
}

module.exports = { sendMail, sendPendingTaskSummary };
