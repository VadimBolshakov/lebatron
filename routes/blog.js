var express = require('express');
var multer = require('multer');
var path = require('path');
var { requireAdmin } = require('../middleware/auth');
var router = express.Router();

var storage = multer.diskStorage({
  destination: function (req, file, cb) { cb(null, path.join(__dirname, '..', 'uploads', 'blog')); },
  filename: function (req, file, cb) { cb(null, Date.now() + '-' + file.originalname.replace(/[^a-zA-Z0-9.]/g, '_')); }
});
var upload = multer({ storage: storage, limits: { fileSize: 5 * 1024 * 1024 } });

// Картинки внутри текста статьи (кнопка «Картинка» в редакторе) — только растровые форматы
var imageUpload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: function (req, file, cb) {
    cb(null, /^image\/(jpeg|png|webp|gif)$/.test(file.mimetype));
  }
});

router.post('/image', requireAdmin, function (req, res) {
  imageUpload.single('image')(req, res, function (err) {
    if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Файл больше 5 МБ' : 'Не удалось загрузить файл' });
    if (!req.file) return res.status(400).json({ error: 'Нужна картинка JPG, PNG, WebP или GIF' });
    res.json({ ok: true, url: '/uploads/blog/' + req.file.filename });
  });
});

router.get('/', function (req, res) {
  var db = req.app.get('db');
  var where = ["status = 'published'"];
  var params = [];
  if (req.query.category) { where.push('category = ?'); params.push(req.query.category); }
  var sql = 'SELECT blog_posts.*, users.name as author_name FROM blog_posts LEFT JOIN users ON blog_posts.user_id = users.id WHERE ' + where.join(' AND ') + ' ORDER BY created_at DESC';
  var items = db.prepare(sql).all(...params);
  res.json({ items: items });
});

router.get('/:id', function (req, res) {
  var db = req.app.get('db');
  var item = db.prepare('SELECT blog_posts.*, users.name as author_name FROM blog_posts LEFT JOIN users ON blog_posts.user_id = users.id WHERE blog_posts.id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'Не найдено' });
  // Черновики и отклонённые видит только админ (предпросмотр перед публикацией)
  if (item.status !== 'published' && req.session.role !== 'admin') return res.status(404).json({ error: 'Не найдено' });
  res.json({ item: item });
});

router.post('/', requireAdmin, upload.single('photo'), function (req, res) {
  var db = req.app.get('db');
  var b = req.body;
  var photo = req.file ? '/uploads/blog/' + req.file.filename : null;
  var result = db.prepare(
    'INSERT INTO blog_posts (user_id, title, category, content, photo, reading_time, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(req.session.userId, b.title, b.category, b.content, photo, b.reading_time || null, b.status || 'published');
  res.json({ ok: true, id: result.lastInsertRowid });
});

router.put('/:id', requireAdmin, upload.single('photo'), function (req, res) {
  var db = req.app.get('db');
  var b = req.body;
  var existing = db.prepare('SELECT * FROM blog_posts WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Не найдено' });
  var photo = req.file ? '/uploads/blog/' + req.file.filename : existing.photo;
  if (b.content && existing.origin === 'bot') b.content = externalLinksNofollow(b.content);
  db.prepare(
    'UPDATE blog_posts SET title=?, category=?, content=?, photo=?, reading_time=?, status=? WHERE id=?'
  ).run(b.title || existing.title, b.category || existing.category, b.content || existing.content, photo, b.reading_time || existing.reading_time, b.status || existing.status, req.params.id);
  res.json({ ok: true });
});

router.delete('/:id', requireAdmin, function (req, res) {
  var db = req.app.get('db');
  db.prepare('DELETE FROM blog_posts WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Ссылки на источники в статьях бота — nofollow (так их принимает routes/bot.js).
// Редактор Quill при сохранении переписывает rel на "noopener noreferrer", возвращаем.
function externalLinksNofollow(html) {
  return html.replace(/<a\s([^>]*)>/gi, function (m, attrs) {
    if (!/href="https?:\/\//i.test(attrs) || /href="https?:\/\/(www\.)?lebahot\.com/i.test(attrs)) return m;
    return '<a ' + attrs.replace(/\s*rel="[^"]*"/i, '').trim() + ' rel="nofollow noopener">';
  });
}

module.exports = router;
