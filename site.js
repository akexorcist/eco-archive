// cookie consent + Google Analytics 4 (basic consent mode). Only active when the server provides
// ga-config.js setting window.ECO_GA_ID; without it there is no banner, no Cookie settings link and no Google request.
(function () {
  var id = window.ECO_GA_ID;
  if (typeof id !== 'string' || !/^G-[A-Z0-9]+$/.test(id)) return;
  var KEY = 'eco-consent', VERSION = 1;
  function readChoice() {
    try {
      var v = JSON.parse(localStorage.getItem(KEY));
      return v && v.v === VERSION && (v.analytics === 'granted' || v.analytics === 'denied') ? v.analytics : null;
    } catch (e) { return null; }
  }
  function saveChoice(c) {
    try { localStorage.setItem(KEY, JSON.stringify({ v: VERSION, analytics: c, date: new Date().toISOString() })); } catch (e) {}
  }
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  gtag('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', wait_for_update: 500 });
  var loaded = false;
  function startGA() {
    window['ga-disable-' + id] = false;
    if (loaded) { gtag('consent', 'update', { analytics_storage: 'granted' }); return; }
    loaded = true;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.appendChild(s);
    gtag('js', new Date());
    gtag('consent', 'update', { analytics_storage: 'granted' });
    gtag('config', id);
  }
  function clearGA() {
    // _ga and _ga_<id without G->, on this host and every parent domain (GA's "auto" cookie domain is the top one)
    var names = document.cookie.split(';').map(function (c) { return c.split('=')[0].trim(); })
      .filter(function (n) { return n === '_ga' || n.indexOf('_ga_') === 0; });
    ['_ga', '_ga_' + id.slice(2)].forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });
    var parts = location.hostname.split('.'), domains = [''];
    for (var i = 0; i < parts.length; i++) domains.push(';domain=' + parts.slice(i).join('.'), ';domain=.' + parts.slice(i).join('.'));
    names.forEach(function (n) {
      domains.forEach(function (d) { document.cookie = n + '=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/' + d; });
    });
  }
  function stopGA() {
    window['ga-disable-' + id] = true;
    if (loaded) gtag('consent', 'update', { analytics_storage: 'denied' });
    clearGA();
  }

  var bar, opener = null;
  function build() {
    bar = document.createElement('section');
    bar.className = 'consent';
    bar.setAttribute('aria-label', 'Cookie consent');
    bar.innerHTML = '<p id="consent-text">We use Google Analytics cookies to see which pages are used, only if you accept. '
      + '<a href="privacy.html">Privacy policy</a></p>'
      + '<div class="btns"><button type="button" class="btn" data-consent="granted" aria-describedby="consent-text">Accept</button>'
      + '<button type="button" class="btn" data-consent="denied" aria-describedby="consent-text">Reject</button></div>';
    bar.hidden = true;
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-consent]');
      if (!b) return;
      var c = b.getAttribute('data-consent');
      saveChoice(c);
      if (c === 'granted') startGA(); else stopGA();
      hide();
    });
    bar.addEventListener('keydown', function (e) { if (e.key === 'Escape' && opener && readChoice()) hide(); });
    document.body.appendChild(bar);
    if (window.ResizeObserver) new ResizeObserver(pad).observe(bar);
  }
  function pad() { document.body.style.setProperty('--consent-h', (bar.hidden ? 0 : bar.offsetHeight) + 'px'); }
  function show(from) {
    if (!bar) build();
    opener = from || null;
    bar.hidden = false;
    document.body.classList.add('has-consent');
    pad();
    if (opener) bar.querySelector('button').focus();
  }
  function hide() {
    bar.hidden = true;
    document.body.classList.remove('has-consent');
    pad();
    if (opener) { opener.focus(); opener = null; }
  }

  var choice = readChoice();
  if (choice === 'granted') startGA();
  else if (choice === 'denied') clearGA();
  function init() {
    document.querySelectorAll('[data-cookiebtn]').forEach(function (btn) {
      btn.hidden = false;
      btn.addEventListener('click', function () { show(btn); });
    });
    if (!choice) show();
  }
  if (document.body) init(); else document.addEventListener('DOMContentLoaded', init);
})();

(function () {
  var root = document.documentElement;

  // theme
  var themeBtn = document.getElementById('themebtn');
  var themeMenu = document.getElementById('thememenu');
  var icons = { system: 'i-auto', light: 'i-sun', dark: 'i-moon' };
  function applyTheme(mode) {
    if (mode === 'system') { root.removeAttribute('data-theme'); localStorage.removeItem('theme'); }
    else { root.setAttribute('data-theme', mode); localStorage.setItem('theme', mode); }
    themeMenu.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.mode === mode)); });
    themeBtn.querySelector('use').setAttribute('href', '#' + icons[mode]);
    themeBtn.setAttribute('aria-label', 'Theme: ' + mode);
  }
  function closeThemeMenu(focus) { themeMenu.hidden = true; themeBtn.setAttribute('aria-expanded', 'false'); if (focus) themeBtn.focus(); }
  applyTheme(localStorage.getItem('theme') || 'system');
  themeBtn.addEventListener('click', function () {
    var open = themeMenu.hidden;
    themeMenu.hidden = !open; themeBtn.setAttribute('aria-expanded', String(open));
    if (open) (themeMenu.querySelector('[aria-checked=true]') || themeMenu.querySelector('button')).focus();
  });
  themeMenu.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    applyTheme(b.dataset.mode); closeThemeMenu(true);
  });
  themeMenu.addEventListener('keydown', function (e) {
    var items = Array.prototype.slice.call(themeMenu.querySelectorAll('button'));
    var i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); items[(i + items.length - 1) % items.length].focus(); }
    if (e.key === 'Escape') closeThemeMenu(true);
    if (e.key === 'Tab') closeThemeMenu(false);
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('.thememenu')) closeThemeMenu(false); });

  // navigation drawer (modal on small screens)
  var drawer = document.getElementById('drawer');
  var menuBtn = document.getElementById('menubtn');
  var scrim = document.getElementById('scrim');
  function setDrawer(open) {
    drawer.classList.toggle('open', open); scrim.hidden = !open; menuBtn.setAttribute('aria-expanded', String(open));
    if (open) drawer.querySelector('.head button').focus(); else menuBtn.focus();
  }
  // wide screens: the ☰ button hides/shows the sidebar (remembered); small screens: it opens the modal drawer
  var wide = window.matchMedia('(min-width: 840px)');
  function setCollapsed(c) {
    document.documentElement.classList.toggle('nav-collapsed', c);
    var label = wide.matches ? (c ? 'Show menu' : 'Hide menu') : 'Open navigation';
    menuBtn.setAttribute('aria-label', label); menuBtn.title = label;
    menuBtn.setAttribute('aria-expanded', String(wide.matches ? !c : drawer.classList.contains('open')));
  }
  setCollapsed(document.documentElement.classList.contains('nav-collapsed'));
  wide.addEventListener('change', function () { setCollapsed(document.documentElement.classList.contains('nav-collapsed')); });
  menuBtn.addEventListener('click', function () {
    if (!wide.matches) { setDrawer(true); return; }
    var c = !document.documentElement.classList.contains('nav-collapsed');
    setCollapsed(c);
    try { localStorage.setItem('navCollapsed', c ? '1' : '0'); } catch (e) {}
  });
  drawer.querySelector('.head button').addEventListener('click', function () { setDrawer(false); });
  scrim.addEventListener('click', function () { setDrawer(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && drawer.classList.contains('open')) setDrawer(false); });
  var cur = drawer.querySelector('[aria-current=page]');
  if (cur) cur.scrollIntoView({ block: 'center' });

  // top bar tint on scroll
  var bar = document.querySelector('.topbar');
  function onScroll() { bar.classList.toggle('scrolled', window.scrollY > 4); }
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // search (combobox)
  var input = document.getElementById('q');
  var list = document.getElementById('results');
  var index = window.SEARCH_INDEX || [];
  var active = -1;
  // short placeholder when the full one would be cut off
  if (input && window.ResizeObserver) {
    var fullPh = input.placeholder, ctx = document.createElement('canvas').getContext('2d');
    var fitPh = function () {
      var cs = getComputedStyle(input);
      ctx.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
      var room = input.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      var ph = ctx.measureText(fullPh).width <= room ? fullPh : 'Search…';
      if (input.placeholder !== ph) input.placeholder = ph;
    };
    new ResizeObserver(fitPh).observe(input);
    if (document.fonts) document.fonts.ready.then(fitPh);
  }
  function norm(s) { return s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, ''); }
  function render() {
    var q = norm(input.value.trim());
    list.innerHTML = ''; active = -1;
    if (!q) { list.hidden = true; input.setAttribute('aria-expanded', 'false'); return; }
    var hits = index.map(function (p) {
      var t = norm(p.t), a = norm(p.a || '');
      // a page's whole other name or keyword comes before a title that only contains the words
      var score = t.indexOf(q) === 0 ? 3 : (', ' + a + ', ').indexOf(', ' + q + ', ') >= 0 ? 2.5 : t.indexOf(q) >= 0 ? 2 : a.indexOf(q) >= 0 ? 1 : 0;
      return { p: p, s: score };
    }).filter(function (x) { return x.s; }).sort(function (x, y) { return y.s - x.s || x.p.t.localeCompare(y.p.t); }).slice(0, 8);
    if (!hits.length) list.innerHTML = '<li class="none" role="option" aria-disabled="true">No pages found</li>';
    hits.forEach(function (h, i) {
      var li = document.createElement('li');
      li.id = 'r' + i; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false');
      var a = document.createElement('a'); a.href = h.p.u; a.tabIndex = -1;
      a.textContent = h.p.t;
      var s = document.createElement('span'); s.textContent = h.p.c; a.appendChild(s);
      li.appendChild(a); list.appendChild(li);
    });
    list.hidden = false; input.setAttribute('aria-expanded', 'true');
  }
  function move(d) {
    var opts = list.querySelectorAll('[aria-selected]'); if (!opts.length) return;
    if (active >= 0) opts[active].setAttribute('aria-selected', 'false');
    active = (active + d + opts.length) % opts.length;
    opts[active].setAttribute('aria-selected', 'true'); input.setAttribute('aria-activedescendant', opts[active].id);
    opts[active].scrollIntoView({ block: 'nearest' });
  }
  input.addEventListener('input', render);
  input.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter') {
      var opts = list.querySelectorAll('[aria-selected] a');
      var pick = opts[active >= 0 ? active : 0]; if (pick) { e.preventDefault(); location.href = pick.href; }
    } else if (e.key === 'Escape') { input.value = ''; render(); }
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('.search')) { list.hidden = true; input.setAttribute('aria-expanded', 'false'); } });
  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) { e.preventDefault(); input.focus(); }
  });

  // carousels
  document.querySelectorAll('.carousel').forEach(function (car) {
    var track = car.querySelector('.outfits');
    var prev = car.querySelector('.prev'), next = car.querySelector('.next');
    var step = function () { var c = track.querySelector('.outfit'); return c ? c.getBoundingClientRect().width + 24 : 300; };
    var update = function () {
      var max = track.scrollWidth - track.clientWidth;
      car.querySelector('.carnav').hidden = max <= 1;
      prev.disabled = track.scrollLeft <= 1; next.disabled = track.scrollLeft >= max - 1;
      track.classList.toggle('fade-l', track.scrollLeft > 1);
      track.classList.toggle('fade-r', track.scrollLeft < max - 1);
    };
    prev.addEventListener('click', function () { track.scrollBy({ left: -step(), behavior: 'smooth' }); });
    next.addEventListener('click', function () { track.scrollBy({ left: step(), behavior: 'smooth' }); });
    track.addEventListener('scroll', update, { passive: true }); window.addEventListener('resize', update); update();
  });

  // plain sideways scrollers: fade the edge that has more content
  document.querySelectorAll('.hscroll').forEach(function (track) {
    var update = function () {
      var max = track.scrollWidth - track.clientWidth;
      track.classList.toggle('fade-l', track.scrollLeft > 1);
      track.classList.toggle('fade-r', track.scrollLeft < max - 1);
    };
    track.addEventListener('scroll', update, { passive: true }); window.addEventListener('resize', update); update();
  });

  // expand / collapse all skills
  document.querySelectorAll('[data-skills]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var head = btn.closest('.secthead');
      var wrap = head && head.nextElementSibling;
      while (wrap && !wrap.classList.contains('skwrap')) wrap = wrap.nextElementSibling;
      if (!wrap) return;
      wrap.querySelectorAll('details.skill').forEach(function (d) { d.open = btn.dataset.skills === 'open'; });
    });
  });

  // expand / collapse all SAGA cards (Story Overview)
  document.querySelectorAll('[data-sagas]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('details.sagacard').forEach(function (d) { d.open = btn.dataset.sagas === 'open'; });
    });
  });

  // tabs
  var tablist = document.querySelector('[role=tablist]:not(.vtabs)');
  if (tablist) {
    var tabs = Array.prototype.slice.call(tablist.querySelectorAll('[role=tab]'));
    var select = function (tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      });
      if (focus) tab.focus();
      history.replaceState(null, '', '#' + tab.dataset.hash);
    };
    tablist.addEventListener('click', function (e) { var t = e.target.closest('[role=tab]'); if (t) select(t); });
    tablist.addEventListener('keydown', function (e) {
      var i = tabs.indexOf(document.activeElement);
      if (e.key === 'ArrowRight') { e.preventDefault(); select(tabs[(i + 1) % tabs.length], true); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); select(tabs[(i + tabs.length - 1) % tabs.length], true); }
      if (e.key === 'Home') { e.preventDefault(); select(tabs[0], true); }
      if (e.key === 'End') { e.preventDefault(); select(tabs[tabs.length - 1], true); }
    });
    var start = tabs.filter(function (t) { return '#' + t.dataset.hash === location.hash; })[0];
    if (start) select(start);
  }

  // table of contents scroll spy
  var links = document.querySelectorAll('.toc a');
  var heads = document.querySelectorAll('.content h2[id]');
  function spy() {
    var pick = heads.length ? heads[0].id : null;
    heads.forEach(function (h) { if (h.getBoundingClientRect().top < 160) pick = h.id; });
    links.forEach(function (a) {
      var on = a.getAttribute('href') === '#' + pick;
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
    });
  }
  if (links.length) { window.addEventListener('scroll', spy, { passive: true }); spy(); }

  // NPC picture tooltip: hover or focus a name with data-pic
  var tip = document.createElement('div');
  tip.className = 'pictip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true;
  var tipImg = document.createElement('img'); tipImg.alt = '';
  var tipBox = document.createElement('div'); tipBox.className = 'pictip-box';
  var tipCell = document.createElement('span'); tipCell.className = 'pictip-cell';
  var tipPin = document.createElement('span'); tipPin.className = 'pictip-pin';
  var tipCap = document.createElement('div'); tipCap.className = 'pictip-cap';
  tipBox.appendChild(tipImg); tipBox.appendChild(tipCell); tipBox.appendChild(tipPin);
  // mapspot mode: world map + cell on the left, minimap + pin on the right
  var tipWorld = document.createElement('div'); tipWorld.className = 'pictip-box pictip-world';
  var tipWorldImg = document.createElement('img'); tipWorldImg.alt = '';
  var tipWorldCell = document.createElement('span'); tipWorldCell.className = 'pictip-cell';
  tipWorld.appendChild(tipWorldImg); tipWorld.appendChild(tipWorldCell);
  var tipMaps = document.createElement('div'); tipMaps.className = 'pictip-maps';
  tipMaps.appendChild(tipWorld); tipMaps.appendChild(tipBox);
  tip.appendChild(tipMaps); tip.appendChild(tipCap); document.body.appendChild(tip);
  function sizeRoomImg() {
    // room tooltip: scale the (non-square) town minimap so its long side is 280px
    var room = tip.classList.contains('room') && tipImg.naturalWidth;
    var f = room ? 280 / Math.max(tipImg.naturalWidth, tipImg.naturalHeight) : 0;
    tipImg.style.width = room ? Math.round(tipImg.naturalWidth * f) + 'px' : '';
    tipImg.style.height = room ? Math.round(tipImg.naturalHeight * f) + 'px' : '';
  }
  var tipFor = null;
  function placeTip() {
    if (!tipFor) return;
    var r = tipFor.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    var x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
    var y = r.top - h - 8 >= 8 ? r.top - h - 8 : r.bottom + 8;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  function showTip(el) {
    tipFor = el;
    tipImg.onload = function () { sizeRoomImg(); placeTip(); };
    tip.classList.toggle('map', el.getAttribute('data-tip') === 'map');
    var mode = el.getAttribute('data-tip'), world = mode === 'mapspot' && el.getAttribute('data-world');
    tip.classList.toggle('room', mode === 'room' || mode === 'mapspot');
    tipWorld.hidden = !world;
    if (world) {
      tipWorldImg.onload = placeTip; tipWorldImg.src = world;
      var wc = (el.getAttribute('data-cell') || '').split(',');
      tipWorldCell.style.left = wc[0] + '%'; tipWorldCell.style.top = wc[1] + '%';
    }
    // [data-sk]: text tip whose caption is in the page's script.sk-tips map (Partners skills); blank picture, hidden by site.css
    var sk = el.getAttribute('data-sk');
    tipImg.src = sk ? 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7' : el.getAttribute('data-pic');
    tipImg.alt = el.textContent;
    sizeRoomImg();
    var pin = el.getAttribute('data-pin'), cap = sk ? skTip(sk) : el.getAttribute('data-cap');
    tipPin.hidden = !pin;
    if (pin) { pin = pin.split(','); tipPin.style.left = pin[0]; tipPin.style.top = pin[1]; }
    tipCap.hidden = !cap; tipCap.textContent = cap || '';
    var cell = pin ? null : el.getAttribute('data-cell');
    tipCell.hidden = !cell;
    if (cell) { cell = cell.split(','); tipCell.style.left = cell[0] + '%'; tipCell.style.top = cell[1] + '%'; }
    tip.hidden = false; placeTip();
  }
  function hideTip() { tipFor = null; tip.hidden = true; }
  var skTips = null;
  function skTip(id) {
    if (!skTips) { var s = document.querySelector('script.sk-tips'); try { skTips = s ? JSON.parse(s.textContent) : {}; } catch (e) { skTips = {}; } }
    return skTips[id] || '';
  }
  document.addEventListener('mouseover', function (e) {
    var el = e.target.closest && e.target.closest('[data-pic], [data-sk]');
    if (el && el !== tipFor) showTip(el); else if (!el && tipFor) hideTip();
  });
  document.addEventListener('focusin', function (e) {
    var el = e.target.closest && e.target.closest('[data-pic], [data-sk]');
    if (el) showTip(el); else if (tipFor) hideTip();
  });
  document.addEventListener('focusout', function (e) { if (e.target === tipFor) hideTip(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && tipFor) hideTip(); });
  window.addEventListener('scroll', function () { if (tipFor) hideTip(); }, { passive: true });
})();

// ===== List filter component (.lf), the standard filter-and-list (2026-11-19). Used by Weapons & Armor, Monsters and Partners. =====
// List filter (.lf): search + filters + sortable list of <details class="lf-row">.
// Filter controls carry data-f="<key>". Matching, by data attributes on each row:
//   data-f="q"                    text in the row's data-n
//   <select data-f="k">           row data-<attr> (attr = option data-attr, else select data-attr, else k)
//                                 is a list split on "|" or space; matches the value, or the select's data-any value
//   <input type=number data-op>   max: row data-<k> <= value, min: row data-<k> >= value
// URL presets: ?<param>=<value> sets the control (param = data-param, else the key).
// Count word: root data-noun="item|items" (singular|plural). .lf-summary [data-lfx=open|close] open/close the shown rows only.
// Sorting: .lf-head buttons data-sort="<attr>" [data-num] [data-then="<attr>"]; root data-sort = default.
//   An optional <select data-sortsel> with the same values stays in sync with the header buttons. No group headings.
// Design preview pages (body.pv) carry their own inline copy, so this one stays off there.
// Big lists (publish_site.split_rows, 1,000+ rows): the root has data-rows (row index files, or "inline") and data-total;
//   the HTML holds only the first rows. The model is built from the index, filtering and sorting run on it, and only a
//   window of the shown rows is in the page: 100 more are added near the bottom (and the top, after a #link jump).
//   "Open all" opens the rows in the page. A #row link builds the rows around its target.
(function () {
  if (document.body.classList.contains('pv')) return;
  var PAGE = 100;
  var coll = window.Intl && Intl.Collator ? new Intl.Collator() : null;
  function strCmp(x, y) { return coll ? coll.compare(x, y) : x.localeCompare(y); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function unesc(s) { return s.indexOf('&') < 0 ? s : s.replace(/&quot;/g, '"').replace(/&#39;/g, '\'').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'); }
  document.querySelectorAll('.lf').forEach(function (root) {
    if (root.dataset.lfReady) return;
    root.dataset.lfReady = '1';
    var list = root.querySelector('.lf-list');
    var big = root.hasAttribute('data-rows');
    var domRows = [].slice.call(list.querySelectorAll('.lf-row'));
    var rows = big ? [] : domRows;
    var controls = [].slice.call(root.querySelectorAll('[data-f]'));
    var more = root.querySelector('.lf-more'), toggle = root.querySelector('.lf-moretoggle');
    var sortBtns = [].slice.call(root.querySelectorAll('.lf-head [data-sort]'));
    var defSort = root.dataset.sort || 'name', sort = defSort, sorted = null;
    var count = root.querySelector('.lf-count'), empty = root.querySelector('.lf-empty');
    var sortSel = root.querySelector('[data-sortsel]');
    var xBtns = [].slice.call(root.querySelectorAll('.lf-summary [data-lfx]'));
    var noun = (root.dataset.noun || 'item|items').split('|');
    // big lists: cols = attribute names of the index, each row {v: values + row html, el: its <details> once built}
    var ready = !big, cols = [], col = {}, shown = rows, start = 0, end = 0, rendered = domRows, byId = null, hashWait = false;
    rows.forEach(function (d, i) { d._i = i; });

    function attr(d, k) {
      if (!big) return d.getAttribute('data-' + k);
      var i = col['data-' + k];
      return i === undefined ? null : d.v[i];
    }
    function parts(v) { return (v || '').split(/[| ]/).filter(Boolean); }
    var partCache = {};
    function partsOf(d, a) {
      var c = partCache[a] || (partCache[a] = []);
      return c[d._i] || (c[d._i] = parts(attr(d, a)));
    }
    function matcher(el) {
      var v = el.value.trim();
      if (!v) return null;
      if (el.dataset.f === 'q') {
        var q = v.toLowerCase().replace(/^■\s*/, '');
        return function (d) { return (attr(d, 'n') || '').indexOf(q) >= 0; };
      }
      if (el.dataset.op) {
        var lim = +v, k = el.dataset.f, max = el.dataset.op === 'max';
        return function (d) { var n = +attr(d, k); return max ? n <= lim : n >= lim; };
      }
      var opt = el.options[el.selectedIndex], a = opt.dataset.attr || el.dataset.attr || el.dataset.f, any = el.dataset.any;
      return function (d) { var vals = partsOf(d, a); return vals.indexOf(v) >= 0 || (!!any && vals.indexOf(any) >= 0); };
    }
    function isOn(el) { return el.dataset.f !== 'q' && el.value.trim() !== ''; }
    function sortKeys() {
      var btn = sortBtns.filter(function (x) { return x.dataset.sort === sort; })[0] || {};
      var keys = [[sort, !!(btn.hasAttribute && btn.hasAttribute('data-num'))]];
      if (btn.dataset && btn.dataset.then) keys.push([btn.dataset.then, true]);
      keys.push(['name', false]);
      return keys;
    }
    function direct(keys) {
      return function (a, b) {
        for (var i = 0; i < keys.length; i++) {
          var x = attr(a, keys[i][0]) || '', y = attr(b, keys[i][0]) || '';
          var c = keys[i][1] ? (+x) - (+y) : strCmp(x, y);
          if (c) return c;
        }
        return 0;
      };
    }
    // sort keys per row, made once per key: the number, or the rank of the text in collation order
    var ranks = {};
    function rankOf(k, num) {
      var id = k + (num ? '#' : ''), r = ranks[id];
      if (r) return r;
      r = ranks[id] = [];
      if (num) { rows.forEach(function (d) { r[d._i] = +(attr(d, k) || ''); }); return r; }
      var vals = rows.map(function (d) { return attr(d, k) || ''; });
      var uniq = Object.keys(vals.reduce(function (o, v) { o['\u0001' + v] = 1; return o; }, {})).map(function (s) { return s.slice(1); }).sort(strCmp);
      var rank = {}, n = 0;
      uniq.forEach(function (v, i) { if (i && strCmp(uniq[i - 1], v)) n++; rank['\u0001' + v] = n; });
      rows.forEach(function (d, i) { r[d._i] = rank['\u0001' + vals[i]]; });
      return r;
    }
    function sortRows() {
      var keys = sortKeys(), cmp = direct(keys), i;
      for (i = 1; i < rows.length; i++) if (cmp(rows[i - 1], rows[i]) > 0) break;
      if (i >= rows.length) return rows;
      var rk = keys.map(function (k) { return rankOf(k[0], k[1]); });
      return rows.slice().sort(function (a, b) {
        for (var j = 0; j < rk.length; j++) { var c = rk[j][a._i] - rk[j][b._i]; if (c) return c; }
        return 0;
      });
    }

    // big lists: build <details> for rows that have none yet, from the index (same markup as the HTML rows)
    function build(want) {
      var need = want.filter(function (r) { return !r.el; });
      if (!need.length) return;
      var h = need.map(function (r) {
        var s = '<details';
        for (var i = 0; i < cols.length; i++) if (r.v[i] !== null && r.v[i] !== undefined) s += ' ' + cols[i] + '="' + esc(r.v[i]) + '"';
        return s + '><summary>' + r.v[cols.length] + '</details>';
      }).join('');
      var t = document.createElement('template');
      t.innerHTML = h;
      var els = t.content.children;
      need.forEach(function (r, i) { r.el = els[i]; });
    }
    function els(want) { build(want); return want.map(function (r) { return r.el; }); }
    function frag(list) { var f = document.createDocumentFragment(); list.forEach(function (e) { f.appendChild(e); }); return f; }
    // put shown[start, end) in the list, moving only the rows that are not in place
    function paint() {
      var want = els(shown.slice(start, end));
      var keep = new Set(want);
      rendered.forEach(function (e) { if (!keep.has(e) && e.parentNode) e.remove(); });
      var cur = list.querySelector('.lf-row');
      want.forEach(function (e) { if (cur === e) cur = e.nextElementSibling; else list.insertBefore(e, cur); });
      rendered = want;
      watch();
    }
    function addEnd() {
      if (end >= shown.length) return;
      var add = els(shown.slice(end, Math.min(shown.length, end + PAGE)));
      list.appendChild(frag(add));
      end += add.length;
      rendered = rendered.concat(add);
      watch();
    }
    function addStart() {
      if (start <= 0) return;
      var add = els(shown.slice(Math.max(0, start - PAGE), start)), anchor = rendered[0];
      var top = anchor ? anchor.getBoundingClientRect().top : 0;
      list.insertBefore(frag(add), anchor || null);
      // keep the rows on screen where they were (browsers without scroll anchoring)
      if (anchor) { var d = anchor.getBoundingClientRect().top - top; if (d) window.scrollBy(0, d); }
      start -= add.length;
      rendered = add.concat(rendered);
      watch();
    }
    var io = null, topMark, endMark;
    function watch() {
      if (!io) return;
      // observing again reports the marks' current place, so a short page keeps filling until they are off screen
      [topMark, endMark].forEach(function (m) { io.unobserve(m); io.observe(m); });
    }
    if (big) {
      topMark = document.createElement('div'); endMark = document.createElement('div');
      [topMark, endMark].forEach(function (m) { m.className = 'lf-mark'; m.setAttribute('aria-hidden', 'true'); });
      list.parentNode.insertBefore(topMark, list);
      list.parentNode.insertBefore(endMark, list.nextSibling);
      if ('IntersectionObserver' in window) {
        io = new IntersectionObserver(function (es) {
          es.forEach(function (e) {
            if (!e.isIntersecting || !ready) return;
            if (e.target === endMark) addEnd(); else addStart();
          });
        }, { rootMargin: '1500px 0px' });
      }
    }

    function update() {
      var n = big && !ready ? +root.dataset.total || 0 : rows.length, nShown = n;
      if (ready) {
        if (sorted !== sort) {
          sorted = sort;
          var next = sortRows();
          // all rows stay in sort order (hidden ones too), so filtering only flips hidden; rows move only when the sort changes
          if (!big && next !== rows && next.some(function (d, i) { return d !== rows[i]; })) list.appendChild(frag(next));
          rows = next;
        }
        var tests = controls.map(matcher).filter(Boolean);
        var hit = function (d) { for (var i = 0; i < tests.length; i++) if (!tests[i](d)) return false; return true; };
        if (big) {
          shown = tests.length ? rows.filter(hit) : rows;
          start = 0; end = Math.min(shown.length, PAGE);
          paint();
        } else {
          shown = [];
          rows.forEach(function (d) { var h = hit(d); if (d.hidden === h) d.hidden = !h; if (h) shown.push(d); });
        }
        nShown = shown.length;
      }
      var on = controls.filter(isOn).length;
      var moreOn = more ? [].filter.call(more.querySelectorAll('[data-f]'), isOn).length : 0;
      var q = controls.filter(function (el) { return el.dataset.f === 'q' && el.value.trim(); }).length;
      var total = n.toLocaleString('en-US') + ' ' + (n === 1 ? noun[0] : noun[1]);
      var text = (nShown === n ? total : nShown.toLocaleString('en-US') + ' of ' + total) +
        (on ? ' · ' + on + (on > 1 ? ' filters on' : ' filter on') : '');
      if (count.textContent !== text) count.textContent = text;
      if (toggle) toggle.querySelector('.lf-morecount').textContent = moreOn ? '(' + moreOn + ' on)' : '';
      root.querySelectorAll('.lf-summary [data-reset]').forEach(function (b) { b.hidden = !(on || q); });
      controls.forEach(function (el) { var f = el.closest('.lf-field'); if (f) f.classList.toggle('on', isOn(el)); });
      if (empty) empty.hidden = nShown > 0;
      list.classList.toggle('none', !nShown);
      xBtns.forEach(function (b) { b.disabled = !nShown; });
      sortBtns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.sort === sort)); });
      if (sortSel) sortSel.value = sort;
    }
    function setMore(open) {
      more.hidden = !open; toggle.setAttribute('aria-expanded', String(open));
      toggle.querySelector('.lf-morelabel').textContent = open ? (toggle.dataset.less || 'Fewer filters') : (toggle.dataset.more || 'More filters');
    }

    root.addEventListener('input', function (e) { if (e.target.dataset.f) update(); });
    root.addEventListener('change', function (e) {
      if (e.target.dataset.f) update();
      else if (e.target === sortSel) { sort = sortSel.value; update(); }
    });
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || !root.contains(b)) return;
      if (b === toggle) setMore(more.hidden);
      else if (b.dataset.sort) { sort = b.dataset.sort; update(); }
      else if (b.dataset.lfx) {
        var o = b.dataset.lfx === 'open';
        (big ? rendered : rows).forEach(function (d) { if (!d.hidden && d.open !== o) d.open = o; });
      }
      else if (b.hasAttribute('data-reset')) {
        controls.forEach(function (el) { el.value = ''; });
        sort = defSort;
        update();
        root.querySelector('[data-f="q"]').focus();
      }
    });

    var qs = new URLSearchParams(location.search);
    controls.forEach(function (el) {
      var v = qs.get(el.dataset.param || el.dataset.f);
      if (v !== null && el.dataset.f !== 'q') el.value = v;
    });
    if (more && [].some.call(more.querySelectorAll('[data-f]'), isOn)) setMore(true);
    update();

    // big lists: a row id, or an anchor id inside a row's summary (a merged duplicate's old id, .lpalias)
    function rowFor(id) {
      if (!byId) {
        byId = {};
        var ic = col.id, re = /\sid="([^"]+)"/g, m;
        rows.forEach(function (r) {
          if (ic !== undefined && r.v[ic]) byId[r.v[ic]] = r;
          var h = r.v[cols.length];
          if (h.indexOf(' id="') >= 0) { re.lastIndex = 0; while ((m = re.exec(h))) if (!byId[unesc(m[1])]) byId[unesc(m[1])] = r; }
        });
      }
      return byId[id];
    }
    function openRow(target) { target.open = true; target.scrollIntoView(); }
    function openHash() {
      var id = decodeURIComponent(location.hash.slice(1)), target = id && document.getElementById(id);
      // an anchor inside a row (a merged duplicate's old id, .lpalias) opens that row
      if (target && !target.classList.contains('lf-row')) target = target.closest('.lf-row');
      if (big && id) {
        if (!ready) { if (target && root.contains(target)) openRow(target); else hashWait = true; return; }
        var r = rowFor(id);
        if (!r) return;
        var p = shown.indexOf(r);
        if (p < 0) { controls.forEach(function (el) { el.value = ''; }); update(); p = shown.indexOf(r); }
        if (p < start || p >= end) {
          start = Math.max(0, Math.min(p - PAGE / 2, shown.length - PAGE));
          end = Math.min(shown.length, start + PAGE);
          paint();
        }
        openRow(r.el);
        return;
      }
      if (target && root.contains(target)) {
        if (target.hidden) { controls.forEach(function (el) { el.value = ''; }); update(); }
        openRow(target);
      }
    }
    window.addEventListener('hashchange', openHash);
    openHash();

    if (!big) return;
    function loadIndex() {
      if (root.dataset.rows === 'inline') {
        var ss = [].slice.call(root.querySelectorAll('script.lf-rows'));
        return new Promise(function (ok, fail) {
          var out = [];
          (function step() {
            if (!ss.length) return ok(out);
            var s = ss.shift();
            try { out.push(JSON.parse(s.textContent)); } catch (e) { return fail(e); }
            s.remove();
            setTimeout(step, 0);
          })();
        });
      }
      return Promise.all(root.dataset.rows.split(/\s+/).map(function (u) {
        return fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
      }));
    }
    loadIndex().then(function (chunks) {
      cols = chunks[0].c;
      cols.forEach(function (c, i) { col[c] = i; });
      var all = [];
      chunks.forEach(function (ch) { ch.r.forEach(function (v) { all.push({ v: v, el: null, _i: all.length }); }); });
      // the rows already in the HTML are the first rows of the index
      var ic = col.id;
      domRows.forEach(function (e, i) { if (all[i] && (all[i].v[ic] || '') === e.id) all[i].el = e; });
      rows = shown = all;
      ready = true;
      update();
      if (hashWait) { hashWait = false; openHash(); }
    }).catch(function () {
      // the index didn't load: keep working on the rows in the HTML
      big = false; rows = shown = domRows; rows.forEach(function (d, i) { d._i = i; }); ready = true;
      update();
      count.textContent += ' · reload to see the full list';
    });
  });
  // .lf-cut: "Show all" / "Show fewer" for a long list in the opened detail
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.lf-showall');
    if (!b) return;
    var box = b.closest('.lf-cut'), open = !box.classList.contains('open');
    box.classList.toggle('open', open); b.setAttribute('aria-expanded', String(open));
    b.textContent = open ? 'Show fewer' : 'Show all';
  });
})();
// pin name labels stay inside their minimap box: on phones every label is sized and shifted (wrapping onto more lines);
// on desktop only a label whose site.css placement would run past the box gets the same fit, the others keep their place (2026-11-22)
(function () {
  var mq = window.matchMedia('(max-width: 599px)'), ctx = document.createElement('canvas').getContext('2d'), GAP = 2;
  var PROPS = ['position', 'left', 'right', 'top', 'bottom', 'transform', 'width', 'max-width', 'min-width', 'white-space', 'padding', 'font', 'border', 'box-sizing', 'text-align', 'line-height', 'overflow-wrap', 'letter-spacing'];
  function spills(pin, cs, b) {
    var s = document.createElement('span');
    s.textContent = pin.getAttribute('data-name');
    PROPS.forEach(function (k) { s.style.setProperty(k, cs.getPropertyValue(k)); });
    s.style.visibility = 'hidden';
    pin.appendChild(s);
    var r = s.getBoundingClientRect();
    pin.removeChild(s);
    return r.left < b.left - 0.5 || r.right > b.right + 0.5;
  }
  function fit() {
    [].forEach.call(document.querySelectorAll('.pin.hl[data-name]'), function (pin) {
      if (!mq.matches) pin.classList.remove('fit');
      var box = pin.closest('.mmbox') || pin.parentElement, b = box.getBoundingClientRect(), p = pin.getBoundingClientRect();
      // a tiny minimap (Light Tower floors, 20-64px wide) can't hold a name: the Maps page's 256px frame around it is the box
      if (b.width < 120 && pin.closest('.lf-mmframe')) { box = pin.closest('.lf-mmframe'); b = box.getBoundingClientRect(); }
      // elsewhere (an NPC block's narrow map, e.g. the 20x70 Secret Passage) the label may stick out past the map, 180px around its centre
      else if (b.width < 120) { var c = b.left + b.width / 2; b = { left: c - 90, right: c + 90, width: 180 }; }
      var vw = document.documentElement.clientWidth;
      if (b.left < 0 || b.right > vw) { var bl = Math.max(b.left, 0), br = Math.min(b.right, vw); b = { left: bl, right: br, width: Math.max(br - bl, 0) }; }
      if (!b.width || !p.width) return;
      var cs = getComputedStyle(pin, '::after');
      if (cs.display === 'none' || cs.content === 'none') return;
      if (!mq.matches && !spills(pin, cs, b)) return;
      ctx.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
      var pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
      var room = b.width - 2 * GAP, w = Math.min(Math.ceil(ctx.measureText(pin.getAttribute('data-name')).width) + pad + 2, 170, room);
      var left = p.left + p.width / 2 - w / 2;
      left = Math.max(b.left + GAP, Math.min(left, b.right - GAP - w));
      pin.style.setProperty('--lbl-w', w + 'px');
      pin.style.setProperty('--lbl-x', (left - p.left) + 'px');
      pin.classList.add('fit');
    });
  }
  var t;
  function later() { clearTimeout(t); t = setTimeout(fit, 50); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fit); else fit();
  window.addEventListener('load', fit);
  window.addEventListener('resize', later);
  document.addEventListener('toggle', later, true);
  if (mq.addEventListener) mq.addEventListener('change', fit);
  // a pin labelled on hover / focus (Maps page) gets fitted as its label appears; the page's own listener sets .hl first
  function onPin(e) { if (e.target.closest && e.target.closest('.pin[data-name]')) fit(); }
  document.addEventListener('mouseover', onPin);
  document.addEventListener('focusin', onPin);
})();
// Maps page portal pins with a known destination (a.pin.go href="#map:<id>", 2026-11-24): the label names the destination,
// activating the pin follows its hash, and the .lf openHash above opens that row (clearing the filters when they hide it) and
// scrolls it into view; Back walks the hashes back. Keyboard focus shows the label like hover does.
(function () {
  document.addEventListener('focusin', function (e) { var a = e.target.closest && e.target.closest('a.pin.go'); if (a) a.classList.add('hl'); }, true);
  document.addEventListener('focusout', function (e) { var a = e.target.closest && e.target.closest('a.pin.go'); if (a && !a.matches(':hover')) a.classList.remove('hl'); }, true);
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a.pin.go');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    // a tap leaves no mouseout, so the label would stay up on the map left behind
    a.classList.remove('hl');
    pending = a.getAttribute('data-target');
    // the hash is already this map's (Back, then the same portal): no hashchange fires, so send one
    if (location.hash === '#' + pending) { e.preventDefault(); window.dispatchEvent(new HashChangeEvent('hashchange')); }
  });
  // after openHash (registered earlier, so it runs first): keyboard focus moves on to the destination row
  var pending = null;
  window.addEventListener('hashchange', function () {
    var row = pending && document.getElementById(pending), s = row && row.querySelector('summary');
    pending = null;
    if (s) s.focus({ preventScroll: true });
  });
})();
// Light Tower floor map: hover/tap a floor or portal dot to fade everything not connected; click (or a second tap) jumps to the floor's monsters heading (2026-11-25)
(function () {
  var wrap = document.querySelector('.ltmap');
  if (!wrap) return;
  var svg = wrap.querySelector('svg'), sc = wrap.querySelector('.ltm-scroll'), sw = wrap.querySelector('.ltm-sw'), hint = wrap.querySelector('.ltm-hint');
  var det = wrap.closest('details');
  function upd() {
    if (det && !det.open) return;
    var fits = sc.scrollWidth <= sc.clientWidth + 1;
    sw.classList.toggle('end', fits || sc.scrollLeft + sc.clientWidth >= sc.scrollWidth - 2);
    if (hint) hint.classList.toggle('fits', fits);
  }
  sc.addEventListener('scroll', upd, { passive: true });
  window.addEventListener('resize', upd);
  // the tower climbs to the right, so the diagram opens scrolled to its right end (user, 2026-11-25)
  var started = false;
  function toEnd() { if (started || (det && !det.open)) return; started = true; sc.scrollLeft = sc.scrollWidth; upd(); }
  if (det) det.addEventListener('toggle', function () { toEnd(); upd(); }); else toEnd();
  upd();
  function q(sel) { return Array.prototype.slice.call(svg.querySelectorAll(sel)); }
  var pinned = null, tapped = null, touch = false;
  function clear() {
    q('.keep').forEach(function (e) { e.classList.remove('keep'); });
    svg.classList.remove('fx');
  }
  function focusFloor(id) {
    clear(); tapped = null;
    var nb = {}; nb[id] = 1;
    q('.ltm-ed[data-a="' + id + '"], .ltm-ed[data-b="' + id + '"], .ltm-exit[data-a="' + id + '"]').forEach(function (e) {
      e.classList.add('keep'); nb[e.dataset.a] = 1; nb[e.dataset.b] = 1;
    });
    q('.ltm-node, .ltm-lb').forEach(function (n) { if (nb[n.dataset.node || n.dataset.lab]) n.classList.add('keep'); });
    q('.ltm-pp').forEach(function (p) { if (p.dataset.from === id || (nb[p.dataset.from] && p.dataset.to === id)) p.classList.add('keep'); });
    svg.classList.add('fx');
  }
  function focusPin(p) {
    clear();
    p.classList.add('keep');
    var keepNodes = {}; keepNodes[p.dataset.from] = 1; keepNodes[p.dataset.to] = 1;
    q('.ltm-ed[data-p1="' + p.id + '"], .ltm-ed[data-p2="' + p.id + '"]').forEach(function (l) {
      l.classList.add('keep');
      [l.dataset.p1, l.dataset.p2].forEach(function (pid) { var o = pid && document.getElementById(pid); if (o) o.classList.add('keep'); });
    });
    if (!p.dataset.go) q('.ltm-exit').forEach(function (e) { e.classList.add('keep'); });
    q('.ltm-node, .ltm-lb').forEach(function (n) { if (keepNodes[n.dataset.node || n.dataset.lab]) n.classList.add('keep'); });
    svg.classList.add('fx');
  }
  function restore() { if (pinned) focusFloor(pinned); else clear(); }
  function go(hash) {
    if (!hash) return;
    pinned = null; clear();
    location.hash = '#' + hash;
  }
  svg.addEventListener('pointerdown', function (ev) { touch = ev.pointerType !== 'mouse'; });
  q('.ltm-node').forEach(function (n) {
    var id = n.dataset.node, lab = svg.querySelector('.ltm-lb[data-lab="' + id + '"]');
    n.addEventListener('mouseenter', function () { if (!pinned) focusFloor(id); });
    n.addEventListener('mouseleave', function () { if (!pinned) clear(); });
    n.addEventListener('focus', function () { if (n.matches(':focus-visible') && lab) lab.classList.add('kf'); if (!pinned) focusFloor(id); });
    n.addEventListener('blur', function () { if (lab) lab.classList.remove('kf'); if (!pinned) clear(); });
    n.addEventListener('click', function (ev) {
      ev.stopPropagation();
      if (touch && pinned !== id) { pinned = id; focusFloor(id); return; }
      go(n.dataset.go);
    });
    n.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(n.dataset.go); }
      if (ev.key === 'Escape') { pinned = null; clear(); }
    });
  });
  q('.ltm-pp').forEach(function (p) {
    p.addEventListener('mouseenter', function () { focusPin(p); });
    p.addEventListener('mouseleave', restore);
    p.addEventListener('focus', function () { focusPin(p); });
    p.addEventListener('blur', restore);
    p.addEventListener('click', function (ev) {
      ev.stopPropagation();
      if (touch && tapped !== p.id) { tapped = p.id; focusPin(p); return; }
      go(p.dataset.go);
    });
    p.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(p.dataset.go); } });
  });
  svg.addEventListener('click', function () { pinned = null; tapped = null; clear(); });
})();
// All Maps viewer (.mview, 2026-11-25): built when its <details> opens. The current map sits in the middle, the maps its portals
// lead to sit around it on the portal's side. Hover/focus/tap a portal or a neighbour fades everything else; click (or a second
// tap) re-centres on that map. Data: <script type="application/json" class="mv-data">, image prefix taken from the first <img>.
(function () {
  var root = document.querySelector('.mview');
  if (!root) return;
  var det = root.closest('details'), started = false;
  function start() {
    if (started) return;
    started = true;
    var D = JSON.parse(root.querySelector('.mv-data').textContent);
    var first = root.querySelector('.mv-mm img'), src = first.getAttribute('src');
    var PRE = src.slice(0, src.lastIndexOf('/') + 1);
    var stage = root.querySelector('.mv-stage'), side = root.querySelector('.mv-side');
    var SVG = 'http://www.w3.org/2000/svg';
    var cur = +root.dataset.start, busy = false, touch = false, tapped = null;
    var reduced = function () { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; };
    function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
    var EXT = src.slice(src.lastIndexOf('.'));  // .png in the preview, .webp once published
    function img(code) { return PRE + code + EXT; }
    function pins(id) {
      var out = [];
      [D[id].p, D[id].q || []].forEach(function (p, k) { for (var i = 0; i < p.length; i += 4) out.push({ x: p[i], y: p[i + 1], to: p[i + 2], lab: p[i + 3], npc: k === 1 }); });
      return out;
    }
    function groups(id) {
      var g = {}, order = [];
      pins(id).forEach(function (p) {
        if (!p.to || !D[p.to]) return;
        if (!g[p.to]) { g[p.to] = { to: p.to, pins: [] }; order.push(g[p.to]); }
        g[p.to].pins.push(p);
      });
      order.forEach(function (o) {
        o.x = o.pins.reduce(function (s, p) { return s + p.x; }, 0) / o.pins.length;
        o.y = o.pins.reduce(function (s, p) { return s + p.y; }, 0) / o.pins.length;
      });
      return order;
    }
    function fit(m, W, H) { var r = Math.min(W / m.s, H / m.t); return { w: m.s * r, h: m.t * r }; }
    var SLOTS = [];
    for (var r = 0; r < 5; r++) for (var c = 0; c < 5; c++) if (r === 0 || r === 4 || c === 0 || c === 4) SLOTS.push({ c: c, r: r, x: (c + .5) * 20, y: (r + .5) * 20 });
    function assign(id) {
      var m = D[id], b = fit(m, 60, 60), cx = 50 - b.w / 2, cy = 50 - b.h / 2;
      var gs = groups(id).map(function (g) {
        var ax = cx + g.x / 100 * b.w, ay = cy + g.y / 100 * b.h;
        g.d = Math.hypot(ax - 50, ay - 50); g.ang = Math.atan2(ay - 50, ax - 50);
        return g;
      }).sort(function (a, b2) { return b2.d - a.d; });
      var free = SLOTS.map(function (s, i) { return i; });
      gs.forEach(function (g) {
        var bi = 0, bv = Infinity;
        free.forEach(function (si, k) {
          var s = SLOTS[si], v;
          if (g.d < 3) v = Math.hypot(s.x - 50, s.y - 50) + si * 0.01;
          else { v = Math.abs(Math.atan2(s.y - 50, s.x - 50) - g.ang); if (v > Math.PI) v = 2 * Math.PI - v; }
          if (v < bv) { bv = v; bi = k; }
        });
        g.slot = free.splice(bi, 1)[0];
      });
      return gs.sort(function (a, b2) { return a.slot - b2.slot; });
    }
    function rel(e, base) { var a = e.getBoundingClientRect(), o = base.getBoundingClientRect(); return { x: a.left - o.left, y: a.top - o.top, w: a.width, h: a.height }; }

    var lab = el('label', 'lf-field mv-jump'), sel = el('select'), wrapSel = el('span', 'lf-select');
    lab.append(el('span', null, 'Jump to'), wrapSel); wrapSel.append(sel);
    var WO = ['Emil World', 'Titania World', 'Dominion World'];
    var wr = function (w) { var i = WO.indexOf(w); return i < 0 ? 9 : i; };
    var ids = Object.keys(D).sort(function (a, b) { return (wr(D[a].w) - wr(D[b].w)) || D[a].n.localeCompare(D[b].n); });
    var og = null, ow = null;
    ids.forEach(function (id) {
      if (D[id].w !== ow) { ow = D[id].w; og = el('optgroup'); og.label = ow; sel.append(og); }
      var o = el('option', null, D[id].n); o.value = id; og.append(o);
    });
    sel.addEventListener('change', function () { go(+sel.value, 'jump'); });
    side.append(lab);

    var layer, lines;
    function clear() { if (!layer) return; layer.classList.remove('fx'); [].forEach.call(layer.querySelectorAll('.keep'), function (e) { e.classList.remove('keep'); }); }
    function focusTo(to) {
      clear();
      [].forEach.call(layer.querySelectorAll('[data-to="' + to + '"]'), function (e) { e.classList.add('keep'); });
      layer.classList.add('fx');
    }
    function wire(e, to, key) {
      e.addEventListener('mouseenter', function () { if (!tapped) focusTo(to); });
      e.addEventListener('mouseleave', function () { if (!tapped) clear(); });
      e.addEventListener('focus', function () { if (e.matches(':focus-visible')) focusTo(to); });
      e.addEventListener('blur', function () { if (!tapped) clear(); });
      e.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (touch && tapped !== key) { tapped = key; focusTo(to); return; }
        go(to);
      });
    }
    function narrow() { return root.classList.contains('narrow'); }
    function draw() {
      var m = D[cur];
      sel.value = cur;
      tapped = null;
      var nl = el('div', 'mv-layer');
      var center = el('div', 'mv-center'), mm = el('div', 'mv-mm');
      var cs = getComputedStyle(root), box = narrow() ? Math.min(stage.clientWidth, 360) : 3 * parseFloat(cs.getPropertyValue('--mv-c')) + 8;
      var f = fit(m, box, box);
      mm.style.width = f.w + 'px'; mm.style.height = f.h + 'px';
      var im = el('img'); im.src = img(m.m); im.alt = 'Map of ' + m.n; mm.append(im);
      var stack = {};
      pins(cur).forEach(function (p, i) {
        var e, ok = p.to && D[p.to], k = p.x + ',' + p.y, n = stack[k] = (stack[k] || 0) + 1;
        if (ok) {
          var name = p.lab || D[p.to].n;
          // q: an NPC/transport link (diamond, dotted line), not a walking warp
          e = el('button', 'mv-pin mv-f' + (p.npc ? ' npc' : '')); e.type = 'button';
          e.setAttribute('aria-label', 'Go to ' + name); e.title = name;
          e.dataset.to = p.to;
          wire(e, p.to, 'p' + i);
        } else {
          // grey dot: an unknown portal ("Portal"), or a named one with no viewer map (a room, an instance, a guessed "Name?")
          e = el('span', 'mv-pin dead mv-f'); e.title = p.lab === 'Portal' ? 'Portal (no map data)' : p.lab;
        }
        // several portals on one spot (a split warp, 2 rides from one NPC): stack them away from the edge
        e.style.left = p.x + '%'; e.style.top = (p.y + (n - 1) * 4 * (p.y > 50 ? -1 : 1)) + '%';
        mm.append(e);
      });
      center.append(mm); nl.append(center);
      lines = document.createElementNS(SVG, 'svg'); lines.setAttribute('class', 'mv-lines'); lines.setAttribute('aria-hidden', 'true');
      nl.append(lines);
      var gs = assign(cur);
      gs.forEach(function (g) {
        var t = D[g.to], s = SLOTS[g.slot];
        var b = el('button', 'mv-nb mv-f' + (g.pins.every(function (p) { return p.npc; }) ? ' npc' : '')); b.type = 'button';
        b.dataset.to = g.to; b.title = t.n + (t.k ? ' · ' + t.k : '');
        b.setAttribute('aria-label', 'Go to ' + t.n);
        if (!narrow()) b.style.gridArea = (s.r + 1) + ' / ' + (s.c + 1);
        var ib = el('span', 'im'), ti = el('img'); ti.src = img(t.m); ti.alt = ''; ib.append(ti);
        b.append(ib, el('span', 'nm', t.n));
        wire(b, g.to, 't' + g.to);
        nl.append(b);
      });
      if (!gs.length) nl.append(el('p', 'mv-none', 'No portal here leads to a known map.'));
      nl.addEventListener('click', function () { tapped = null; clear(); });
      if (layer) layer.replaceWith(nl); else stage.querySelector('.mv-layer').replaceWith(nl);
      layer = nl;
      drawLines();
      return nl;
    }
    function drawLines() {
      lines.textContent = '';
      if (narrow()) return;
      [].forEach.call(layer.querySelectorAll('.mv-nb'), function (b) {
        var to = b.dataset.to, t = rel(b, layer), best = null, bd = Infinity, all = [];
        [].forEach.call(layer.querySelectorAll('.mv-pin[data-to="' + to + '"]'), function (p) {
          var q = rel(p, layer), x = q.x + q.w / 2, y = q.y + q.h / 2, d = Math.hypot(x - (t.x + t.w / 2), y - (t.y + t.h / 2));
          all.push({ x: x, y: y, npc: p.classList.contains('npc') });
          if (d < bd) { bd = d; best = { x: x, y: y }; }
        });
        if (!best) return;
        // a line from every portal to its map, so no portal looks unlinked (user, 2026-11-25)
        all.forEach(function (pt) {
          var ln = document.createElementNS(SVG, 'line');
          ln.setAttribute('x1', pt.x); ln.setAttribute('y1', pt.y);
          ln.setAttribute('x2', Math.max(t.x, Math.min(pt.x, t.x + t.w)));
          ln.setAttribute('y2', Math.max(t.y, Math.min(pt.y, t.y + t.h)));
          ln.setAttribute('class', 'mv-f' + (pt.npc ? ' npc' : '')); ln.dataset.to = to;
          lines.append(ln);
        });
      });
    }
    function go(to, how) {
      if (!D[to] || to === cur || busy) return;
      var from = cur, keep = root.contains(document.activeElement) && document.activeElement !== sel;
      var srcEl = layer.querySelector('.mv-nb[data-to="' + to + '"] img') || layer.querySelector('.mv-pin[data-to="' + to + '"]');
      var a1 = srcEl ? rel(srcEl, stage) : null, a2 = rel(layer.querySelector('.mv-mm'), stage);
      cur = to;
      var anim = !reduced() && how !== 'jump';
      var nl = draw();
      function after() {
        if (!keep) return;
        var b = nl.querySelector('.mv-pin[data-to="' + from + '"]') || nl.querySelector('.mv-pin[data-to], .mv-nb');
        if (b) b.focus({ preventScroll: true });
      }
      if (!anim) { after(); return; }
      busy = true;
      var b1 = rel(nl.querySelector('.mv-mm'), stage), back2 = nl.querySelector('.mv-nb[data-to="' + from + '"] img');
      var b2 = back2 ? rel(back2, stage) : { x: b1.x + b1.w / 2, y: b1.y + b1.h / 2, w: 0, h: 0 };
      var gh = [];
      function ghost(code, a, b) {
        var g = el('img', 'mv-ghost'); g.src = img(code); g.alt = '';
        place(g, a || { x: b.x + b.w / 2, y: b.y + b.h / 2, w: 0, h: 0 }); stage.append(g); gh.push([g, b]);
      }
      function place(g, r) { g.style.left = r.x + 'px'; g.style.top = r.y + 'px'; g.style.width = r.w + 'px'; g.style.height = r.h + 'px'; }
      ghost(D[to].m, a1, b1);
      ghost(D[from].m, a2, b2);
      nl.classList.add('hide');
      stage.offsetWidth;
      gh.forEach(function (x) { place(x[0], x[1]); });
      setTimeout(function () {
        nl.classList.remove('hide');
        busy = false;
        after();
        setTimeout(function () { gh.forEach(function (x) { x[0].remove(); }); }, 200);
      }, 360);
    }
    root.addEventListener('pointerdown', function (e) { touch = e.pointerType !== 'mouse'; });
    root.addEventListener('keydown', function (e) {
      touch = false;
      if (e.key === 'Escape') { tapped = null; clear(); }
    });
    var lastW = -1;
    function sizeCheck() {
      var w = root.clientWidth;
      if (!w || w === lastW) return;
      lastW = w;
      root.classList.toggle('narrow', w < 600);
      draw();
    }
    if (window.ResizeObserver) new ResizeObserver(sizeCheck).observe(root); else window.addEventListener('resize', sizeCheck);
    sizeCheck();
    // "Jump to" sits on the section title's row, at its right end (user, 2026-11-25)
    var wrapEl = root.closest('.mview-wrap'), h2 = wrapEl && wrapEl.previousElementSibling;
    if (h2 && h2.tagName === 'H2' && side) {
      var row = el('div', 'mv-headrow');
      h2.parentNode.insertBefore(row, h2);
      row.append(h2, side);
    }
  }
  if (det) { det.addEventListener('toggle', function () { if (det.open) start(); }); if (det.open) start(); }
  else start();
})();

// [[pinlist:]]: hovering/focusing a row or pin, or one open row, fades the other pins and rows; a pin opens its row
(function () {
  function init() {
    document.querySelectorAll('.pinlist').forEach(function (root) {
      var rows = [].slice.call(root.querySelectorAll('.lrow'));
      function sel(i) {
        if (i) root.dataset.sel = i; else delete root.dataset.sel;
        root.querySelectorAll('[data-i]').forEach(function (e) { e.classList.toggle('on', e.dataset.i === i); });
      }
      function rest() {
        var open = rows.filter(function (r) { return r.open; });
        sel(open.length === 1 ? open[0].dataset.i : null);
      }
      rows.forEach(function (r) {
        var s = r.querySelector('summary');
        s.addEventListener('mouseenter', function () { sel(r.dataset.i); });
        s.addEventListener('focus', function () { sel(r.dataset.i); });
        s.addEventListener('mouseleave', rest);
        s.addEventListener('blur', rest);
        r.addEventListener('toggle', rest);
      });
      root.querySelectorAll('.lpin').forEach(function (p) {
        p.addEventListener('mouseenter', function () { sel(p.dataset.i); });
        p.addEventListener('mouseleave', rest);
        p.addEventListener('click', function () {
          var r = rows[p.dataset.i - 1];
          r.open = true;
          r.querySelector('summary').focus();
        });
      });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

(function () {
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.copybtn');
    if (!b || !navigator.clipboard) return;
    navigator.clipboard.writeText(b.dataset.copy).then(function () {
      var u = b.querySelector('use');
      b.classList.add('done'); u.setAttribute('href', '#i-check'); b.title = 'Copied';
      clearTimeout(b._t);
      b._t = setTimeout(function () { b.classList.remove('done'); u.setAttribute('href', '#i-copy'); b.title = 'Copy'; }, 1500);
    });
  });
})();

// Lazy list rows (publish_site.lazy_rows / split_rows): when a row opens (also from a #link at load and "open all"),
// build its details from its <template class="lf-lazy">, or on the big pages from its file assets/rows/<data-rc>.json,
// fetched once and shared by the rows in it.
(function () {
  var files = {};
  function load(name) {
    if (!files[name]) {
      files[name] = fetch('assets/rows/' + name + '.json').then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.json();
      });
      files[name].catch(function () { delete files[name]; });
    }
    return files[name];
  }
  function msg(d, text, retry) {
    var m = d.querySelector(':scope > .lf-rowmsg');
    if (!m) { m = document.createElement('div'); m.className = 'lf-body lf-rowmsg'; d.appendChild(m); }
    m.innerHTML = '<p class="lf-sub">' + text + '</p>' + (retry ? '<button type="button" class="lf-reset" data-retry>Try again</button>' : '');
  }
  function fill(d) {
    var t = d && d.querySelector(':scope > template.lf-lazy');
    if (t) { d.appendChild(t.content.cloneNode(true)); t.remove(); return; }
    var name = d.dataset.rc;
    if (!name || d.dataset.rcBusy) return;
    d.dataset.rcBusy = '1';
    msg(d, 'Loading details…');
    load(name).then(function (rows) {
      if (typeof rows[d.id] !== 'string') throw new Error('missing');
      d.querySelector(':scope > .lf-rowmsg').remove();
      d.insertAdjacentHTML('beforeend', rows[d.id]);
      d.removeAttribute('data-rc');
      // the toggle listeners (pin label fit) ran before the details were there
      d.dispatchEvent(new Event('toggle'));
    }).catch(function () {
      msg(d, 'Couldn\u2019t load details.', true);
    }).then(function () { delete d.dataset.rcBusy; });
  }
  document.addEventListener('toggle', function (e) {
    var d = e.target;
    if (d.classList && d.classList.contains('lf-row') && d.open) fill(d);
  }, true);
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.lf-rowmsg [data-retry]');
    if (b) fill(b.closest('.lf-row'));
  });
  document.querySelectorAll('details.lf-row[open]').forEach(fill);
})();
