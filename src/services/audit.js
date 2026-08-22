const db = require('../db');

function audit(req, action, entityType, entityId, oldValue = null, newValue = null) {
  try {
    db.prepare(`INSERT INTO audit_logs
      (company_id,user_id,action,entity_type,entity_id,old_value,new_value,ip_address)
      VALUES (?,?,?,?,?,?,?,?)`).run(
        req.session.companyId,
        req.session.userId || null,
        action,
        entityType || null,
        entityId || null,
        oldValue == null ? null : JSON.stringify(oldValue),
        newValue == null ? null : JSON.stringify(newValue),
        req.ip || null
      );
  } catch (err) {
    console.error('Audit error:', err.message);
  }
}

module.exports = { audit };
