var express = require('express');
var bcrypt = require('bcryptjs');
var router = express.Router();

router.post('/register', function (req, res) {
  var db = req.app.get('db');
  var { name, email, phone, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Заполните все обязательные поля' });
  }
  email = String(email).trim();
  var emailRe = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
  if (!emailRe.test(email)) {
    return res.status(400).json({ error: 'Некорректный email (только латиница)' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Пароль должен содержать минимум 6 символов' });
  }
  if (/[а-яё]/i.test(password)) {
    return res.status(400).json({ error: 'Пароль не должен содержать русские буквы' });
  }
  var phoneDigits = String(phone || '').replace(/\D/g, '');
  if (phoneDigits.length !== 11) {
    return res.status(400).json({ error: 'Укажите корректный номер телефона' });
  }
  var existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    return res.status(400).json({ error: 'Пользователь с таким email уже зарегистрирован' });
  }
  var hash = bcrypt.hashSync(password, 10);
  var result = db.prepare('INSERT INTO users (name, email, phone, password) VALUES (?, ?, ?, ?)').run(name, email, phone || null, hash);
  req.session.userId = result.lastInsertRowid;
  req.session.role = 'user';
  req.session.userName = name;
  res.json({ ok: true, user: { id: result.lastInsertRowid, name: name, email: email, role: 'user' } });
});

router.post('/login', function (req, res) {
  var db = req.app.get('db');
  var { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Введите email и пароль' });
  }
  var user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: 'Неверный email или пароль' });
  }
  req.session.userId = user.id;
  req.session.role = user.role;
  req.session.userName = user.name;
  res.json({ ok: true, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

router.post('/logout', function (req, res) {
  req.session.destroy();
  res.json({ ok: true });
});

router.get('/me', function (req, res) {
  if (!req.session || !req.session.userId) {
    return res.json({ user: null });
  }
  var db = req.app.get('db');
  var user = db.prepare('SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?').get(req.session.userId);
  res.json({ user: user || null });
});

module.exports = router;
