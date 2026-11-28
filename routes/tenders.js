var express = require('express');
var { requireAuth, requireOwnerOrAdmin } = require('../middleware/auth');
var router = express.Router();

router.get('/', function (req, res) {
  var db = req.app.get('db');
  var where = [];
  var params = [];
  if (req.query.status) { where.push('tenders.status = ?'); params.push(req.query.status); }
  else { where.push("tenders.status IN ('open', 'active')"); }
  if (req.query.category) { where.push('category = ?'); params.push(req.query.category); }
  var sql = 'SELECT tenders.*, users.name as author_name FROM tenders LEFT JOIN users ON tenders.user_id = users.id' + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY created_at DESC';
  var items = db.prepare(sql).all(...params);
  res.json({ items: items });
});

router.get('/:id', function (req, res) {
  var db = req.app.get('db');
  var item = db.prepare('SELECT tenders.*, users.name as author_name FROM tenders LEFT JOIN users ON tenders.user_id = users.id WHERE tenders.id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'Не найдено' });
  res.json({ item: item });
});

router.post('/', requireAuth, function (req, res) {
  var db = req.app.get('db');
  var b = req.body;
  if (!b.title) return res.status(400).json({ error: 'Укажите заголовок тендера' });
  var result = db.prepare(
    'INSERT INTO tenders (user_id, title, category, description, budget_min, budget_max, deadline, region, phone, email) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(req.session.userId, b.title, b.category, b.description, b.budget_min || null, b.budget_max || null, b.deadline, b.region, b.phone, b.email);
  res.json({ ok: true, id: result.lastInsertRowid });
});

router.put('/:id', requireOwnerOrAdmin('tenders'), function (req, res) {
  var db = req.app.get('db');
  var b = req.body;
  var existing = db.prepare('SELECT * FROM tenders WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Не найдено' });
  db.prepare(
    'UPDATE tenders SET title=?, category=?, description=?, budget_min=?, budget_max=?, deadline=?, region=?, phone=?, email=? WHERE id=?'
  ).run(b.title || existing.title, b.category || existing.category, b.description || existing.description, b.budget_min || existing.budget_min, b.budget_max || existing.budget_max, b.deadline || existing.deadline, b.region || existing.region, b.phone || existing.phone, b.email || existing.email, req.params.id);
  res.json({ ok: true });
});

router.delete('/:id', requireOwnerOrAdmin('tenders'), function (req, res) {
  var db = req.app.get('db');
  db.prepare('DELETE FROM tenders WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
