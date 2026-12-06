'use strict';
/* Screenplay — رابط برنامه. همه‌ی داده‌ها فقط روی همین دستگاه می‌مانند. */
const C = window.Core;
const $ = s => document.querySelector(s);
const KEY = 'screenplay_v1';
let S;

/* ---------- ذخیره‌سازی ---------- */
function load() {
  try { const r = localStorage.getItem(KEY); if (r) return C.migrate(JSON.parse(r)); } catch (e) { /* خراب بود: از نو */ }
  return C.migrate(null);
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; }
  catch (e) { toast('ذخیره نشد! حافظه‌ی دستگاه پر است.'); return false; }
}

/* ---------- ابزار ساخت صفحه ---------- */
const h = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  if (props) for (const k in props) {
    const v = props[k];
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const c of kids.flat(3)) { if (c == null || c === false) continue; e.append(c.nodeType ? c : document.createTextNode(c)); }
  return e;
};
const ICON = {
  back: '<path d="M9 6l6 6-6 6"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  undo: '<path d="M14 7h-6V1"/><path d="M8 7a8 8 0 1 1-2.3 8"/>',
  redo: '<path d="M10 7h6V1"/><path d="M16 7a8 8 0 1 0 2.3 8"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r=".8"/><circle cx="4.5" cy="12" r=".8"/><circle cx="4.5" cy="18" r=".8"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
};
const icon = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', n === 'undo' || n === 'redo' ? '0 -2 24 24' : '0 0 24 24'); s.innerHTML = ICON[n]; return s; };
const ib = (name, onclick, title) => h('button', { class: 'ib', onclick, 'aria-label': title || name }, typeof name === 'string' && ICON[name] ? icon(name) : name);

let tt;
function toast(msg, undo, label) {
  const el = $('#toast'); el.innerHTML = ''; el.append(h('span', null, msg));
  if (undo) el.append(h('button', { onclick: () => { undo(); el.classList.remove('on'); } }, label || 'برگردان'));
  el.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('on'), undo ? 7000 : 2400);
}
function sheet(title, build) {
  const body = h('div');
  const close = () => { ov.classList.remove('open'); setTimeout(() => ov.remove(), 220); };
  const ov = h('div', { class: 'ov', onclick: e => { if (e.target === ov) close(); } },
    h('div', { class: 'sheet' }, h('div', { class: 'sh-head' }, h('b', null, title), h('button', { class: 'x', onclick: close, 'aria-label': 'بستن' }, '✕')), body));
  build(body, close);
  $('#sheets').append(ov);
  requestAnimationFrame(() => ov.classList.add('open'));
  return close;
}
const menu = items => h('div', { class: 'menu' }, items.filter(Boolean).map(([ic, label, fn, cls]) => h('button', { class: cls || '', onclick: fn }, h('i', null, ic), label)));
const field = (label, input, extra) => h('div', { class: 'field' }, h('label', null, label), input, extra);
function autoGrow(ta) { const f = () => { ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + 3) + 'px'; }; ta.addEventListener('input', f); requestAnimationFrame(f); return ta; }

const getScript = id => S.scripts.find(s => s.id === id);
const getClient = id => S.clients.find(c => c.id === id);
const statusLabel = k => (C.STATUS.find(x => x.k === k) || C.STATUS[0]).label;
const isOpen = s => s.status !== 'shot' && s.status !== 'done';
const initial = n => (n.replace(/^(دکتر|دکتـر|کلینیک|مطب|شرکت|فروشگاه|گروه)\s+/, '').trim()[0] || '؟');
function statusPills(s) {
  const out = [h('span', { class: 'pill ' + s.status }, statusLabel(s.status))];
  if (s.due) {
    const d = C.daysUntil(s.due);
    out.push(h('span', { class: 'pill' + (d < 0 && isOpen(s) ? ' late' : '') }, '⏰ ' + C.dueLabel(s.due)));
  }
  return out;
}

/* ---------- مسیر صفحه‌ها (#/ ، #/c/ID ، #/s/ID) ---------- */
function route() {
  const m = location.hash.match(/^#\/(c|s)\/(.+)$/);
  leaveEditor();
  window.scrollTo(0, 0);
  if (m && m[1] === 'c' && (getClient(m[2]) || m[2] === 'none')) return viewClient(m[2]);
  if (m && m[1] === 's' && getScript(m[2])) return viewEditor(getScript(m[2]));
  viewHome();
}
const go = hash => { if (location.hash === hash) route(); else location.hash = hash; };
const back = (fallback) => { if (history.length > 1 && sessionStorage.getItem('nav')) history.back(); else go(fallback); };
window.addEventListener('hashchange', () => { sessionStorage.setItem('nav', '1'); route(); });

/* ================= صفحه‌ی اول: مشتری‌ها ================= */
let homeQ = '';
function viewHome() {
  const app = $('#app'); app.innerHTML = '';
  app.append(h('div', { class: 'bar' }, h('h1', null, 'مشتری‌ها'), ib('more', homeMenu, 'منو')));

  const lastB = S.settings.lastBackup || 0;
  if (S.scripts.length >= 3 && Date.now() - lastB > 14 * 864e5) {
    app.append(h('div', { class: 'warnbox' }, h('span', { style: { flex: 1 } }, lastB ? 'بیش از دو هفته است که پشتیبان نگرفته‌ای.' : 'هنوز از سناریوها پشتیبان نگرفته‌ای. اگر گوشی عوض شود یا برنامه پاک شود، همه‌چیز از بین می‌رود.'),
      h('button', { class: 'btn sm', onclick: doBackup }, 'پشتیبان')));
  }

  const q = h('input', { type: 'search', placeholder: 'جستجو در همه‌ی سناریوها…', value: homeQ });
  const results = h('div');
  const body = h('div');
  q.addEventListener('input', () => { homeQ = q.value; draw(); });
  app.append(h('div', { style: { marginBottom: '12px' } }, q), results, body);

  function draw() {
    results.innerHTML = ''; body.style.display = '';
    const t = homeQ.trim();
    if (!t) return;
    body.style.display = 'none';
    const hits = S.scripts.filter(s => (s.title + ' ' + s.caption + ' ' + s.tags + ' ' + s.notes + ' ' + s.blocks.map(b => b.x).join(' ')).includes(t))
      .sort((a, b) => b.updated - a.updated);
    results.append(h('div', { class: 'card list' }, hits.length ? hits.map(s => scriptRow(s, true)) : h('div', { class: 'empty' }, 'چیزی پیدا نشد.')));
  }

  // سررسیدها: سناریوهای باز که تاریخ دارند
  const dues = S.scripts.filter(s => s.due && isOpen(s) && C.daysUntil(s.due) <= 7).sort((a, b) => a.due.localeCompare(b.due));
  if (dues.length) {
    body.append(h('h2', null, 'نزدیک به موعد'), h('div', { class: 'card list' }, dues.slice(0, 6).map(s => scriptRow(s, true))));
  }

  body.append(h('h2', null, 'مشتری‌ها'));
  if (!S.clients.length) body.append(h('div', { class: 'empty' }, 'هنوز مشتری‌ای نداری.'));
  for (const c of S.clients) {
    const mine = S.scripts.filter(s => s.clientId === c.id);
    const open = mine.filter(isOpen).length, ready = mine.filter(s => s.status === 'ready').length;
    const info = mine.length ? C.fa(mine.length) + ' سناریو' + (open ? ' · ' + C.fa(open) + ' در جریان' : '') + (ready ? ' · ' + C.fa(ready) + ' آماده‌ی ضبط' : '') : 'هنوز سناریویی ننوشته‌ای';
    body.append(h('div', { class: 'card client', onclick: () => go('#/c/' + c.id) },
      h('div', { class: 'av', style: { background: c.color } }, initial(c.name)),
      h('div', { class: 'm' }, h('b', null, c.name), h('span', null, info)),
      h('span', { class: 'chev' }, '‹')));
  }
  const orphans = S.scripts.filter(s => !s.clientId);
  if (orphans.length) {
    body.append(h('div', { class: 'card client', onclick: () => go('#/c/none') },
      h('div', { class: 'av', style: { background: '#94a3b8' } }, '…'),
      h('div', { class: 'm' }, h('b', null, 'بدون مشتری'), h('span', null, C.fa(orphans.length) + ' سناریو')), h('span', { class: 'chev' }, '‹')));
  }
  body.append(h('button', { class: 'add', onclick: () => editClient(null) }, '+ مشتری تازه'));
  draw();
}

function homeMenu() {
  sheet('منو', (b, close) => {
    b.append(menu([
      ['💾', 'پشتیبان‌گیری (ذخیره‌ی فایل)', () => { close(); doBackup(); }],
      ['📂', 'بازگردانی از فایل پشتیبان', () => { close(); doRestore(); }],
      ['✍️', 'نام تو (روی خروجی PDF)', () => { close(); editAuthor(); }],
    ]));
    const n = S.scripts.length;
    b.append(h('div', { class: 'mut sm', style: { textAlign: 'center' } },
      C.fa(S.clients.length) + ' مشتری · ' + C.fa(n) + ' سناریو', h('br'),
      'همه‌چیز فقط روی همین گوشی ذخیره می‌شود و به اینترنت نیازی نیست.',
      S.settings.lastBackup ? h('div', null, 'آخرین پشتیبان: ' + C.relTime(S.settings.lastBackup)) : null));
  });
}
function editAuthor() {
  sheet('نام تو', (b, close) => {
    const i = h('input', { value: S.settings.author || '', placeholder: 'مثلاً: حسن میلاسی' });
    b.append(field('روی صفحه‌ی اول PDF نوشته می‌شود «نوشته‌ی …»', i), h('button', { class: 'btn', onclick: () => { S.settings.author = i.value.trim(); save(); close(); toast('ذخیره شد'); } }, 'ذخیره'));
  });
}

function scriptRow(s, showClient) {
  const c = getClient(s.clientId);
  const lines = s.blocks.filter(b => b.x.trim()).length;
  return h('div', { class: 'it', onclick: () => go('#/s/' + s.id) },
    showClient && c ? h('span', { class: 'dot', style: { background: c.color } }) : null,
    h('div', { class: 'm' }, h('b', null, s.title),
      h('div', { class: 'sub' }, showClient && c ? h('span', null, c.name + ' ·') : null, h('span', null, s.kind), ...statusPills(s),
        h('span', null, '· ' + C.relTime(s.updated)), lines ? null : h('span', null, '· خالی'))),
    h('span', { class: 'chev' }, '‹'));
}

/* ---------- ویرایش / ساخت مشتری ---------- */
function editClient(c) {
  const isNew = !c;
  sheet(isNew ? 'مشتری تازه' : 'ویرایش مشتری', (b, close) => {
    const d = c ? Object.assign({}, c) : C.newClient('', C.COLORS[S.clients.length % C.COLORS.length]);
    if (isNew) d.name = '';
    const name = h('input', { value: d.name, placeholder: 'مثلاً: کلینیک ناروین' });
    const handle = h('input', { value: d.handle, placeholder: '@page', dir: 'ltr', style: { textAlign: 'left' }, autocapitalize: 'off', autocorrect: 'off' });
    const notes = autoGrow(h('textarea', { rows: 3, placeholder: 'لحن برند، مخاطب، کلمه‌های ممنوع، رنگ‌ها، شماره‌ی تماس…' }, d.notes));
    const colors = h('div', { class: 'colors' });
    const drawColors = () => { colors.innerHTML = ''; C.COLORS.forEach(col => colors.append(h('button', { class: col === d.color ? 'on' : '', style: { background: col }, onclick: () => { d.color = col; drawColors(); }, 'aria-label': 'رنگ' }))); };
    drawColors();
    b.append(field('نام', name), field('آیدی پیج', handle), field('رنگ', colors), field('یادداشت درباره‌ی این مشتری', notes));
    b.append(h('button', { class: 'btn', onclick: () => {
      if (!name.value.trim()) { name.focus(); return; }
      Object.assign(d, { name: name.value.trim(), handle: handle.value.trim(), notes: notes.value, updated: Date.now() });
      if (isNew) S.clients.push(d); else Object.assign(c, d);
      save(); close(); route();
    } }, isNew ? 'افزودن' : 'ذخیره'));
    if (!isNew) {
      b.append(h('div', { style: { height: '10px' } }), h('button', { class: 'btn sec', style: { color: 'var(--bad)' }, onclick: () => { close(); deleteClient(c); } }, 'حذف این مشتری'));
    }
    if (isNew) setTimeout(() => name.focus(), 250);
  });
}
function deleteClient(c) {
  const mine = S.scripts.filter(s => s.clientId === c.id);
  sheet('حذف «' + c.name + '»؟', (b, close) => {
    b.append(h('p', null, mine.length ? C.fa(mine.length) + ' سناریوی این مشتری چه شود؟' : 'این مشتری سناریویی ندارد.'));
    const doDel = withScripts => {
      const snapC = S.clients.slice(), snapS = S.scripts.slice(), moved = mine.map(s => [s, s.clientId]);
      S.clients = S.clients.filter(x => x !== c);
      if (withScripts) S.scripts = S.scripts.filter(s => s.clientId !== c.id); else mine.forEach(s => { s.clientId = ''; });
      save(); close(); go('#/');
      toast('«' + c.name + '» حذف شد', () => { S.clients = snapC; S.scripts = snapS; moved.forEach(([s, id]) => { s.clientId = id; }); save(); route(); });
    };
    if (mine.length) b.append(h('div', { class: 'btns' }, h('button', { class: 'btn sec', onclick: () => doDel(false) }, 'نگه دار (بدون مشتری)'), h('button', { class: 'btn red', onclick: () => doDel(true) }, 'آن‌ها هم حذف شوند')));
    else b.append(h('button', { class: 'btn red', onclick: () => doDel(true) }, 'حذف'));
  });
}

/* ================= صفحه‌ی مشتری: سناریوها ================= */
const filt = {};
function viewClient(id) {
  const c = id === 'none' ? null : getClient(id);
  const app = $('#app'); app.innerHTML = '';
  app.append(h('div', { class: 'bar' }, ib('back', () => back('#/'), 'برگشت'),
    c ? h('div', { class: 'av', style: { background: c.color, width: '36px', height: '36px', fontSize: '16px', borderRadius: '11px' } }, initial(c.name)) : null,
    h('h1', null, c ? c.name : 'بدون مشتری'), c ? ib('edit', () => editClient(c), 'ویرایش مشتری') : null));
  if (c && (c.handle || c.notes)) {
    app.append(h('div', { class: 'note', onclick: () => editClient(c) }, c.handle ? h('div', { dir: 'ltr', style: { textAlign: 'right', fontWeight: 700 } }, c.handle) : null, c.notes || null));
  }
  const mine = S.scripts.filter(s => s.clientId === (c ? c.id : '')).sort((a, b) => b.updated - a.updated);
  const f = filt[id] || 'all';
  const chips = h('div', { class: 'chips' });
  const opts = [['all', 'همه', mine.length]].concat(C.STATUS.map(x => [x.k, x.label, mine.filter(s => s.status === x.k).length]));
  for (const [k, label, n] of opts) {
    if (k !== 'all' && !n) continue;
    chips.append(h('button', { class: 'chip' + (f === k ? ' on' : ''), onclick: () => { filt[id] = k; viewClient(id); } }, label + ' ' + C.fa(n)));
  }
  app.append(h('button', { class: 'btn', style: { marginBottom: '12px' }, onclick: () => newScriptSheet(c ? c.id : '') }, '+ سناریوی تازه'));
  if (mine.length) app.append(chips);
  const shown = f === 'all' ? mine : mine.filter(s => s.status === f);
  app.append(shown.length ? h('div', { class: 'card list' }, shown.map(s => scriptRow(s, false)))
    : h('div', { class: 'empty' }, mine.length ? 'سناریویی با این وضعیت نیست.' : 'هنوز سناریویی برای ' + (c ? c.name : 'این بخش') + ' ننوشته‌ای.'));
}
function newScriptSheet(clientId) {
  sheet('سناریوی تازه', (b, close) => {
    const title = h('input', { placeholder: 'موضوع، مثلاً: ریلز معرفی خدمات لیزر' });
    let kind = 'ریلز';
    const kinds = h('div', { class: 'chips' });
    const drawK = () => { kinds.innerHTML = ''; C.KINDS.forEach(k => kinds.append(h('button', { class: 'chip' + (k === kind ? ' on' : ''), onclick: () => { kind = k; drawK(); } }, k))); };
    drawK();
    const create = () => {
      const s = C.newScript(title.value.trim() || 'سناریوی بی‌نام', clientId);
      s.kind = kind; s.status = 'write'; s.author = S.settings.author || '';
      S.scripts.push(s); save(); close(); go('#/s/' + s.id);
    };
    title.addEventListener('keydown', e => { if (e.key === 'Enter') create(); });
    b.append(field('عنوان', title), field('نوع', kinds), h('button', { class: 'btn', onclick: create }, 'شروع نوشتن'));
    setTimeout(() => title.focus(), 250);
  });
}

/* ================= صفحه‌ی سناریو ================= */
let cur = null, ed = null, tb = null, tab = 'script', dirty = false, saveT = 0, snapT = 0, hist = [], hi = -1, edCleanup = [];
const TYPE = Object.fromEntries(C.TYPES.map(x => [x.t, x]));

function viewEditor(s) {
  cur = s; tab = viewEditor.tabFor === s.id ? tab : 'script'; viewEditor.tabFor = s.id;
  hist = []; hi = -1;
  document.documentElement.style.setProperty('--fs', (S.settings.fs || 17) + 'px');
  drawEditorPage();
}
function drawEditorPage() {
  const s = cur, app = $('#app'); app.innerHTML = '';
  const c = getClient(s.clientId);
  const undoB = ib('undo', () => undo(), 'واگرد'), redoB = ib('redo', () => redo(), 'از نو');
  undoB.id = 'undoB'; redoB.id = 'redoB';
  app.append(h('div', { class: 'bar' }, ib('back', () => back(c ? '#/c/' + c.id : '#/'), 'برگشت'),
    h('button', { class: 'ttl', onclick: () => setTab('info') }, s.title),
    tab === 'script' ? [undoB, redoB, ib('list', scenesSheet, 'صحنه‌ها')] : null, ib('more', editorMenu, 'منو')));
  const seg = h('div', { class: 'seg' });
  [['script', 'سناریو'], ['caption', 'کپشن'], ['info', 'مشخصات']].forEach(([k, l]) => seg.append(h('button', { class: tab === k ? 'on' : '', onclick: () => setTab(k) }, l)));
  app.append(seg);
  if (tab === 'script') buildEditor(app);
  else if (tab === 'caption') buildCaption(app);
  else buildInfo(app);
}
function setTab(t) { commit(); leaveEditor(); tab = t; window.scrollTo(0, 0); drawEditorPage(); }
function touch() { cur.updated = Date.now(); save(); }

/* ---------- کپشن ---------- */
function buildCaption(app) {
  const s = cur;
  const cap = autoGrow(h('textarea', { rows: 6, placeholder: 'کپشن پست…' }, s.caption));
  const tags = autoGrow(h('textarea', { rows: 2, placeholder: '#هشتگ_ها' }, s.tags));
  const cc = h('div', { class: 'count' }), tc = h('div', { class: 'count' });
  const upd = () => {
    const n = [...cap.value].length + (tags.value.trim() ? [...tags.value].length + 2 : 0);
    cc.textContent = C.fa(n) + ' / ' + C.fa(2200) + ' حرف'; cc.classList.toggle('over', n > 2200);
    const k = (tags.value.match(/#[^\s#]+/g) || []).length;
    tc.textContent = C.fa(k) + ' / ' + C.fa(30) + ' هشتگ'; tc.classList.toggle('over', k > 30);
  };
  cap.addEventListener('input', () => { s.caption = cap.value; upd(); touch(); });
  tags.addEventListener('input', () => { s.tags = tags.value; upd(); touch(); });
  upd();
  const copy = async (text, what) => {
    try { await navigator.clipboard.writeText(text); toast(what + ' کپی شد'); }
    catch (e) { toast('کپی نشد؛ متن را انتخاب و کپی کن.'); }
  };
  app.append(field('کپشن', cap, cc), field('هشتگ‌ها', tags, tc),
    h('div', { class: 'btns' },
      h('button', { class: 'btn', onclick: () => copy(s.caption.trim() + (s.tags.trim() ? '\n\n' + s.tags.trim() : ''), 'کپشن و هشتگ') }, 'کپی کپشن + هشتگ'),
      h('button', { class: 'btn sec', onclick: () => copy(s.tags.trim(), 'هشتگ‌ها') }, 'فقط هشتگ')));
}

/* ---------- مشخصات ---------- */
function buildInfo(app) {
  const s = cur;
  const title = h('input', { value: s.title });
  title.addEventListener('input', () => { s.title = title.value.trim() || 'سناریوی بی‌نام'; $('.bar .ttl').textContent = s.title; touch(); });
  const client = h('select', null, h('option', { value: '' }, 'بدون مشتری'), S.clients.map(c => h('option', { value: c.id, selected: c.id === s.clientId }, c.name)));
  client.addEventListener('change', () => { s.clientId = client.value; touch(); });
  const chipRow = (vals, getv, setv) => {
    const row = h('div', { class: 'chips', style: { flexWrap: 'wrap' } });
    const draw = () => { row.innerHTML = ''; vals.forEach(([k, l]) => row.append(h('button', { class: 'chip' + (getv() === k ? ' on' : ''), onclick: () => { setv(k); touch(); draw(); } }, l))); };
    draw(); return row;
  };
  const logline = autoGrow(h('textarea', { rows: 2, placeholder: 'ایده یا هدف این محتوا در یکی دو جمله' }, s.logline));
  logline.addEventListener('input', () => { s.logline = logline.value; touch(); });
  const notes = autoGrow(h('textarea', { rows: 3, placeholder: 'لوکیشن، وسایل لازم، لباس، موزیک، نکته‌های ضبط…' }, s.notes));
  notes.addEventListener('input', () => { s.notes = notes.value; touch(); });
  app.append(field('عنوان', title), field('مشتری', client),
    field('وضعیت', chipRow(C.STATUS.map(x => [x.k, x.label]), () => s.status, v => { s.status = v; })),
    field('نوع', chipRow(C.KINDS.map(k => [k, k]), () => s.kind, v => { s.kind = v; })),
    field('موعد تحویل / انتشار', datePicker(s.due, v => { s.due = v; touch(); })),
    field('ایده', logline), field('یادداشت‌های ضبط', notes));
  const st = C.stats(s.blocks);
  app.append(h('div', { class: 'card' },
    h('div', { class: 'kv' }, h('span', null, 'صحنه'), h('b', null, C.fa(st.scenes))),
    h('div', { class: 'kv' }, h('span', null, 'شخصیت'), h('b', null, C.fa(st.characters))),
    h('div', { class: 'kv' }, h('span', null, 'دیالوگ'), h('b', null, C.fa(st.dialogues))),
    h('div', { class: 'kv' }, h('span', null, 'کلمه'), h('b', null, C.fa(st.words))),
    h('div', { class: 'kv' }, h('span', null, 'زمان تقریبی خواندن متن'), h('b', null, readTime(s.blocks))),
    h('div', { class: 'kv' }, h('span', null, 'آخرین تغییر'), h('b', null, C.relTime(s.updated)))));
}
// گفتار فارسی حدود ۱۳۰ کلمه در دقیقه؛ فقط دیالوگ و متن‌های گفتنی حساب می‌شوند
function readTime(blocks) {
  const w = blocks.filter(b => b.t === 'dlg').reduce((a, b) => a + C.words(b.x), 0);
  const sec = Math.round(w / 130 * 60);
  if (!sec) return '—';
  return sec < 60 ? C.fa(sec) + ' ثانیه' : C.fa(Math.floor(sec / 60)) + ' دقیقه' + (sec % 60 ? ' و ' + C.fa(sec % 60) + ' ثانیه' : '');
}
function datePicker(val, onChange) {
  const t = C.parseJ(C.todayJ()), v = C.parseJ(val);
  const wrap = h('div', { class: 'row2' });
  const d = h('select'), m = h('select'), y = h('select');
  d.append(h('option', { value: '' }, 'روز')); m.append(h('option', { value: '' }, 'ماه')); y.append(h('option', { value: '' }, 'سال'));
  for (let i = 1; i <= 31; i++) d.append(h('option', { value: i }, C.fa(i)));
  C.MONTHS.forEach((n, i) => m.append(h('option', { value: i + 1 }, n)));
  for (let i = t.jy - 1; i <= t.jy + 2; i++) y.append(h('option', { value: i }, C.fa(i)));
  if (v) { d.value = v.jd; m.value = v.jm; y.value = v.jy; }
  const lab = h('div', { class: 'count', style: { textAlign: 'right' } });
  const ch = () => {
    if (d.value && m.value && !y.value) y.value = t.jy;
    if (d.value && m.value && y.value) {
      const max = C.monthLen(+y.value, +m.value); if (+d.value > max) d.value = max;
      const s = y.value + '-' + String(m.value).padStart(2, '0') + '-' + String(d.value).padStart(2, '0');
      onChange(s); lab.textContent = C.dueLabel(s);
    } else if (!d.value && !m.value) { onChange(''); lab.textContent = ''; }
  };
  [d, m, y].forEach(x => x.addEventListener('change', ch));
  if (v) lab.textContent = C.dueLabel(val);
  const quick = h('div', { class: 'chips', style: { marginTop: '6px' } },
    [['امروز', 0], ['فردا', 1], ['۳ روز دیگر', 3], ['هفته‌ی بعد', 7]].map(([l, n]) => h('button', { class: 'chip', onclick: () => {
      const jd = C.d2j(C.j2d(t.jy, t.jm, t.jd) + n); y.value = jd.jy; m.value = jd.jm; d.value = jd.jd; ch();
    } }, l)),
    h('button', { class: 'chip', onclick: () => { d.value = m.value = y.value = ''; ch(); } }, 'بدون موعد'));
  wrap.append(d, m, y);
  return h('div', null, wrap, quick, lab);
}

/* ---------- منوی سناریو ---------- */
function editorMenu() {
  commit();
  sheet(cur.title, (b, close) => {
    b.append(menu([
      ['📄', 'خروجی PDF', () => { close(); exportPdf(); }],
      ['📝', 'خروجی متنی (ارسال در تلگرام و…)', () => { close(); exportText(); }],
      ['👥', 'شخصیت‌ها', () => { close(); charsSheet(); }],
      ['🔠', 'اندازه‌ی نوشته', () => { close(); fontSheet(); }],
      ['⧉', 'کپی گرفتن از این سناریو', () => { close(); duplicate(); }],
      ['🗑', 'حذف سناریو', () => { close(); deleteScript(); }, 'red'],
    ]));
    b.append(h('div', { class: 'mut sm' }, h('b', null, 'راهنما: '),
      'با Enter خط بعدی خودش نوع درست را می‌گیرد (شخصیت ← دیالوگ ← شخصیت). روی خط خالی Enter بزنی، نوعش عوض می‌شود. «(» در اول دیالوگ، آن را حالت می‌کند. نوع هر خط را با دکمه‌های پایین هم می‌شود عوض کرد.'));
  });
}
function fontSheet() {
  sheet('اندازه‌ی نوشته', (b) => {
    const lab = h('b', { class: 'num' });
    const set = d => { S.settings.fs = Math.min(26, Math.max(13, (S.settings.fs || 17) + d)); save(); document.documentElement.style.setProperty('--fs', S.settings.fs + 'px'); lab.textContent = C.fa(S.settings.fs); };
    set(0);
    b.append(h('div', { class: 'btns', style: { alignItems: 'center' } }, h('button', { class: 'btn sec', onclick: () => set(-1) }, 'کوچک‌تر'), lab, h('button', { class: 'btn sec', onclick: () => set(1) }, 'بزرگ‌تر')));
  });
}
function duplicate() {
  const s = C.cleanScript(JSON.parse(JSON.stringify(cur)));
  s.id = C.uid(); s.title = cur.title + ' (کپی)'; s.created = s.updated = Date.now(); s.status = 'write';
  S.scripts.push(s); save(); go('#/s/' + s.id); toast('کپی ساخته شد');
}
function deleteScript() {
  const s = cur, i = S.scripts.indexOf(s);
  S.scripts.splice(i, 1); save();
  go(s.clientId ? '#/c/' + s.clientId : '#/');
  toast('«' + s.title + '» حذف شد', () => { S.scripts.splice(i, 0, s); save(); route(); });
}

/* ---------- ویرایشگر ---------- */
function mkBlock(t, x) {
  const d = document.createElement('div');
  setBlock(d, t, x);
  return d;
}
function setBlock(d, t, x) {
  d.className = 'b ' + t + (d.classList.contains('cur') ? ' cur' : '');
  d.dataset.t = t; d.dataset.ph = TYPE[t].ph;
  if (x != null) { d.textContent = x; if (!x) d.append(document.createElement('br')); }
  d.classList.toggle('e', !d.textContent);
}
const bText = b => b.textContent;
const blockOf = n => { while (n && n.parentNode !== ed) n = n.parentNode; return n && n.nodeType === 1 ? n : null; };
function caret() {
  const sel = getSelection(); if (!sel.rangeCount) return null;
  const r = sel.getRangeAt(0);
  if (!ed.contains(r.startContainer)) return null;
  let b = r.startContainer === ed ? ed.children[Math.min(r.startOffset, ed.children.length - 1)] : blockOf(r.startContainer);
  if (!b) return null;
  let off = 0;
  if (r.startContainer !== ed) { const pre = document.createRange(); pre.selectNodeContents(b); pre.setEnd(r.startContainer, r.startOffset); off = pre.toString().length; }
  return { b, off, collapsed: r.collapsed, range: r };
}
function setCaret(b, off) {
  const sel = getSelection(), r = document.createRange();
  let n = 0, done = false;
  const walk = node => {
    for (const ch of node.childNodes) {
      if (done) return;
      if (ch.nodeType === 3) { if (n + ch.length >= off) { r.setStart(ch, off - n); done = true; return; } n += ch.length; }
      else walk(ch);
    }
  };
  walk(b);
  if (!done) r.setStart(b, b.lastChild && b.lastChild.nodeName === 'BR' ? 0 : b.childNodes.length);
  r.collapse(true); sel.removeAllRanges(); sel.addRange(r);
  onSel();
}
const readBlocks = () => [...ed.children].map(d => ({ t: d.dataset.t || 'action', x: bText(d) }));
function caretPos() { const c = caret(); return c ? { i: [...ed.children].indexOf(c.b), off: c.off } : { i: ed.children.length - 1, off: 0 }; }

function buildEditor(app) {
  ed = h('div', { id: 'ed', contenteditable: 'true', dir: 'rtl', spellcheck: 'false', autocorrect: 'off', autocapitalize: 'off', role: 'textbox', 'aria-multiline': 'true' });
  cur.blocks.forEach(b => ed.append(mkBlock(b.t, b.x)));
  app.append(ed);
  tb = h('div', { id: 'tb' }, h('div', { class: 'sug' }), h('div', { class: 'types' }, C.TYPES.map(x => h('button', { 'data-t': x.t }, x.label))));
  document.body.append(tb);
  // دکمه‌ها نباید صفحه‌کلید را ببندند
  tb.addEventListener('pointerdown', e => { if (e.target.closest('button')) e.preventDefault(); });
  tb.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
  tb.querySelector('.types').addEventListener('click', e => { const bt = e.target.closest('button'); if (bt) changeType(bt.dataset.t); });
  tb.querySelector('.sug').addEventListener('click', e => { const bt = e.target.closest('button'); if (bt) pickSuggestion(bt.dataset.v); });

  ed.addEventListener('beforeinput', onBeforeInput);
  ed.addEventListener('input', onInput);
  ed.addEventListener('paste', onPaste);
  ed.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    if (e.key === 'Tab') { e.preventDefault(); const c = caret(); if (c) changeType(cycle(c.b.dataset.t, e.shiftKey)); }
  });
  ed.addEventListener('blur', () => { commit(); setTimeout(onSel, 50); });
  const sc = () => onSel();
  document.addEventListener('selectionchange', sc);
  const vv = window.visualViewport;
  const place = () => placeBar();
  if (vv) { vv.addEventListener('resize', place); vv.addEventListener('scroll', place); }
  window.addEventListener('scroll', place, { passive: true });
  edCleanup = [() => document.removeEventListener('selectionchange', sc), () => { if (vv) { vv.removeEventListener('resize', place); vv.removeEventListener('scroll', place); } window.removeEventListener('scroll', place); }];
  pushHist(true);
  updButtons();
  placeBar();
  onSel();
  // سناریوی تازه: مستقیم برو سر نوشتن
  if (cur.blocks.length === 1 && !cur.blocks[0].x) setTimeout(() => { ed.focus(); setCaret(ed.firstChild, 0); }, 300);
}
function leaveEditor() {
  if (!ed) return;
  commit();
  edCleanup.forEach(f => f()); edCleanup = [];
  if (tb) tb.remove();
  ed = null; tb = null;
}
const ORDER = C.TYPES.map(x => x.t);
const cycle = (t, rev) => ORDER[(ORDER.indexOf(t) + (rev ? ORDER.length - 1 : 1)) % ORDER.length];

function placeBar() {
  if (!tb) return;
  const vv = window.visualViewport;
  let off = 0;
  if (vv) off = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
  tb.style.transform = off ? 'translateY(' + (-off) + 'px)' : '';
  tb.classList.toggle('kb', off > 80);
}
function keepCaretVisible() {
  const c = caret(); if (!c || !tb) return;
  let rect = c.range.getBoundingClientRect();
  if (!rect || (!rect.top && !rect.bottom)) rect = c.b.getBoundingClientRect();
  const vv = window.visualViewport;
  const visBottom = (vv ? vv.height + vv.offsetTop : window.innerHeight) - (vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0);
  const tbTop = tb.getBoundingClientRect().top;
  const limit = Math.min(visBottom, tbTop) - 12;
  if (rect.bottom > limit) window.scrollBy(0, rect.bottom - limit);
  const barH = $('.bar') ? $('.bar').getBoundingClientRect().bottom : 0;
  if (rect.top < barH + 6) window.scrollBy(0, rect.top - barH - 6);
}

let curB = null;
function onSel() {
  if (!ed || !tb) return;
  const c = document.activeElement === ed ? caret() : null;
  const b = c ? c.b : null;
  if (curB !== b) { if (curB) curB.classList.remove('cur'); if (b) b.classList.add('cur'); curB = b; }
  const t = b ? b.dataset.t : null;
  tb.querySelectorAll('.types button').forEach(x => x.classList.toggle('on', x.dataset.t === t));
  const sug = tb.querySelector('.sug');
  const list = b ? C.suggest(readBlocks(), [...ed.children].indexOf(b), t, bText(b)) : [];
  const key = list.map(x => x.value).join('|');
  if (sug.dataset.k !== key) {
    sug.dataset.k = key; sug.innerHTML = '';
    list.forEach(x => sug.append(h('button', { 'data-v': x.value }, x.label)));
  }
  requestAnimationFrame(keepCaretVisible);
}

function onBeforeInput(e) {
  const it = e.inputType;
  if (it === 'historyUndo') { e.preventDefault(); undo(); return; }
  if (it === 'historyRedo') { e.preventDefault(); redo(); return; }
  if (it.startsWith('format')) { e.preventDefault(); return; }
  if (it === 'insertParagraph' || it === 'insertLineBreak') { e.preventDefault(); enter(); return; }
  const c = caret(); if (!c) return;
  if (it === 'deleteContentBackward' && c.collapsed) {
    const t = c.b.dataset.t, x = bText(c.b);
    if (c.off === 0 || (t === 'paren' && !x.replace(/[()\s]/g, ''))) { e.preventDefault(); backspace(c); }
    return;
  }
  if (it === 'insertText' && e.data === '(' && c.collapsed && !bText(c.b) && ['dlg', 'action', 'char'].includes(c.b.dataset.t)) {
    e.preventDefault(); changeType('paren');
  }
}
function onInput() {
  normalize();
  const c = caret();
  if (c) c.b.classList.toggle('e', !bText(c.b));
  markDirty();
  onSel();
}
function normalize() {
  let fixed = false;
  for (const n of [...ed.childNodes]) {
    if (n.nodeType === 3) { if (n.textContent.trim()) { const b = mkBlock('action', n.textContent); n.replaceWith(b); fixed = b; } else n.remove(); continue; }
    if (n.nodeType !== 1) { n.remove(); continue; }
    if (!n.classList.contains('b') || !n.dataset.t || !TYPE[n.dataset.t]) {
      if (n.nodeName === 'BR' && ed.childNodes.length > 1) { n.remove(); continue; }
      const b = mkBlock(n.dataset && TYPE[n.dataset.t] ? n.dataset.t : 'action', n.textContent); n.replaceWith(b); fixed = b; continue;
    }
    // داخل هر خط فقط متن ساده بماند (iOS گاهی span یا div اضافه می‌کند)
    const bad = [...n.childNodes].some((ch, i, a) => ch.nodeType === 1 && !(ch.nodeName === 'BR' && i === a.length - 1));
    if (bad) {
      const c = caret(), off = c && c.b === n ? c.off : null;
      setBlock(n, n.dataset.t, n.textContent);
      if (off != null) setCaret(n, off);
    }
  }
  if (!ed.children.length) { const b = mkBlock('scene', ''); ed.append(b); setCaret(b, 0); }
  else if (fixed) setCaret(fixed, bText(fixed).length);
}
function enter() {
  flushHist();
  let c = caret(); if (!c) return;
  if (!c.collapsed) {
    const endB = blockOf(c.range.endContainer);
    getSelection().deleteFromDocument();
    normalize();
    if (endB && endB !== c.b && endB.isConnected) { setBlock(endB, endB.dataset.t, null); setCaret(endB, 0); change(true); return; }
    c = caret(); if (!c) return;
  }
  const b = c.b, t = b.dataset.t, text = bText(b);
  const empty = !text.trim() || (t === 'paren' && !text.replace(/[()\s]/g, ''));
  if (empty) { changeType(C.emptyEnterType(t)); return; }
  let before = text.slice(0, c.off), after = text.slice(c.off);
  if (t === 'paren' && after.trim() === ')') { before += ')'; after = ''; }
  const t1 = after ? t : C.detectType(t, before);
  setBlock(b, t1, before);
  const nt = after ? t : C.nextType(t1);
  const nb = mkBlock(nt, nt === 'paren' && !after ? '()' : after);
  b.after(nb);
  setCaret(nb, nt === 'paren' && !after ? 1 : 0);
  change(true);
}
function backspace(c) {
  flushHist();
  const b = c.b, prev = b.previousElementSibling, t = b.dataset.t;
  const empty = !bText(b) || (t === 'paren' && !bText(b).replace(/[()\s]/g, ''));
  if (empty) {
    if (!prev) { if (t !== 'action' && t !== 'scene') { setBlock(b, 'action', ''); setCaret(b, 0); change(true); } return; }
    b.remove(); setCaret(prev, bText(prev).length); change(true); return;
  }
  if (!prev) return;
  if (!bText(prev)) { prev.remove(); setCaret(b, 0); change(true); return; }
  const pl = bText(prev).length;
  setBlock(prev, prev.dataset.t, bText(prev) + bText(b));
  b.remove(); setCaret(prev, pl); change(true);
}
function changeType(t) {
  if (!ed) return;
  let c = document.activeElement === ed ? caret() : null;
  if (!c) { // ویرایشگر فوکوس ندارد: یک خط تازه از این نوع در آخر اضافه کن
    let last = ed.lastElementChild;
    if (!last || bText(last)) { last = mkBlock(t, t === 'paren' ? '()' : ''); ed.append(last); }
    else setBlock(last, t, t === 'paren' ? '()' : '');
    ed.focus(); setCaret(last, t === 'paren' ? 1 : 0); change(true); last.scrollIntoView({ block: 'center' }); return;
  }
  const b = c.b, from = b.dataset.t; if (from === t) return;
  flushHist();
  const x0 = bText(b), x = x0 ? C.convertText(from, t, x0) : (t === 'paren' ? '()' : '');
  setBlock(b, t, x);
  let off = Math.min(c.off, x.length);
  if (t === 'paren') off = Math.max(1, Math.min(x.length - 1, from === 'paren' ? off : off + 1));
  else if (from === 'paren') off = Math.max(0, Math.min(x.length, off - 1));
  setCaret(b, off);
  change(true);
}
function pickSuggestion(v) {
  const c = caret(); if (!c) return;
  flushHist();
  const b = c.b, t = b.dataset.t;
  setBlock(b, t, v); setCaret(b, v.length);
  change(true);
  // انتخاب نام شخصیت یا زمانِ صحنه یعنی این خط تمام شده: برو خط بعد
  const lastSceneTime = t === 'scene' && v.split(/\s*[-–—]\s*/).length >= 3 && !/[-–—]\s*$/.test(v);
  if (t === 'char' || t === 'trans' || lastSceneTime) enter();
}
function onPaste(e) {
  e.preventDefault();
  const text = (e.clipboardData || window.clipboardData).getData('text/plain').replace(/\r/g, '');
  if (!text || !caret()) return;
  flushHist();
  if (!caret().collapsed) { getSelection().deleteFromDocument(); normalize(); }
  const c = caret(); if (!c) return;
  const lines = text.split('\n').map(s => s.replace(/\t/g, ' ').trim());
  while (lines.length > 1 && !lines[lines.length - 1]) lines.pop();
  const b = c.b, x = bText(b), before = x.slice(0, c.off), after = x.slice(c.off);
  if (lines.length === 1) { setBlock(b, b.dataset.t, before + lines[0] + after); setCaret(b, (before + lines[0]).length); change(true); return; }
  setBlock(b, b.dataset.t, before + lines[0]);
  let last = b;
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i] && i < lines.length - 1) continue;
    const nb = mkBlock(C.detectType('action', lines[i]), lines[i]);
    last.after(nb); last = nb;
  }
  const endOff = bText(last).length;
  setBlock(last, last.dataset.t, bText(last) + after);
  setCaret(last, endOff);
  change(true);
}

/* ذخیره و تاریخچه‌ی واگرد */
let snapPending = false;
function markDirty() {
  dirty = true;
  clearTimeout(saveT); saveT = setTimeout(commit, 500);
  clearTimeout(snapT); snapPending = true; snapT = setTimeout(() => { snapPending = false; pushHist(); }, 700);
}
// قبل از هر تغییر ساختاری، تایپ‌های اخیر را در تاریخچه ثبت کن تا واگرد آن‌ها را گم نکند
function flushHist() { if (snapPending) { clearTimeout(snapT); snapPending = false; pushHist(); } }
function change(structural) { markDirty(); if (structural) { clearTimeout(snapT); snapPending = false; pushHist(); } onSel(); }
function commit() {
  clearTimeout(saveT);
  if (!dirty || !ed || !cur) return;
  dirty = false;
  cur.blocks = readBlocks(); cur.updated = Date.now();
  save();
}
function pushHist(initial) {
  if (!ed) return;
  const json = JSON.stringify(readBlocks());
  if (hi >= 0 && hist[hi].json === json) { hist[hi].pos = caretPos(); return; }
  hist = hist.slice(0, hi + 1); hist.push({ json, pos: initial ? { i: 0, off: 0 } : caretPos() });
  if (hist.length > 300) hist.shift();
  hi = hist.length - 1;
  updButtons();
}
function restore(st) {
  const bs = JSON.parse(st.json);
  ed.innerHTML = ''; curB = null;
  bs.forEach(b => ed.append(mkBlock(b.t, b.x)));
  const b = ed.children[Math.min(st.pos.i, ed.children.length - 1)];
  ed.focus(); setCaret(b, Math.min(st.pos.off, bText(b).length));
  dirty = true; commit(); updButtons(); onSel();
}
function undo() { if (!ed) return; clearTimeout(snapT); snapPending = false; pushHist(); if (hi <= 0) return; hi--; restore(hist[hi]); }
function redo() { if (!ed || hi >= hist.length - 1) return; hi++; restore(hist[hi]); }
function updButtons() { const u = $('#undoB'), r = $('#redoB'); if (u) u.disabled = hi <= 0; if (r) r.disabled = hi >= hist.length - 1; }

/* ---------- فهرست صحنه‌ها و جستجو ---------- */
function scenesSheet() {
  commit();
  sheet('صحنه‌ها', (b, close) => {
    const q = h('input', { type: 'search', placeholder: 'جستجو در متن سناریو…' });
    const box = h('div');
    const jump = i => { close(); setTimeout(() => { const el = ed && ed.children[i]; if (!el) return; ed.focus(); setCaret(el, 0); el.scrollIntoView({ block: 'center' }); }, 230); };
    const draw = () => {
      box.innerHTML = '';
      const t = q.value.trim();
      if (t) {
        const hits = cur.blocks.map((bl, i) => ({ bl, i })).filter(x => x.bl.x.includes(t)).slice(0, 80);
        box.append(h('div', { class: 'card list' }, hits.length ? hits.map(x => h('div', { class: 'it', onclick: () => jump(x.i) }, h('div', { class: 'm' }, h('b', null, x.bl.x), h('div', { class: 'sub' }, TYPE[x.bl.t].label.replace(/[()]/g, '')))))
          : h('div', { class: 'empty' }, 'پیدا نشد.')));
        return;
      }
      const sc = C.scenes(cur.blocks);
      box.append(sc.length ? h('div', { class: 'card list' }, sc.map(x => h('div', { class: 'it', onclick: () => jump(x.i) },
        h('b', { style: { color: 'var(--acc)', minWidth: '24px' } }, C.fa(x.n)),
        h('div', { class: 'm' }, h('b', null, x.text || 'صحنه‌ی بی‌عنوان'), x.first ? h('div', { class: 'sub' }, x.first.length > 80 ? x.first.slice(0, 80).replace(/\s+\S*$/, '') + '…' : x.first) : null))))
        : h('div', { class: 'empty' }, 'هنوز صحنه‌ای نیست. با دکمه‌ی «صحنه» یکی بساز.'));
    };
    q.addEventListener('input', draw);
    b.append(h('div', { style: { marginBottom: '10px' } }, q), box);
    draw();
  });
}
function charsSheet() {
  commit();
  sheet('شخصیت‌ها', (b, close) => {
    const list = C.characters(cur.blocks);
    if (!list.length) { b.append(h('div', { class: 'empty' }, 'هنوز شخصیتی نیست.')); return; }
    b.append(h('div', { class: 'card list' }, list.map(ch => h('div', { class: 'it', onclick: () => {
      close();
      sheet('تغییر نام «' + ch.name + '»', (b2, close2) => {
        const i = h('input', { value: ch.name });
        b2.append(field('نام تازه (در همه‌ی سناریو عوض می‌شود)', i), h('button', { class: 'btn', onclick: () => {
          const n = C.renameCharacter(cur.blocks, ch.name, i.value);
          cur.updated = Date.now(); save(); close2(); drawEditorPage(); toast(C.fa(n) + ' جا عوض شد');
        } }, 'تغییر نام'));
      });
    } }, h('div', { class: 'm' }, h('b', null, ch.name), h('div', { class: 'sub' }, C.fa(ch.count) + ' دیالوگ · در ' + C.fa(ch.scenes) + ' صحنه')), h('span', { class: 'chev' }, '✎')))));
  });
}

/* ================= خروجی‌ها ================= */
const fileName = (s, ext) => (s.title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'سناریو') + '.' + ext;
async function shareFile(blob, name) {
  const f = new File([blob], name, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [f] })) {
    try { await navigator.share({ files: [f] }); return true; }
    catch (e) { if (e && e.name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
function exportText() {
  commit();
  shareFile(new Blob([C.toText(cur)], { type: 'text/plain;charset=utf-8' }), fileName(cur, 'txt'));
}
function doBackup() {
  const d = new Date(), stamp = C.todayJ().replace(/-/g, '');
  const blob = new Blob([JSON.stringify({ app: 'screenplay', at: d.toISOString(), ...S })], { type: 'application/json' });
  shareFile(blob, 'پشتیبان-سناریو-' + stamp + '.json').then(ok => { if (ok) { S.settings.lastBackup = Date.now(); save(); if (!location.hash || location.hash === '#/') route(); } });
}
function doRestore() {
  const inp = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' } });
  inp.addEventListener('change', async () => {
    const f = inp.files[0]; inp.remove(); if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      const r = C.mergeBackup(S, data);
      save(); route();
      toast(C.fa(r.added) + ' سناریوی تازه و ' + C.fa(r.updated) + ' به‌روزرسانی شد');
    } catch (e) { toast('این فایل پشتیبان سالم نیست.'); }
  });
  document.body.append(inp); inp.click();
}

async function exportPdf() {
  commit();
  const s = cur;
  sheet('خروجی PDF', async (b, close) => {
    const msg = h('div', null, 'در حال ساخت صفحه‌ها…'), bar = h('i'), prog = h('div', { class: 'prog' }, bar);
    b.append(msg, prog);
    try {
      const bytes = await renderPdf(s, (i, n) => { bar.style.width = Math.round(i / n * 100) + '%'; msg.textContent = 'صفحه‌ی ' + C.fa(i) + ' از ' + C.fa(n); });
      const blob = new Blob([bytes], { type: 'application/pdf' });
      msg.textContent = 'آماده شد (' + C.fa((blob.size / 1024 / 1024).toFixed(1)) + ' مگابایت).';
      prog.remove();
      // ساخت PDF چند ثانیه طول می‌کشد؛ iOS اشتراک‌گذاری را فقط با یک لمس تازه اجازه می‌دهد
      b.append(h('div', { style: { height: '12px' } }), h('button', { class: 'btn', onclick: async () => { if (await shareFile(blob, fileName(s, 'pdf'))) close(); } }, 'ذخیره یا ارسال PDF'));
    } catch (e) { msg.textContent = 'ساخت PDF نشد: ' + (e && e.message || e); prog.remove(); }
  });
}
async function renderPdf(s, onProg) {
  try { await Promise.all([document.fonts.load('24px Vazirmatn'), document.fonts.load('bold 24px Vazirmatn')]); } catch (e) { /* با فونت سیستم */ }
  const g = C.GEOM, K = 2; // هر پوینت = ۲ پیکسل (حدود ۱۴۴ نقطه در اینچ)
  const cv = document.createElement('canvas'); cv.width = Math.round(g.W * K); cv.height = Math.round(g.H * K);
  const ctx = cv.getContext('2d');
  const font = (bold, pt) => (bold ? 'bold ' : '') + (pt * K) + 'px Vazirmatn, Tahoma, sans-serif';
  const measure = (t, bold) => { ctx.font = font(bold, g.fs); return ctx.measureText(t).width / K; };
  const { pages } = C.layout(s.blocks, measure);
  const total = pages.length + 1 + ((s.caption + s.tags).trim() ? 1 : 0);
  const imgs = [];
  const blank = () => { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.fillStyle = '#111'; ctx.direction = 'rtl'; ctx.textBaseline = 'alphabetic'; };
  const text = (t, x, y, align, bold, pt) => { ctx.font = font(bold, pt || g.fs); ctx.textAlign = align; ctx.fillText(t, x * K, y * K); };
  const grab = async () => {
    const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.85));
    imgs.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), w: cv.width, h: cv.height });
    onProg(imgs.length, total);
    await new Promise(r => setTimeout(r, 0));
  };
  // صفحه‌ی عنوان
  blank();
  const c = getClient(s.clientId), cx = g.W / 2;
  let y = g.H * 0.36;
  const titleLines = C.wrap(s.title, g.W - 140, t => { ctx.font = font(true, 24); return ctx.measureText(t).width / K; });
  titleLines.forEach(l => { text(l, cx, y, 'center', true, 24); y += 38; });
  y += 6;
  if (c) { text(c.name, cx, y, 'center', false, 14); y += 26; }
  text(s.kind, cx, y, 'center', false, 12); y += 40;
  const author = S.settings.author || s.author;
  if (author) { text('نوشته‌ی', cx, y, 'center', false, 12); y += 22; text(author, cx, y, 'center', true, 14); y += 40; }
  if (s.logline.trim()) {
    ctx.fillStyle = '#444';
    C.wrap(s.logline.trim(), g.W - 200, t => measure(t, false)).slice(0, 8).forEach(l => { text(l, cx, y, 'center', false, 12); y += 21; });
    ctx.fillStyle = '#111';
  }
  ctx.fillStyle = '#666';
  const tj = C.parseJ(C.todayJ());
  text(C.fa(tj.jd) + ' ' + C.MONTHS[tj.jm - 1] + ' ' + C.fa(tj.jy), g.left, g.H - g.bottom, 'left', false, 11);
  if (s.due) text('موعد: ' + C.fmtJ(s.due), g.W - g.right, g.H - g.bottom, 'right', false, 11);
  await grab();
  // صفحه‌های متن
  for (let p = 0; p < pages.length; p++) {
    blank();
    ctx.fillStyle = '#888';
    text(C.fa(p + 1) + '.', g.left, g.top - 30, 'left', false, 10);
    text(s.title, g.W - g.right, g.top - 30, 'right', false, 10);
    for (const ln of pages[p]) {
      const base = ln.y + g.lh * 0.72;
      if (ln.t === 'ost') { ctx.fillStyle = '#fbf3d5'; ctx.fillRect(ln.x * K, (ln.y + 1) * K, ln.w * K, (g.lh - 1) * K); }
      if (ln.t === 'scene') { ctx.fillStyle = '#efeaf8'; ctx.fillRect((ln.x - 4) * K, (ln.y + 1) * K, (ln.w + 8) * K, (g.lh - 1) * K); }
      ctx.fillStyle = '#111';
      const x = ln.align === 'right' ? ln.x + ln.w : ln.align === 'left' ? ln.x : ln.x + ln.w / 2;
      text(ln.text, x, base, ln.align, ln.bold);
      if (ln.num) { ctx.fillStyle = '#6d28d9'; text(C.fa(ln.num) + '.', g.W - g.right + 12, base, 'left', true); }
    }
    await grab();
  }
  // کپشن و هشتگ‌ها در صفحه‌ی آخر (برای فرستادن به مشتری جهت تأیید)
  const capText = [s.caption.trim(), s.tags.trim()].filter(Boolean).join('\n\n');
  if (capText) {
    const capBlocks = capText.split('\n').map(x => ({ t: 'action', x }));
    const lines = [];
    capBlocks.forEach(bl => { const w = C.wrap(bl.x || ' ', g.W - g.right - g.left, t => measure(t, false)); lines.push(...(bl.x.trim() ? w : [''])); });
    const per = Math.floor((g.H - g.top - g.bottom) / g.lh) - 2;
    for (let i = 0; i < lines.length; i += per) {
      blank();
      ctx.fillStyle = '#6d28d9'; text('کپشن', g.W - g.right, g.top + g.lh * 0.72, 'right', true, 14);
      ctx.fillStyle = '#111';
      lines.slice(i, i + per).forEach((l, k) => text(l, g.W - g.right, g.top + (k + 2) * g.lh + g.lh * 0.72, 'right', false));
      await grab();
    }
  }
  return C.buildPdf(imgs, g.W, g.H);
}

/* ================= شروع ================= */
S = load();
if (!localStorage.getItem(KEY)) save();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
document.addEventListener('visibilitychange', () => { if (document.hidden) commit(); });
window.addEventListener('pagehide', commit);
route();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
