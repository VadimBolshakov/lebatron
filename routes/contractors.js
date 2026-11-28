var express = require('express');
var multer = require('multer');
var path = require('path');
var { requireAuth, requireOwnerOrAdmin } = require('../middleware/auth');
var router = express.Router();

var storage = multer.diskStorage({
  destination: function (req, file, cb) { cb(null, path.join(__dirname, '..', 'uploads', 'contractors')); },
  filename: function (req, file, cb) { cb(null, Date.now() + '-' + file.originalname.replace(/[^a-zA-Z0-9.]/g, '_')); }
});
var upload = multer({ storage: storage, limits: { fileSize: 5 * 1024 * 1024 } });

var portfolioStorage = multer.diskStorage({
  destination: function (req, file, cb) { cb(null, path.join(__dirname, '..', 'uploads', 'portfolio')); },
  filename: function (req, file, cb) { cb(null, Date.now() + '-' + file.originalname.replace(/[^a-zA-Z0-9.]/g, '_')); }
});
var uploadPortfolio = multer({ storage: portfolioStorage, limits: { fileSize: 8 * 1024 * 1024 } });

router.get('/', function (req, res) {
  var db = req.app.get('db');
  var where = ['status = ?'];
  var params = ['active'];
  if (req.query.specialization) { where.push('specialization = ?'); params.push(req.query.specialization); }
  if (req.query.region) { where.push('region = ?'); params.push(req.query.region); }
  if (req.query.verified) { where.push('verified = 1'); }
  var items = db.prepare('SELECT contractors.*, users.name as author_name FROM contractors LEFT JOIN users ON contractors.user_id = users.id WHERE ' + where.join(' AND ') + ' ORDER BY created_at DESC').all(...params);
  res.json({ items: items });
});

router.get('/:id', function (req, res) {
  var db = req.app.get('db');
  var item = db.prepare('SELECT contractors.*, users.name as author_name FROM contractors LEFT JOIN users ON contractors.user_id = users.id WHERE contractors.id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'Не найдено' });
  res.json({ item: item });
});

router.post('/', requireAuth, upload.single('photo'), function (req, res) {
  var db = req.app.get('db');
  var b = req.body;
  var photo = req.file ? '/uploads/contractors/' + req.file.filename : null;
  var result = db.prepare(
    'INSERT INTO contractors (user_id, company_name, specialization, experience, objects_count, region, description, photo) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(req.session.userId, b.company_name, b.specialization, b.experience || null, b.objects_count || null, b.region, b.description, photo);
  res.json({ ok: true, id: result.lastInsertRowid });
});

router.put('/:id', requireOwnerOrAdmin('contractors'), upload.single('photo'), function (req, res) {
  var db = req.app.get('db');
  var b = req.body;
  var existing = db.prepare('SELECT * FROM contractors WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Не найдено' });
  var photo = req.file ? '/uploads/contractors/' + req.file.filename : existing.photo;
  db.prepare(
    'UPDATE contractors SET company_name=?, specialization=?, experience=?, objects_count=?, region=?, description=?, photo=? WHERE id=?'
  ).run(b.company_name || existing.company_name, b.specialization || existing.specialization, b.experience || existing.experience, b.objects_count || existing.objects_count, b.region || existing.region, b.description || existing.description, photo, req.params.id);
  res.json({ ok: true });
});

router.delete('/:id', requireOwnerOrAdmin('contractors'), function (req, res) {
  var db = req.app.get('db');
  db.prepare('DELETE FROM contractors WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ─── Отзывы ────────────────────────────────────────────────────────────────
router.get('/:id/reviews', function (req, res) {
  var db = req.app.get('db');
  var items = db.prepare(
    "SELECT contractor_reviews.*, users.name as user_name FROM contractor_reviews LEFT JOIN users ON contractor_reviews.author_id = users.id WHERE contractor_id = ? AND status = 'published' ORDER BY created_at DESC"
  ).all(req.params.id);
  var agg = db.prepare("SELECT AVG(rating) as avg_rating, COUNT(*) as total FROM contractor_reviews WHERE contractor_id = ? AND status = 'published'").get(req.params.id);
  res.json({
    items: items,
    avg_rating: agg.avg_rating ? Math.round(agg.avg_rating * 10) / 10 : null,
    total: agg.total
  });
});

router.post('/:id/reviews', requireAuth, function (req, res) {
  var db = req.app.get('db');
  var b = req.body;
  var contractor = db.prepare('SELECT id FROM contractors WHERE id = ?').get(req.params.id);
  if (!contractor) return res.status(404).json({ error: 'Подрядчик не найден' });
  var text = (b.text || '').trim();
  var rating = parseInt(b.rating, 10);
  if (!text) return res.status(400).json({ error: 'Нужен текст отзыва' });
  if (!(rating >= 1 && rating <= 5)) return res.status(400).json({ error: 'Рейтинг 1–5' });
  var user = db.prepare('SELECT name FROM users WHERE id = ?').get(req.session.userId);
  db.prepare(
    "INSERT INTO contractor_reviews (contractor_id, author_id, author_name, rating, text, status) VALUES (?, ?, ?, ?, ?, 'moderation')"
  ).run(req.params.id, req.session.userId, user ? user.name : null, rating, text);
  res.json({ ok: true });
});

// ─── Портфолио ─────────────────────────────────────────────────────────────
router.get('/:id/portfolio', function (req, res) {
  var db = req.app.get('db');
  var items = db.prepare('SELECT * FROM contractor_portfolio WHERE contractor_id = ? ORDER BY created_at DESC').all(req.params.id);
  res.json({ items: items });
});

router.post('/:id/portfolio', requireAuth, uploadPortfolio.single('photo'), function (req, res) {
  var db = req.app.get('db');
  var contractor = db.prepare('SELECT user_id FROM contractors WHERE id = ?').get(req.params.id);
  if (!contractor) return res.status(404).json({ error: 'Подрядчик не найден' });
  var isAdmin = req.session.role === 'admin';
  if (!isAdmin && contractor.user_id !== req.session.userId) {
    return res.status(403).json({ error: 'Можно добавлять работы только в своё портфолио' });
  }
  var photo = req.file ? '/uploads/portfolio/' + req.file.filename : null;
  var b = req.body;
  var result = db.prepare(
    'INSERT INTO contractor_portfolio (contractor_id, photo, title, description) VALUES (?, ?, ?, ?)'
  ).run(req.params.id, photo, b.title || null, b.description || null);
  res.json({ ok: true, id: result.lastInsertRowid });
});

router.delete('/:id/portfolio/:pid', requireAuth, function (req, res) {
  var db = req.app.get('db');
  var contractor = db.prepare('SELECT user_id FROM contractors WHERE id = ?').get(req.params.id);
  if (!contractor) return res.status(404).json({ error: 'Подрядчик не найден' });
  var isAdmin = req.session.role === 'admin';
  if (!isAdmin && contractor.user_id !== req.session.userId) {
    return res.status(403).json({ error: 'Нет прав' });
  }
  db.prepare('DELETE FROM contractor_portfolio WHERE id = ? AND contractor_id = ?').run(req.params.pid, req.params.id);
  res.json({ ok: true });
});

// ─── Заявка «Запросить КП» ─────────────────────────────────────────────────
router.post('/:id/request', function (req, res) {
  var db = req.app.get('db');
  var contractor = db.prepare('SELECT id FROM contractors WHERE id = ?').get(req.params.id);
  if (!contractor) return res.status(404).json({ error: 'Подрядчик не найден' });
  var b = req.body;
  var name = (b.name || '').trim();
  var phone = (b.phone || '').trim();
  if (!name || !phone) return res.status(400).json({ error: 'Имя и телефон обязательны' });
  db.prepare(
    "INSERT INTO contractor_requests (contractor_id, name, phone, email, message, budget) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(req.params.id, name, phone, b.email || null, b.message || null, b.budget || null);
  res.json({ ok: true });
});

module.exports = router;
