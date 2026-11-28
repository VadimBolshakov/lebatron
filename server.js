var express = require('express');
var session = require('express-session');
var path = require('path');
var fs = require('fs');
var Database = require('better-sqlite3');

var app = express();
var PORT = process.env.PORT || 3005;

// Database
var dbPath = path.join(__dirname, 'db', 'buildland.db');
var db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Run schema
var schema = fs.readFileSync(path.join(__dirname, 'db', 'schema.sql'), 'utf8');
db.exec(schema);

// Миграция: поля для статей от бота (ALTER TABLE падает, если колонка уже есть)
['origin TEXT', 'external_id TEXT', 'source_name TEXT', 'source_url TEXT',
 'source_published_at TEXT', 'rubric TEXT', 'tags TEXT'].forEach(function (col) {
  try { db.exec('ALTER TABLE blog_posts ADD COLUMN ' + col); } catch (e) { /* уже есть */ }
});
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_blog_external_id ON blog_posts(external_id)');
db.exec('CREATE INDEX IF NOT EXISTS idx_blog_source_url ON blog_posts(source_url)');

// Create default admin if not exists
var bcrypt = require('bcryptjs');
var admin = db.prepare('SELECT id FROM users WHERE role = ?').get('admin');
if (!admin) {
  var initialPassword = require('crypto').randomBytes(9).toString('base64');
  var hash = bcrypt.hashSync(initialPassword, 10);
  db.prepare('INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)').run('Администратор', 'admin@buildland.ru', hash, 'admin');
  console.log('Admin created: admin@buildland.ru / ' + initialPassword);
}

// Seed demo data
var adminUser = db.prepare('SELECT id FROM users WHERE role = ?').get('admin');
var adminId = adminUser ? adminUser.id : 1;
var landCount = db.prepare('SELECT COUNT(*) as c FROM lands').get().c;
if (landCount === 0) {
  console.log('Seeding demo data...');
  var insertLand = db.prepare('INSERT INTO lands (user_id, title, direction, distance, area, price, electricity, gas, water, sewage, description, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  insertLand.run(adminId, 'Участок 12 соток в КП «Лесная поляна»', 'Новорижское ш.', 25, 12, 2850000, 1, 1, 1, 0, 'Ровный участок в окружении леса. Все центральные коммуникации подведены. Развитая инфраструктура посёлка. Рядом школа и магазины.', 'active');
  insertLand.run(adminId, 'Участок 15 соток у озера «Тихие зори»', 'Минское ш.', 40, 15, 4200000, 1, 1, 1, 1, 'Панорамный вид на озеро. Первая линия. Все коммуникации. Охраняемый посёлок с управляющей компанией.', 'active');
  insertLand.run(adminId, 'Участок 20 соток с лесом «Дубравы»', 'Симферопольское ш.', 55, 20, 1950000, 1, 0, 1, 0, 'Просторный участок на опушке леса. Электричество и скважина. Отличное место для большого дома.', 'active');
  insertLand.run(adminId, 'Участок 10 соток «Подмосковные вечера»', 'Дмитровское ш.', 35, 10, 3500000, 1, 1, 1, 1, 'Участок в закрытом посёлке премиум-класса. Все коммуникации. Школа и детский сад в посёлке.', 'active');
  insertLand.run(adminId, 'Участок 25 соток у реки «Речной бриз»', 'Калужское ш.', 60, 25, 2100000, 1, 0, 1, 0, 'Большой участок с выходом к реке. Электричество 15 кВт. Подъезд по асфальтовой дороге.', 'active');
  insertLand.run(adminId, 'Участок 8 соток «Берёзовая роща»', 'Ярославское ш.', 45, 8, 1650000, 1, 1, 1, 0, 'Компактный участок для небольшого дома. Газ магистральный. Электричка 15 минут пешком.', 'active');

  var insertProject = db.prepare('INSERT INTO projects (user_id, title, area, floors, material, style, rooms, price, description, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  insertProject.run(adminId, 'Проект «Скандинавия» — 180 м²', 180, '2', 'Газобетон', 'Современный', 4, 5400000, 'Современный дом в скандинавском стиле. 4 спальни, 2 санузла, просторная гостиная с панорамными окнами, терраса.', 'active');
  insertProject.run(adminId, 'Проект «Классика» — 220 м²', 220, '2', 'Кирпич', 'Классический', 5, 8100000, 'Классический кирпичный дом. 5 спален, кабинет, каминный зал, гараж на 2 машины, терраса.', 'active');
  insertProject.run(adminId, 'Проект «Барнхаус» — 140 м²', 140, '1 + мансарда', 'Каркасный', 'Барнхаус', 3, 3900000, 'Стильный барнхаус с двусветной гостиной. 3 спальни, студийная кухня-гостиная, второй свет.', 'active');
  insertProject.run(adminId, 'Проект «Шале Альпийское» — 200 м²', 200, '2', 'Дерево', 'Шале', 4, 7200000, 'Альпийское шале из клеёного бруса. Панорамное остекление, камин, сауна, балконы.', 'active');
  insertProject.run(adminId, 'Проект «Минимал» — 120 м²', 120, '1', 'SIP-панели', 'Минимализм', 3, 2800000, 'Компактный одноэтажный дом. Плоская кровля, патио, открытая планировка. Быстрый монтаж.', 'active');
  insertProject.run(adminId, 'Проект «Усадьба» — 280 м²', 280, '2', 'Кирпич', 'Классический', 6, 12500000, 'Просторная усадьба для большой семьи. Бильярдная, библиотека, зимний сад, гараж на 3 авто.', 'active');

  var insertContractor = db.prepare('INSERT INTO contractors (user_id, company_name, specialization, experience, objects_count, region, description, verified, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  insertContractor.run(adminId, 'СтройДом Про', 'Строительство под ключ', 15, 200, 'Москва и МО', 'Более 200 построенных домов за 15 лет. Гарантия 5 лет. Полный цикл строительства из кирпича, газобетона, монолита.', 1, 'active');
  insertContractor.run(adminId, 'ЭкоДом', 'Деревянное домостроение', 8, 85, 'СПб и ЛО', 'Экологичные дома из дерева. Собственное производство CLT-панелей. Строительство за 3 месяца.', 1, 'active');
  insertContractor.run(adminId, 'ФундаментКрепкий', 'Фундаменты', 12, 340, 'Москва и МО', 'Специализация на фундаментах любой сложности. Геологические изыскания. Гарантия 10 лет.', 1, 'active');
  insertContractor.run(adminId, 'РемонтМастер', 'Отделочные работы', 10, 500, 'Москва', 'Полный спектр отделочных работ для загородных домов. Дизайн-проект в подарок при заказе от 150 м².', 1, 'active');
  insertContractor.run(adminId, 'КровляРу', 'Кровля', 7, 180, 'Вся Россия', 'Монтаж кровли любой сложности. Мансардные окна, водосточные системы. Гарантия на работу 7 лет.', 1, 'active');
  insertContractor.run(adminId, 'ИнжСистемы', 'Инженерные системы', 11, 420, 'Екатеринбург', 'Проектирование и монтаж всех инженерных систем. Умный дом. Гарантия и сервисное обслуживание.', 1, 'active');

  var insertTender = db.prepare('INSERT INTO tenders (user_id, title, category, description, budget_min, budget_max, deadline, region, phone, email, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  insertTender.run(adminId, 'Строительство дома из газобетона 180 м²', 'Строительство под ключ', 'Ищем подрядчика для строительства двухэтажного дома из газобетона под ключ. Фундамент — монолитная плита. Проект готов. Участок — Новорижское шоссе, 30 км от МКАД.', 5000000, 7000000, 'до 8 месяцев', 'Москва и МО', '+7(999)111-22-33', 'demo@buildland.ru', 'open');
  insertTender.run(adminId, 'Устройство фундамента (монолитная плита 12x14)', 'Фундамент', 'Требуется устройство монолитной плиты 12x14 м с утеплением. Грунт — суглинок. Геология выполнена. Нужна гарантия от 5 лет.', 800000, 1200000, 'до 1 месяца', 'Ленинградская обл.', '+7(999)222-33-44', 'demo@buildland.ru', 'open');
  insertTender.run(adminId, 'Внутренняя отделка дома 250 м² под ключ', 'Отделочные работы', 'Отделочные работы в загородном доме: штукатурка, плитка в санузлах, ламинат, покраска стен. Материалы закуплены.', 2500000, 3500000, 'до 3 месяцев', 'Москва и МО', '+7(999)333-44-55', 'demo@buildland.ru', 'open');
  insertTender.run(adminId, 'Монтаж кровли (металлочерепица, 280 м²)', 'Кровля', 'Монтаж кровли из металлочерепицы на двускатную крышу. Стропильная система готова. Включая водосточную систему.', 450000, 650000, 'до 3 недель', 'Краснодарский край', '+7(999)444-55-66', 'demo@buildland.ru', 'open');
  insertTender.run(adminId, 'Ландшафтный дизайн участка 15 соток', 'Ландшафтный дизайн', 'Нужен проект ландшафтного дизайна и его реализация. Парковка, зона барбекю, детская площадка, газон, посадка деревьев.', 1500000, 2500000, 'до 2 месяцев', 'Екатеринбург', '+7(999)555-66-77', 'demo@buildland.ru', 'open');

  var insertBlog = db.prepare('INSERT INTO blog_posts (user_id, title, category, content, reading_time, status) VALUES (?, ?, ?, ?, ?, ?)');
  insertBlog.run(adminId, 'Обзор рынка ИЖС за I квартал 2026: цены, спрос, тренды', 'Аналитика', 'Рынок индивидуального жилищного строительства в I квартале 2026 года продемонстрировал устойчивый рост. Средняя стоимость земельных участков в Московской области выросла на 8% по сравнению с аналогичным периодом прошлого года. Наибольший спрос наблюдается на участки площадью 10-15 соток с подведёнными коммуникациями на расстоянии 30-50 км от МКАД. Газобетон остаётся самым популярным материалом для строительства (42% новых проектов), на втором месте — каркасные технологии (28%).', 12, 'published');
  insertBlog.run(adminId, 'Стоимость строительства загородного дома: сравнение по регионам', 'Аналитика', 'Стоимость строительства загородного дома значительно варьируется в зависимости от региона. Москва и Московская область остаются самыми дорогими — средняя стоимость строительства под ключ составляет 55-70 тыс. руб./м². В Санкт-Петербурге и Ленинградской области — 45-60 тыс. руб./м². Наиболее доступные регионы: Новосибирск (35-45 тыс. руб./м²), Краснодарский край (40-50 тыс. руб./м²).', 15, 'published');
  insertBlog.run(adminId, 'Популярные материалы для ИЖС в 2026 году: статистика и прогнозы', 'Аналитика', 'Анализ данных за 2025-2026 годы показывает смещение предпочтений застройщиков в сторону энергоэффективных материалов. Доля CLT-панелей выросла с 3% до 8%. Клеёный брус сохраняет стабильную долю (12%). Кирпич теряет позиции (с 25% до 20%), уступая газобетону и каркасным технологиям. Ожидается дальнейший рост спроса на SIP-панели и модульные конструкции.', 10, 'published');
  insertBlog.run(adminId, 'Газобетон или кирпич: что выбрать для загородного дома', 'Строительство', 'Подробное сравнение двух популярных материалов по теплоизоляции, прочности, стоимости и скорости строительства.', 8, 'published');
  insertBlog.run(adminId, 'Ипотека на ИЖС в 2026: условия, ставки и подводные камни', 'Финансы', 'Разбираем актуальные программы кредитования для строительства частного дома и эскроу-счета по ФЗ-136.', 12, 'published');
  insertBlog.run(adminId, 'Планировка участка 10 соток: зонирование, дорожки, посадки', 'Ландшафт', 'Пошаговое руководство по грамотному зонированию участка с учётом нормативов и удобства проживания.', 10, 'published');

  console.log('Demo data seeded: 6 lands, 6 projects, 6 contractors, 5 tenders, 6 blog posts');
}

// Seed portfolio/reviews for contractors (runs separately — таблицы могли быть добавлены позже)
var firstContractor = db.prepare('SELECT id FROM contractors ORDER BY id LIMIT 1').get();
if (firstContractor) {
  var portfolioCount = db.prepare('SELECT COUNT(*) as c FROM contractor_portfolio').get().c;
  if (portfolioCount === 0) {
    var contractors6 = db.prepare('SELECT id FROM contractors ORDER BY id LIMIT 6').all();
    var insPortfolio = db.prepare('INSERT INTO contractor_portfolio (contractor_id, photo, title, description) VALUES (?, ?, ?, ?)');
    var housePhotos = ['/images/houses/house1.jpg', '/images/houses/house2.jpg', '/images/houses/house3.jpg'];
    var landPhotos = ['/images/land/land1.jpg', '/images/land/land2.jpg', '/images/land/land3.jpg'];
    var worksByContractor = [
      [ // СтройДом Про
        { photo: housePhotos[0], title: 'Дом из газобетона 180 м²', desc: 'Новая Рига, 25 км. Срок строительства — 6 месяцев. Фундамент УШП, двухэтажный, утеплён эковатой.' },
        { photo: housePhotos[1], title: 'Коттедж из кирпича 240 м²', desc: 'Минское ш., 35 км. Ленточный фундамент, кладка в 2 кирпича, мансардный этаж.' },
        { photo: housePhotos[2], title: 'Загородный дом 160 м²', desc: 'Дмитровское ш., 30 км. Газобетон D500, облицовка клинкером, витражное остекление.' }
      ],
      [ // ЭкоДом
        { photo: housePhotos[2], title: 'Дом из CLT-панелей 120 м²', desc: 'Ленобласть. Срок монтажа — 8 недель. Экологичная древесина, собственное производство.' },
        { photo: housePhotos[0], title: 'Баня-шале из клеёного бруса', desc: 'Карельский перешеек. Комплексный объект с сауной, купелью и зоной отдыха.' }
      ],
      [ // ФундаментКрепкий
        { photo: landPhotos[0], title: 'УШП 10×12 м с тёплым полом', desc: 'Московская область. Геология выполнена, плита 300 мм, интегрированы коммуникации.' },
        { photo: landPhotos[1], title: 'Свайно-ростверковый фундамент', desc: 'Сложный рельеф. 24 сваи по 8 м, ростверк 400×400. Гарантия 10 лет.' },
        { photo: landPhotos[2], title: 'Ленточный фундамент 15×18', desc: 'Под двухэтажный дом из газобетона. Глубина 1,8 м, арматурный каркас.' }
      ],
      [], // RemontMaster — пусто, чтобы продемонстрировать пустое состояние
      [ // КровляРу
        { photo: housePhotos[1], title: 'Двускатная кровля из металлочерепицы', desc: '280 м², утепление 200 мм, подшивка карнизов, водосточная система.' }
      ],
      []  // ИнжСистемы — пусто
    ];
    contractors6.forEach(function(c, i) {
      (worksByContractor[i] || []).forEach(function(w) {
        insPortfolio.run(c.id, w.photo, w.title, w.desc);
      });
    });
    console.log('Seeded portfolio works for contractors');
  }

  var reviewsCount = db.prepare('SELECT COUNT(*) as c FROM contractor_reviews').get().c;
  if (reviewsCount === 0) {
    var contractors6r = db.prepare('SELECT id FROM contractors ORDER BY id LIMIT 6').all();
    var insReview = db.prepare("INSERT INTO contractor_reviews (contractor_id, author_id, author_name, rating, text, status) VALUES (?, NULL, ?, ?, ?, 'published')");
    var reviewsByContractor = [
      [
        { name: 'Алексей К.', rating: 5, text: 'Построили дом под ключ за 7 месяцев. Смета соблюдена, все сроки выдержаны. Качество отличное, гарантия работает.' },
        { name: 'Мария В.', rating: 4, text: 'Хорошие ребята, но с отделкой были мелкие замечания — устранили. Рекомендую для строительства коробки.' }
      ],
      [
        { name: 'Сергей П.', rating: 5, text: 'Дом из CLT-панелей собрали за 2 месяца! Тепло, сухо, никаких усадочных щелей. Доволен выбором.' }
      ],
      [
        { name: 'Виктор М.', rating: 5, text: 'УШП сделали идеально. Геометрия, отметки, арматура — всё по проекту. Спустя 2 зимы — ни одной трещины.' },
        { name: 'Ирина Д.', rating: 5, text: 'Грамотная геология, предложили оптимальный фундамент. Сдали раньше срока. Работают профессионалы.' },
        { name: 'Денис А.', rating: 4, text: 'Сделали свайно-ростверковый в сложных условиях. Небольшая задержка из-за погоды, но качество претензий не вызывает.' }
      ],
      [
        { name: 'Ольга Т.', rating: 4, text: 'Отделка на уровне, дизайн-проект помог сэкономить. Пару раз пришлось переделать плитку в санузле.' }
      ],
      [
        { name: 'Павел Р.', rating: 5, text: 'Кровлю смонтировали за 10 дней. Всё аккуратно, чисто, вывезли мусор. Водостоки не текут.' }
      ],
      [
        { name: 'Антон С.', rating: 5, text: 'Полный пакет инженерки: отопление, вентиляция, умный дом. Всё запустили с первого раза. Рекомендую.' }
      ]
    ];
    contractors6r.forEach(function(c, i) {
      (reviewsByContractor[i] || []).forEach(function(r) {
        insReview.run(c.id, r.name, r.rating, r.text);
      });
    });
    console.log('Seeded reviews for contractors');
  }
}

app.set('db', db);

// Секреты — вне папки сайта: /etc/lebahot/secrets.json { sessionSecret, botApiToken }
var SECRETS_PATH = process.env.LEBAHOT_SECRETS || '/etc/lebahot/secrets.json';
var secrets = {};
try { secrets = JSON.parse(fs.readFileSync(SECRETS_PATH, 'utf8')); }
catch (e) { console.warn('Секреты не найдены (' + SECRETS_PATH + '), используются dev-значения'); }
app.set('secrets', secrets);

// API для бота заказчика — до общего express.json: свой лимит тела 5 МБ и без сессий
app.use('/api/bot', require('./routes/bot'));

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
var FileStore = require('session-file-store')(session);
app.set('trust proxy', 1);
app.use(session({
  store: new FileStore({ path: path.join(__dirname, 'db', 'sessions'), ttl: 7 * 24 * 60 * 60, retries: 0 }),
  secret: secrets.sessionSecret || 'dev-only-session-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 7 * 24 * 60 * 60 * 1000, sameSite: 'lax', httpOnly: true }
}));

// Static files
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/css', express.static(path.join(__dirname, 'css')));
app.use('/js', express.static(path.join(__dirname, 'js')));
app.use('/images', express.static(path.join(__dirname, 'images')));
// Из корня отдаём только публичные файлы: страницы, favicon, robots, sitemap.
// Без этой проверки наружу уходили db/, routes/, server.js, package.json.
var PUBLIC_ROOT_FILE = /^\/[\w-]*(\.(html|ico|txt|xml))?$/;
app.use(function (req, res, next) {
  if (!PUBLIC_ROOT_FILE.test(req.path)) return next();
  express.static(path.join(__dirname), { index: 'index.html', extensions: ['html'], dotfiles: 'deny' })(req, res, next);
});

// API routes
app.use('/api', require('./routes/auth'));
app.use('/api/lands', require('./routes/lands'));
app.use('/api/projects', require('./routes/projects'));
app.use('/api/contractors', require('./routes/contractors'));
app.use('/api/tenders', require('./routes/tenders'));
app.use('/api/blog', require('./routes/blog'));
app.use('/api/admin', require('./routes/admin'));

// Views
app.get('/login', function (req, res) { res.sendFile(path.join(__dirname, 'views', 'login.html')); });
app.get('/register', function (req, res) { res.sendFile(path.join(__dirname, 'views', 'register.html')); });
app.get('/cabinet', function (req, res) { res.sendFile(path.join(__dirname, 'views', 'cabinet.html')); });
app.get('/admin', function (req, res) { res.sendFile(path.join(__dirname, 'views', 'admin.html')); });
app.get('/article/:id', function (req, res) { res.sendFile(path.join(__dirname, 'views', 'article.html')); });
app.get('/land/:id', function (req, res) { res.sendFile(path.join(__dirname, 'views', 'land.html')); });
app.get('/project/:id', function (req, res) { res.sendFile(path.join(__dirname, 'views', 'project.html')); });
app.get('/contractor/:id', function (req, res) { res.sendFile(path.join(__dirname, 'views', 'contractor.html')); });

// 404
app.use(function (req, res) {
  res.status(404).sendFile(path.join(__dirname, '404.html'));
});

app.listen(PORT, function () {
  console.log('BuildLand.ru server running on http://localhost:' + PORT);
});
