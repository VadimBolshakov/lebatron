var express = require('express');
var { requireAdmin } = require('../middleware/auth');
var router = express.Router();

var TABLES = { lands: 'lands', projects: 'projects', contractors: 'contractors', tenders: 'tenders', blog: 'blog_posts', reviews: 'reviews' };

router.get('/stats', requireAdmin, function (req, res) {
  var db = req.app.get('db');
  var stats = {};
  for (var key in TABLES) {
    var t = TABLES[key];
    stats[key] = {
      total: db.prepare('SELECT COUNT(*) as c FROM ' + t).get().c,
      moderation: db.prepare("SELECT COUNT(*) as c FROM " + t + " WHERE status IN ('moderation', 'draft')").get().c
    };
  }
  stats.users = { total: db.prepare('SELECT COUNT(*) as c FROM users').get().c };
  res.json(stats);
});

router.get('/items', requireAdmin, function (req, res) {
  var db = req.app.get('db');
  var type = req.query.type || 'lands';
  var table = TABLES[type];
  if (!table) return res.status(400).json({ error: 'Неизвестный тип' });
  var where = '';
  var params = [];
  if (req.query.status) { where = ' WHERE ' + table + '.status = ?'; params.push(req.query.status); }
  var nameCol = type === 'contractors' ? 'company_name as title' : 'title';
  if (type === 'contractors') nameCol = table + '.company_name as title';
  else nameCol = table + '.title';
  var sql = 'SELECT ' + table + '.*, users.name as author_name, users.email as author_email FROM ' + table + ' LEFT JOIN users ON ' + table + '.user_id = users.id' + where + ' ORDER BY ' + table + '.created_at DESC';
  var items = db.prepare(sql).all(...params);
  res.json({ items: items, type: type });
});

router.put('/items/:id/approve', requireAdmin, function (req, res) {
  var db = req.app.get('db');
  var type = req.query.type || 'lands';
  var table = TABLES[type];
  if (!table) return res.status(400).json({ error: 'Неизвестный тип' });
  var newStatus = (type === 'tenders') ? 'open' : 'active';
  if (type === 'blog') newStatus = 'published';
  db.prepare('UPDATE ' + table + ' SET status = ? WHERE id = ?').run(newStatus, req.params.id);
  res.json({ ok: true });
});

router.put('/items/:id/reject', requireAdmin, function (req, res) {
  var db = req.app.get('db');
  var type = req.query.type || 'lands';
  var table = TABLES[type];
  if (!table) return res.status(400).json({ error: 'Неизвестный тип' });
  db.prepare("UPDATE " + table + " SET status = 'rejected' WHERE id = ?").run(req.params.id);
  res.json({ ok: true });
});

router.delete('/items/:id', requireAdmin, function (req, res) {
  var db = req.app.get('db');
  var type = req.query.type || 'lands';
  var table = TABLES[type];
  if (!table) return res.status(400).json({ error: 'Неизвестный тип' });
  db.prepare('DELETE FROM ' + table + ' WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

router.get('/users', requireAdmin, function (req, res) {
  var db = req.app.get('db');
  var users = db.prepare('SELECT id, name, email, phone, role, created_at FROM users ORDER BY created_at DESC').all();
  res.json({ users: users });
});

router.put('/users/:id/role', requireAdmin, function (req, res) {
  var db = req.app.get('db');
  var { role } = req.body;
  if (role !== 'user' && role !== 'admin') return res.status(400).json({ error: 'Неверная роль' });
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, req.params.id);
  res.json({ ok: true });
});

router.delete('/users/:id', requireAdmin, function (req, res) {
  var db = req.app.get('db');
  var id = parseInt(req.params.id, 10);
  if (!id) return res.status(400).json({ error: 'Неверный id' });
  if (id === req.session.userId) return res.status(400).json({ error: 'Нельзя удалить свой собственный аккаунт' });
  var user = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
  if (!user) return res.status(404).json({ error: 'Пользователь не найден' });

  // Удаляем пользователя вместе со связанным контентом в одной транзакции,
  // иначе внешние ключи (foreign_keys = ON) не дадут удалить запись.
  var removeUser = db.transaction(function (uid) {
    db.prepare('UPDATE contractor_reviews SET author_id = NULL WHERE author_id = ?').run(uid);
    db.prepare('DELETE FROM lands WHERE user_id = ?').run(uid);
    db.prepare('DELETE FROM projects WHERE user_id = ?').run(uid);
    db.prepare('DELETE FROM contractors WHERE user_id = ?').run(uid); // portfolio/reviews/requests каскадом
    db.prepare('DELETE FROM tenders WHERE user_id = ?').run(uid);
    db.prepare('DELETE FROM blog_posts WHERE user_id = ?').run(uid);
    db.prepare('DELETE FROM reviews WHERE user_id = ?').run(uid);
    db.prepare('DELETE FROM users WHERE id = ?').run(uid);
  });
  try {
    removeUser(id);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: 'Не удалось удалить пользователя' });
  }
});

module.exports = router;
