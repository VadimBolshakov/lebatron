// Приём статей от бота заказчика. Статьи создаются черновиками (status='draft')
// и выходят на сайт только после одобрения модератором в админке.
// Контракт описан в docs/bot-api.md — при изменении полей обновлять и его.
var express = require('express');
var crypto = require('crypto');
var router = express.Router();

var MAX_ARTICLES = 50;
var DEFAULT_CATEGORY = 'Аналитика';
var CATEGORIES = ['Аналитика', 'Строительство', 'Финансы', 'Ландшафт', 'Юридическое', 'Участки', 'Коммуникации', 'Проектирование'];

router.use(express.json({ limit: '5mb' }));

// Bearer-токен из /etc/lebahot/secrets.json (botApiToken)
router.use(function (req, res, next) {
  var expected = (req.app.get('secrets') || {}).botApiToken;
  if (!expected) return res.status(503).json({ error: 'Приём статей не настроен на сервере' });
  var header = req.get('Authorization') || '';
  var token = header.indexOf('Bearer ') === 0 ? header.slice(7).trim() : '';
  var a = Buffer.from(token);
  var b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: 'Неверный или отсутствующий токен' });
  }
  next();
});

router.get('/ping', function (req, res) {
  res.json({ ok: true, categories: CATEGORIES, max_articles: MAX_ARTICLES });
});

router.post('/articles', function (req, res) {
  var body = req.body || {};
  var list = Array.isArray(body.articles) ? body.articles : (body.title ? [body] : null);
  if (!list) return res.status(400).json({ error: 'Ожидается {"articles": [...]} или одна статья с полем title' });
  if (!list.length) return res.status(400).json({ error: 'Список статей пуст' });
  if (list.length > MAX_ARTICLES) return res.status(400).json({ error: 'Не больше ' + MAX_ARTICLES + ' статей за запрос' });

  var db = req.app.get('db');
  var admin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get();
  var findByExternal = db.prepare('SELECT id FROM blog_posts WHERE external_id = ?');
  var findBySource = db.prepare('SELECT id FROM blog_posts WHERE source_url = ?');
  var insert = db.prepare(
    'INSERT INTO blog_posts (user_id, title, category, content, reading_time, status, origin, external_id, ' +
    'source_name, source_url, source_published_at, rubric, tags) ' +
    "VALUES (?, ?, ?, ?, ?, 'draft', 'bot', ?, ?, ?, ?, ?, ?)"
  );

  var result = { ok: true, received: list.length, created: [], duplicates: [], errors: [] };

  db.transaction(function () {
    list.forEach(function (raw, index) {
      var a = normalize(raw);
      if (a.error) {
        result.errors.push({ index: index, external_id: a.external_id, error: a.error });
        return;
      }
      var existing = (a.external_id && findByExternal.get(a.external_id)) || (a.source_url && findBySource.get(a.source_url));
      if (existing) {
        result.duplicates.push({ index: index, external_id: a.external_id, id: existing.id });
        return;
      }
      var info = insert.run(admin ? admin.id : null, a.title, a.category, a.content, a.reading_time,
        a.external_id, a.source_name, a.source_url, a.source_published_at, a.rubric, a.tags);
      result.created.push({ index: index, external_id: a.external_id, id: Number(info.lastInsertRowid) });
    });
  })();

  console.log('[bot] статей: ' + list.length + ', создано: ' + result.created.length +
    ', дублей: ' + result.duplicates.length + ', ошибок: ' + result.errors.length);
  res.json(result);
});

// Однострочные поля (заголовок, источник, теги): HTML не допускается —
// заголовки выводятся на сайте через innerHTML.
function str(v, max) {
  if (v === undefined || v === null) return null;
  var s = String(v).replace(/<[^>]*>/g, '').replace(/[<>]/g, '').trim();
  if (!s) return null;
  return max ? s.slice(0, max) : s;
}

function normalize(raw) {
  if (!raw || typeof raw !== 'object') return { error: 'Статья должна быть объектом' };
  var a = {
    external_id: str(raw.external_id, 200),
    title: str(raw.title, 300),
    source_name: str(raw.source_name, 200),
    source_url: str(raw.source_url, 1000),
    rubric: str(raw.rubric, 100)
  };
  if (!a.title) return { error: 'Нет заголовка (title)', external_id: a.external_id };

  var content = raw.content === undefined || raw.content === null ? '' : String(raw.content).trim();
  if (!content) return { error: 'Нет текста статьи (content)', external_id: a.external_id };
  a.content = sanitizeHtml(/<[a-z][\s\S]*>/i.test(content) ? content : textToHtml(content));
  var plainLength = a.content.replace(/<[^>]+>/g, '').trim().length;
  if (plainLength < 300) return { error: 'Текст слишком короткий: ' + plainLength + ' символов, нужно от 300', external_id: a.external_id };

  if (a.source_url && !/^https?:\/\//i.test(a.source_url)) return { error: 'source_url должен начинаться с http(s)://', external_id: a.external_id };

  var category = str(raw.category, 100);
  if (category && CATEGORIES.indexOf(category) === -1) return { error: 'Неизвестная категория «' + category + '». Допустимые: ' + CATEGORIES.join(', '), external_id: a.external_id };
  a.category = category || DEFAULT_CATEGORY;

  if (raw.source_published_at) {
    var d = new Date(raw.source_published_at);
    if (isNaN(d.getTime())) return { error: 'source_published_at — не дата в формате ISO 8601', external_id: a.external_id };
    a.source_published_at = d.toISOString();
  } else {
    a.source_published_at = null;
  }

  var tags = Array.isArray(raw.tags) ? raw.tags : (raw.tags ? String(raw.tags).split(',') : []);
  tags = tags.map(function (t) { return str(t, 60); }).filter(Boolean).slice(0, 20);
  a.tags = tags.length ? tags.join(', ') : null;

  var rt = parseInt(raw.reading_time, 10);
  a.reading_time = rt > 0 && rt < 120 ? rt : Math.max(1, Math.round(plainLength / 1200));
  return a;
}

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Обычный текст: абзацы через пустую строку, переносы внутри абзаца — <br>
function textToHtml(text) {
  return text.split(/\n\s*\n/).map(function (p) {
    p = p.trim();
    return p ? '<p>' + escapeHtml(p).replace(/\n/g, '<br>') + '</p>' : '';
  }).join('');
}

// Белый список тегов: контент вставляется на страницу через innerHTML,
// поэтому всё остальное (script, style, iframe, on*-атрибуты) вырезаем.
var ALLOWED_TAGS = ['p', 'br', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'u', 'blockquote', 'a', 'table', 'thead', 'tbody', 'tr', 'th', 'td'];

function sanitizeHtml(html) {
  html = html.replace(/<(script|style|iframe|object|embed|noscript|template)[\s\S]*?<\/\1\s*>/gi, '');
  html = html.replace(/<!--[\s\S]*?-->/g, '');
  return html.replace(/<\s*(\/?)\s*([a-z0-9]+)([^>]*)>/gi, function (m, close, tag, attrs) {
    tag = tag.toLowerCase();
    if (ALLOWED_TAGS.indexOf(tag) === -1) return '';
    if (close) return '</' + tag + '>';
    if (tag === 'a') {
      var href = /href\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
      var url = href ? (href[2] || href[3] || href[4] || '') : '';
      if (!/^https?:\/\//i.test(url)) return '<a>';
      return '<a href="' + escapeHtml(url) + '" target="_blank" rel="nofollow noopener">';
    }
    return '<' + tag + '>';
  });
}

module.exports = router;
