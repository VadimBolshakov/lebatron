var express = require('express');
var multer = require('multer');
var path = require('path');
var { requireAuth, requireOwnerOrAdmin } = require('../middleware/auth');
var router = express.Router();

var storage = multer.diskStorage({
  destination: function (req, file, cb) { cb(null, path.join(__dirname, '..', 'uploads', 'lands')); },
  filename: function (req, file, cb) { cb(null, Date.now() + '-' + file.originalname.replace(/[^a-zA-Z0-9.]/g, '_')); }
});
var upload = multer({ storage: storage, limits: { fileSize: 5 * 1024 * 1024 } });

router.get('/', function (req, res) {
  var db = req.app.get('db');
  var where = ['status = ?'];
  var params = ['active'];
  if (req.query.direction) { where.push('direction = ?'); params.push(req.query.direction); }
  if (req.query.area_min) { where.push('area >= ?'); params.push(req.query.area_min); }
  if (req.query.area_max) { where.push('area <= ?'); params.push(req.query.area_max); }
  if (req.query.price_min) { where.push('price >= ?'); params.push(req.query.price_min); }
  if (req.query.price_max) { where.push('price <= ?'); params.push(req.query.price_max); }
  var sql = 'SELECT lands.*, users.name as author_name FROM lands LEFT JOIN users ON lands.user_id = users.id WHERE ' + where.join(' AND ') + ' ORDER BY created_at DESC';
  var items = db.prepare(sql).all(...params);
  res.json({ items: items });
});

router.get('/:id', function (req, res) {
  var db = req.app.get('db');
  var item = db.prepare('SELECT lands.*, users.name as author_name FROM lands LEFT JOIN users ON lands.user_id = users.id WHERE lands.id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'Не найдено' });
  res.json({ item: item });
});

router.post('/', requireAuth, upload.single('photo'), function (req, res) {
  var db = req.app.get('db');
  var b = req.body;
  var photo = req.file ? '/uploads/lands/' + req.file.filename : null;
  var result = db.prepare(
    'INSERT INTO lands (user_id, title, direction, distance, area, price, electricity, gas, water, sewage, description, photo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(req.session.userId, b.title, b.direction, b.distance || null, b.area || null, b.price || null, b.electricity ? 1 : 0, b.gas ? 1 : 0, b.water ? 1 : 0, b.sewage ? 1 : 0, b.description, photo);
  res.json({ ok: true, id: result.lastInsertRowid });
});

router.put('/:id', requireOwnerOrAdmin('lands'), upload.single('photo'), function (req, res) {
  var db = req.app.get('db');
  var b = req.body;
  var existing = db.prepare('SELECT * FROM lands WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Не найдено' });
  var photo = req.file ? '/uploads/lands/' + req.file.filename : existing.photo;
  db.prepare(
    'UPDATE lands SET title=?, direction=?, distance=?, area=?, price=?, electricity=?, gas=?, water=?, sewage=?, description=?, photo=? WHERE id=?'
  ).run(b.title || existing.title, b.direction || existing.direction, b.distance || existing.distance, b.area || existing.area, b.price || existing.price, b.electricity !== undefined ? (b.electricity ? 1 : 0) : existing.electricity, b.gas !== undefined ? (b.gas ? 1 : 0) : existing.gas, b.water !== undefined ? (b.water ? 1 : 0) : existing.water, b.sewage !== undefined ? (b.sewage ? 1 : 0) : existing.sewage, b.description || existing.description, photo, req.params.id);
  res.json({ ok: true });
});

router.delete('/:id', requireOwnerOrAdmin('lands'), function (req, res) {
  var db = req.app.get('db');
  db.prepare('DELETE FROM lands WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
