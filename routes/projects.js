var express = require('express');
var multer = require('multer');
var path = require('path');
var { requireAuth, requireOwnerOrAdmin } = require('../middleware/auth');
var router = express.Router();

var storage = multer.diskStorage({
  destination: function (req, file, cb) { cb(null, path.join(__dirname, '..', 'uploads', 'projects')); },
  filename: function (req, file, cb) { cb(null, Date.now() + '-' + file.originalname.replace(/[^a-zA-Z0-9.]/g, '_')); }
});
var upload = multer({ storage: storage, limits: { fileSize: 5 * 1024 * 1024 } });

router.get('/', function (req, res) {
  var db = req.app.get('db');
  var where = ['status = ?'];
  var params = ['active'];
  if (req.query.material) { where.push('material = ?'); params.push(req.query.material); }
  if (req.query.floors) { where.push('floors = ?'); params.push(req.query.floors); }
  if (req.query.area_min) { where.push('area >= ?'); params.push(req.query.area_min); }
  if (req.query.area_max) { where.push('area <= ?'); params.push(req.query.area_max); }
  if (req.query.price_min) { where.push('price >= ?'); params.push(req.query.price_min); }
  if (req.query.price_max) { where.push('price <= ?'); params.push(req.query.price_max); }
  var items = db.prepare('SELECT projects.*, users.name as author_name FROM projects LEFT JOIN users ON projects.user_id = users.id WHERE ' + where.join(' AND ') + ' ORDER BY created_at DESC').all(...params);
  res.json({ items: items });
});

router.get('/:id', function (req, res) {
  var db = req.app.get('db');
  var item = db.prepare('SELECT projects.*, users.name as author_name FROM projects LEFT JOIN users ON projects.user_id = users.id WHERE projects.id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'Не найдено' });
  res.json({ item: item });
});

router.post('/', requireAuth, upload.single('photo'), function (req, res) {
  var db = req.app.get('db');
  var b = req.body;
  var photo = req.file ? '/uploads/projects/' + req.file.filename : null;
  var result = db.prepare(
    'INSERT INTO projects (user_id, title, area, floors, material, style, rooms, price, description, photo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(req.session.userId, b.title, b.area || null, b.floors, b.material, b.style, b.rooms || null, b.price || null, b.description, photo);
  res.json({ ok: true, id: result.lastInsertRowid });
});

router.put('/:id', requireOwnerOrAdmin('projects'), upload.single('photo'), function (req, res) {
  var db = req.app.get('db');
  var b = req.body;
  var existing = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Не найдено' });
  var photo = req.file ? '/uploads/projects/' + req.file.filename : existing.photo;
  db.prepare(
    'UPDATE projects SET title=?, area=?, floors=?, material=?, style=?, rooms=?, price=?, description=?, photo=? WHERE id=?'
  ).run(b.title || existing.title, b.area || existing.area, b.floors || existing.floors, b.material || existing.material, b.style || existing.style, b.rooms || existing.rooms, b.price || existing.price, b.description || existing.description, photo, req.params.id);
  res.json({ ok: true });
});

router.delete('/:id', requireOwnerOrAdmin('projects'), function (req, res) {
  var db = req.app.get('db');
  db.prepare('DELETE FROM projects WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
