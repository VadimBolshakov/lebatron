function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ error: 'Необходима авторизация' });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ error: 'Необходима авторизация' });
  }
  if (req.session.role !== 'admin') {
    return res.status(403).json({ error: 'Доступ запрещён' });
  }
  next();
}

function requireOwnerOrAdmin(table) {
  return function (req, res, next) {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({ error: 'Необходима авторизация' });
    }
    if (req.session.role === 'admin') return next();
    var db = req.app.get('db');
    var item = db.prepare('SELECT user_id FROM ' + table + ' WHERE id = ?').get(req.params.id);
    if (!item || item.user_id !== req.session.userId) {
      return res.status(403).json({ error: 'Доступ запрещён' });
    }
    next();
  };
}

module.exports = { requireAuth, requireAdmin, requireOwnerOrAdmin };
