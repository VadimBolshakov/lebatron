/* ══════════════════════════════════════════════════════════════
   BuildLand.ru — "Строим Дом"
   Единый JS-файл
   ══════════════════════════════════════════════════════════════ */

document.addEventListener('DOMContentLoaded', function() {
  initStickyHeader();
  initBurgerMenu();
  initSmoothScroll();
  initScrollToTop();
  initPhoneMasks();
  initFilterToggle();
  initTabs();
  initChips();
  initCalculator();
  initCounterAnimation();
  initAuthUI();
});

/* ── Sticky Header ── */
function initStickyHeader() {
  var header = document.querySelector('.header');
  if (!header) return;
  window.addEventListener('scroll', function() {
    if (window.scrollY > 80) {
      header.classList.add('header--scrolled');
    } else {
      header.classList.remove('header--scrolled');
    }
  });
}

/* ── Burger Menu ── */
function initBurgerMenu() {
  var burger = document.querySelector('.burger');
  var mobileNav = document.querySelector('.mobile-nav');
  if (!burger || !mobileNav) return;

  burger.addEventListener('click', function() {
    burger.classList.toggle('open');
    mobileNav.classList.toggle('open');
    document.body.style.overflow = mobileNav.classList.contains('open') ? 'hidden' : '';
  });

  mobileNav.querySelectorAll('a').forEach(function(link) {
    link.addEventListener('click', function() {
      burger.classList.remove('open');
      mobileNav.classList.remove('open');
      document.body.style.overflow = '';
    });
  });
}

/* ── Smooth Scroll ── */
function initSmoothScroll() {
  document.querySelectorAll('a[href^="#"]').forEach(function(a) {
    a.addEventListener('click', function(e) {
      var target = document.querySelector(this.getAttribute('href'));
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });
}

/* ── Scroll to Top ── */
function initScrollToTop() {
  var btn = document.querySelector('.scroll-top');
  if (!btn) return;
  window.addEventListener('scroll', function() {
    if (window.scrollY > 400) {
      btn.classList.add('visible');
    } else {
      btn.classList.remove('visible');
    }
  });
  btn.addEventListener('click', function() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

/* ── Phone Mask (из CLAUDE.md) ── */
function initPhoneMask(input) {
  if (!input) return;

  function applyMask(raw) {
    var d = raw.replace(/\D/g, '');
    if (!d) return '';
    if (d[0] === '8') d = '7' + d.slice(1);
    if (d[0] !== '7') d = '7' + d;
    d = d.slice(0, 11);
    var r = '+7';
    if (d.length > 1) {
      r += '(' + d.slice(1, 4);
      if (d.length >= 4) r += ')';
      if (d.length > 4) r += d.slice(4, 7);
      if (d.length > 7) r += ' ' + d.slice(7, 9);
      if (d.length > 9) r += ' ' + d.slice(9, 11);
    }
    return r;
  }

  function setVal(val) {
    input.value = val;
    input.setSelectionRange(val.length, val.length);
  }

  input.addEventListener('keydown', function(e) {
    if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      var digits = this.value.replace(/\D/g, '');
      if (digits.length <= 1) setVal('');
      else setVal(applyMask(digits.slice(0, -1)));
      return;
    }
    if (e.ctrlKey || e.metaKey) return;
    if (['Tab','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key)) return;
    if (e.key.length === 1 && !/\d/.test(e.key)) e.preventDefault();
  });

  input.addEventListener('input', function() {
    var digits = this.value.replace(/\D/g, '');
    if (!digits) { this.value = ''; return; }
    setVal(applyMask(digits));
  });

  input.addEventListener('focus', function() {
    if (!this.value) setVal('+7');
    else this.setSelectionRange(this.value.length, this.value.length);
  });

  input.addEventListener('blur', function() {
    if (this.value === '+7' || this.value === '+') this.value = '';
  });
}

function initPhoneMasks() {
  document.querySelectorAll('input[type="tel"]').forEach(initPhoneMask);
}

/* ── Filter Toggle (Mobile) ── */
function initFilterToggle() {
  var toggleBtn = document.querySelector('.filters-toggle');
  var filters = document.querySelector('.filters');
  var closeBtn = filters ? filters.querySelector('.filters__close') : null;

  if (!toggleBtn || !filters) return;

  toggleBtn.addEventListener('click', function() {
    filters.classList.add('open');
    document.body.style.overflow = 'hidden';
  });

  if (closeBtn) {
    closeBtn.addEventListener('click', function() {
      filters.classList.remove('open');
      document.body.style.overflow = '';
    });
  }
}

/* ── Tab Switcher ── */
function initTabs() {
  document.querySelectorAll('.material-tabs').forEach(function(tabContainer) {
    var tabs = tabContainer.querySelectorAll('.material-tab');
    var panels = tabContainer.querySelectorAll('.material-tabs__panel');

    tabs.forEach(function(tab) {
      tab.addEventListener('click', function() {
        var target = this.dataset.tab;
        tabs.forEach(function(t) { t.classList.remove('active'); });
        panels.forEach(function(p) { p.classList.remove('active'); });
        this.classList.add('active');
        var panel = tabContainer.querySelector('[data-panel="' + target + '"]');
        if (panel) panel.classList.add('active');
      });
    });
  });
}

/* ── Chip Switcher ── */
function initChips() {
  document.querySelectorAll('.chips').forEach(function(container) {
    var chips = container.querySelectorAll('.chip');
    chips.forEach(function(chip) {
      chip.addEventListener('click', function() {
        chips.forEach(function(c) { c.classList.remove('active'); });
        this.classList.add('active');
      });
    });
  });
}

/* ── Calculator ── */
function initCalculator() {
  var form = document.querySelector('.calculator');
  if (!form) return;

  var calcBtn = form.querySelector('.calculator__btn');
  var result = form.querySelector('.calculator__result');
  var resultValue = form.querySelector('.calculator__result-value');

  if (!calcBtn || !result || !resultValue) return;

  var materialCosts = {
    'kirpich': 28000,
    'gazobeton': 22000,
    'derevo': 25000,
    'karkas': 18000,
    'sip': 16000,
    'kamen': 32000
  };

  var regionCoeff = {
    'moscow': 1.3,
    'spb': 1.2,
    'ekb': 1.0,
    'nsk': 0.95,
    'krasnodar': 1.05,
    'other': 1.0
  };

  var floorCoeff = {
    '1': 1.0,
    '2': 0.95,
    '3': 0.92,
    'mansard': 0.9
  };

  calcBtn.addEventListener('click', function() {
    var area = parseInt(form.querySelector('[name="calc-area"]').value) || 150;
    var material = form.querySelector('[name="calc-material"]').value || 'gazobeton';
    var region = form.querySelector('[name="calc-region"]').value || 'other';
    var floors = form.querySelector('[name="calc-floors"]').value || '2';

    var cost = area * (materialCosts[material] || 22000) * (regionCoeff[region] || 1.0) * (floorCoeff[floors] || 1.0);
    var min = Math.round(cost * 0.85);
    var max = Math.round(cost * 1.15);

    resultValue.textContent = formatPrice(min) + ' — ' + formatPrice(max) + ' ₽';
    result.classList.add('show');
  });
}

function formatPrice(n) {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/* ── Counter Animation (IntersectionObserver) ── */
function initCounterAnimation() {
  var counters = document.querySelectorAll('[data-count]');
  if (!counters.length) return;

  var observer = new IntersectionObserver(function(entries) {
    entries.forEach(function(entry) {
      if (entry.isIntersecting) {
        animateCounter(entry.target);
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.3 });

  counters.forEach(function(el) { observer.observe(el); });
}

function animateCounter(el) {
  var target = parseInt(el.dataset.count);
  var duration = 1500;
  var start = 0;
  var startTime = null;
  var suffix = el.dataset.suffix || '';

  function step(timestamp) {
    if (!startTime) startTime = timestamp;
    var progress = Math.min((timestamp - startTime) / duration, 1);
    var eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = formatPrice(Math.floor(eased * target)) + suffix;
    if (progress < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

/* ── Auth UI (topbar: Войти/Регистрация или Имя/Выйти) ── */
function initAuthUI() {
  var topbarAuth = document.getElementById('topbar-auth');
  if (!topbarAuth) return;

  fetch('/api/me').then(function(r) { return r.json(); }).then(function(data) {
    if (data.user) {
      topbarAuth.innerHTML = '<a href="/cabinet" style="color:var(--green-light);">' + data.user.name + '</a><span class="topbar__sep">|</span><a href="#" onclick="fetch(\'/api/logout\',{method:\'POST\'}).then(function(){location.href=\'/\'});return false;">Выйти</a>';
    }
  }).catch(function() {});
}
