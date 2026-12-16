'use strict';
/* Accounting — رابط برنامه. داده‌ها فقط روی همین دستگاه می‌مانند. */
const C = window.Core;
const $ = s => document.querySelector(s);
const KEY = 'accounting_v1';
let S, tab = 'home', repYM = C.ym(C.todayISO()), search = '';
let custF = ''; // فیلتر سریع مشتری‌ها
const RF = { q: '', type: '', all: false, n: 40 }; // جستجو و فیلتر ثبت‌ها در گزارش
const today = () => C.todayISO();

/* ---------- ذخیره‌سازی ---------- */
function load() {
  try { const r = localStorage.getItem(KEY); if (r) return C.migrate(JSON.parse(r)); } catch (e) { /* ignore */ }
  return C.newState();
}
function save(quiet) {
  const editedAt = S.settings.editedAt;
  if (!quiet) S.settings.editedAt = Date.now(); // برای یادآوری پشتیبان: آخرین تغییر
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; }
  catch (e) { S.settings.editedAt = editedAt; toast('ذخیره نشد! حافظه‌ی مرورگر پر است یا بسته شده.'); return false; }
}

/* ---------- ابزار ساخت صفحه ---------- */
const h = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  if (props) for (const k in props) {
    const v = props[k];
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const c of kids.flat(3)) { if (c == null || c === false) continue; e.append(c.nodeType ? c : document.createTextNode(c)); }
  return e;
};
const num = (n, cls) => h('span', { class: 'num ' + (cls || '') }, C.fmt(n));
let tt;
function toast(msg, undo, label, ms) {
  const el = $('#toast'); el.innerHTML = ''; el.append(h('span', null, msg));
  if (undo) el.append(h('button', { onclick: () => { undo(); el.classList.remove('on'); } }, label || 'برگشت'));
  el.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('on'), ms || (undo ? 7000 : 2600));
}
let openSheetSavers = [];
function sheet(title, build) {
  const body = h('div'); $('#toast').classList.remove('on');
  let closed = false, onClose = null;
  const vv = window.visualViewport;
  // وقتی کیبورد آیفون باز است، پنجره بالای کیبورد بماند
  const fit = () => { if (!vv) return; ov.style.top = vv.offsetTop + 'px'; ov.style.height = vv.height + 'px'; ov.style.bottom = 'auto'; };
  function close() {
    if (closed) return; closed = true;
    if (onClose) { onClose(); openSheetSavers = openSheetSavers.filter(f => f !== onClose); }
    ov.style.pointerEvents = 'none';
    if (vv) { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); }
    ov.classList.remove('open'); setTimeout(() => ov.remove(), 220);
  }
  const ov = h('div', { class: 'ov', onclick: e => { if (e.target === ov) close(); } },
    h('div', { class: 'sheet' }, h('div', { class: 'sh-head' }, h('b', null, title), h('button', { class: 'x', onclick: () => close() }, '✕')), body));
  $('#sheets').append(ov);
  // build می‌تواند تابعی برگرداند که موقع بسته شدن (به هر شکلی) یا رفتن برنامه به پس‌زمینه اجرا شود
  const r = build(body, close);
  if (typeof r === 'function') { onClose = r; openSheetSavers.push(r); }
  if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit(); }
  requestAnimationFrame(() => ov.classList.add('open'));
  return close;
}
const field = (label, ...kids) => h('div', { class: 'field' }, label ? h('label', null, label) : null, ...kids);
// خانه‌ی مبلغ: می‌شود حساب هم نوشت (۱۵۰+۸۰ یا ۲ میلیون و ۵۰۰ هزار)؛ جواب زیرش دیده می‌شود
function moneyField(label, init, on) {
  const inp = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'عدد یا حساب (مثلاً ۱۵۰+۸۰)، بعد واحد را بزن', value: init ? String(init) : '', autocomplete: 'off' });
  const lab = h('div', { class: 'amtlab' });
  const val = () => { const v = C.calc(inp.value); return isNaN(v) ? 0 : Math.round(v * 100) / 100; };
  const upd = quiet => {
    const raw = C.calc(inp.value), v = val(), ex = C.isExpr(inp.value);
    lab.style.color = isNaN(raw) ? 'var(--bad)' : '';
    lab.textContent = isNaN(raw) ? (inp.value.trim() ? 'حساب کامل نیست…' : '') : v ? (ex ? '= ' : '') + C.fmt(v) + ' تومان' + (v >= 1e6 ? ' (' + C.fmtShort(v) + ')' : '') : '';
    if (on && quiet !== true) on(v);
  };
  inp.addEventListener('input', () => upd());
  // دکمه‌ها مکان‌نما را از خانه نمی‌گیرند تا کیبورد بسته نشود
  const put = t => { const v = inp.value.replace(/\s+$/, ''); inp.value = v + t; inp.focus(); const n = inp.value.length; try { inp.setSelectionRange(n, n); } catch (e) { /* ignore */ } upd(); };
  const keep = e => e.preventDefault();
  const chips = h('div', { class: 'chips', style: 'flex-wrap:wrap' },
    [['هزار', ' هزار'], ['میلیون', ' میلیون'], ['میلیارد', ' میلیارد']].map(([n, t]) =>
      h('button', { type: 'button', class: 'chip', onmousedown: keep, onclick: () => { if (/[\d۰-۹٠-٩]\s*$/.test(inp.value)) put(t); } }, n)),
    [['+', ' + '], ['−', ' - '], ['×', ' × ']].map(([n, t]) =>
      h('button', { type: 'button', class: 'chip op', onmousedown: keep, onclick: () => { if (inp.value.trim()) put(t); } }, n)),
    h('button', { type: 'button', class: 'chip op', onmousedown: keep, onclick: () => { const v = inp.value.replace(/\s+$/, ''); inp.value = /(هزار|میلیون|میلیارد)$/.test(v) ? v.replace(/\s*(هزار|میلیون|میلیارد)$/, '') : v.slice(0, -1); inp.focus(); upd(); } }, '⌫'));
  upd(true);
  return { el: field(label, inp, chips, lab), get: val, set: v => { inp.value = v ? String(v) : ''; upd(); }, input: inp };
}
function dateField(label, iso) {
  const inp = h('input', { inputmode: 'numeric', value: C.fmtDate(iso || today()), autocomplete: 'off' });
  const lab = h('div', { class: 'amtlab' });
  const upd = () => { const d = C.parseDate(inp.value); lab.textContent = d ? C.fmtDateLong(d) : 'تاریخ درست نیست (مثلاً ۱۴۰۵/۰۹/۱۰)'; lab.style.color = d ? '' : 'var(--bad)'; };
  inp.addEventListener('input', upd); upd();
  return { el: field(label, inp, lab), get: () => C.parseDate(inp.value), set: v => { inp.value = C.fmtDate(v); upd(); } };
}
// تاریخ اختیاری (مثلاً قول پرداخت) با دکمه‌های سریع
function optDateField(label, iso) {
  const inp = h('input', { inputmode: 'numeric', value: iso ? C.fmtDate(iso) : '', placeholder: 'اختیاری، مثلاً ۱۴۰۵/۱۰/۱۵', autocomplete: 'off' });
  const lab = h('div', { class: 'amtlab' });
  const get = () => inp.value.trim() ? C.parseDate(inp.value) || false : null;
  const upd = () => { const d = get(); lab.textContent = d ? C.fmtDateLong(d) + ' (' + C.relDays(C.diffDays(today(), d)) + ')' : d === false ? 'تاریخ درست نیست (مثلاً ۱۴۰۵/۱۰/۱۵)' : ''; lab.style.color = d === false ? 'var(--bad)' : ''; };
  const set = v => { inp.value = v ? C.fmtDate(v) : ''; upd(); };
  inp.addEventListener('input', upd); upd();
  const chips = h('div', { class: 'chips', style: 'flex-wrap:wrap' },
    [['یک هفته', () => C.addDays(today(), 7)], ['دو هفته', () => C.addDays(today(), 14)], ['یک ماه', () => C.addMonths(today(), 1)], ['پاک', () => null]].map(([n, f]) =>
      h('button', { type: 'button', class: 'chip', onclick: () => set(f()) }, n)));
  return { el: field(label, inp, chips, lab), get };
}
function selectEl(opts, val) { return h('select', null, opts.map(o => h('option', { value: o.v, selected: o.v === val }, o.t))); }
function seg(opts, val, on) {
  let cur = val; const el = h('div', { class: 'seg' });
  const draw = () => { el.innerHTML = ''; opts.forEach(([v, t]) => el.append(h('button', { type: 'button', class: v === cur ? 'on' : '', onclick: () => { cur = v; draw(); if (on) on(v); } }, t))); };
  draw(); return { el, get: () => cur };
}
const textIn = (ph, val) => h('input', { type: 'text', placeholder: ph || '', value: val || '', autocomplete: 'off' });
const accOpts = () => S.accounts.map(a => ({ v: a.id, t: a.name }));
const defAcc = (kind, fb) => { const id = S.settings.lastAcc[kind] || fb; return S.accounts.some(a => a.id === id) ? id : S.accounts[0].id; };
const rememberAcc = (kind, id) => { S.settings.lastAcc[kind] = id; };
const accName = id => (S.accounts.find(a => a.id === id) || { name: '؟' }).name;
const custName = id => (S.customers.find(c => c.id === id) || {}).name || '';
const txCust = t => custName(t.cust) || t.cn || ''; // cn: اسم مشتری‌ای که حذف شده
const byName = (a, b) => a.name.localeCompare(b.name, 'fa');
const projectName = id => S.projects.find(p => p.id === id)?.name || '';
function projectSelect(id = '') {
  if (!S.projects.length) return null;
  const select = selectEl([{ v: '', t: 'بدون پروژه' }, ...S.projects.slice().sort(byName).map(p => ({ v: p.id, t: p.name }))], id);
  select.setAttribute('aria-label', 'پروژه');
  return select;
}
const projectField = select => select ? field('پروژه (اختیاری)', select) : '';
const purchaseProjectField = purchase => S.projects.length && purchase
  ? field('پروژهٔ خرید مرتبط', h('div', { class: 'sm' }, projectName(purchase.project) || 'بدون پروژه')) : '';
function custPick(pre, allowNone, label) {
  const sel = h('select', null,
    allowNone ? h('option', { value: '' }, 'فروش عادی (بدون حساب مشتری)') : h('option', { value: '' }, '— انتخاب مشتری —'),
    S.customers.slice().sort(byName).map(c => h('option', { value: c.id, selected: c.id === pre }, c.name)),
    h('option', { value: '__new' }, '+ مشتری جدید'));
  const nm = textIn('نام مشتری'), ph = h('input', { type: 'tel', placeholder: 'شماره تلفن (اختیاری)', inputmode: 'tel' });
  const nw = h('div', { class: 'sub', style: 'display:none;margin-top:8px' }, nm, h('div', { style: 'height:8px' }), ph);
  sel.addEventListener('change', () => { nw.style.display = sel.value === '__new' ? '' : 'none'; });
  return {
    el: field(label || 'مشتری', sel, nw),
    has: () => sel.value === '__new' ? !!nm.value.trim() : !!sel.value,
    get() {
      if (sel.value === '__new') { const c = { id: C.uid(), name: nm.value.trim(), phone: ph.value.trim(), note: '', limit: 0 }; S.customers.push(c); return c.id; }
      return sel.value;
    },
    onChange: f => sel.addEventListener('change', () => f(sel.value)),
  };
}
const myCats = () => S.cats.filter(c => c.scope !== 'shop'); // دسته‌های قدیمی مغازه دیگر نشان داده نمی‌شوند
const errBox = () => h('div', { class: 'err' });
const sleep0 = f => setTimeout(f, 0);

/* ---------- ثبت و حذف ---------- */
// ثبت تکراری: همان نوع، همان روز، همان مبلغ و همان مشتری/دسته/عنوان/پروژه
const txAmt = t => t.t === 'sale' || t.t === 'purchase' ? t.total : t.amount;
const sameTx = (a, b) => a.t === b.t && a.date === b.date && txAmt(a) === txAmt(b)
  && (a.cust || '') === (b.cust || '') && (a.cat || '') === (b.cat || '') && (a.title || '') === (b.title || '')
  && (a.debt || '') === (b.debt || '') && (a.from || '') === (b.from || '') && (a.project || '') === (b.project || '');
function addTx(t, msg) {
  t.id = t.id || C.uid(); t.date = t.date || today();
  if (t.t !== 'chq' && S.tx.some(x => sameTx(x, t))) {
    const i = txInfo(t);
    if (!confirm('«' + i.title + '» با مبلغ ' + C.fmt(txAmt(t)) + ' تومان در همین روز قبلاً ثبت شده.\nدوباره ثبت شود؟')) {
      // خرید: چک‌ها و بدهی‌ای که همراهش ساخته شده بود هم برداشته شود
      if (t.t === 'purchase') { S.cheques = S.cheques.filter(c => c.purchase !== t.id); S.debts = S.debts.filter(d => d.purchase !== t.id); }
      save(); render(); toast('ثبت نشد (تکراری بود)'); return;
    }
  }
  S.tx.push(t); save(); render();
  toast(msg || 'ثبت شد', () => deleteTx(t.id));
}
function deleteTx(id) {
  const t = S.tx.find(x => x.id === id); if (!t) return false;
  const previous = { tx: S.tx, cheques: S.cheques, debts: S.debts, billItems: S.billItems };
  if (t.t === 'purchase') {
    const chs = S.cheques.filter(c => c.purchase === id).map(c => c.id);
    S.tx = S.tx.filter(x => !(x.t === 'chq' && chs.includes(x.cheque)));
    S.cheques = S.cheques.filter(c => c.purchase !== id);
    const ds = S.debts.filter(d => d.purchase === id).map(d => d.id);
    S.tx = S.tx.filter(x => !(x.t === 'dpay' && (ds.includes(x.debt) || x.purchase === id)));
    S.debts = S.debts.filter(d => d.purchase !== id);
  }
  if (t.t === 'chq') S.cheques = S.cheques.map(c => c.id === t.cheque ? { ...c, status: 'pending' } : c);
  if (t.t === 'expense' && t.billItem) S.billItems = S.billItems.map(i => i.id === t.billItem ? { ...i, status: 'pending', amount: null } : i);
  S.tx = S.tx.filter(x => x.id !== id);
  if (!save()) { Object.assign(S, previous); return false; }
  render(); return true;
}

/* ---------- شرح هر ثبت ---------- */
function txInfo(t) {
  const cn = txCust(t);
  switch (t.t) {
    case 'sale': return { ic: '＋', title: (t.total > (t.paid || 0) ? 'نسیه' : 'فروش') + (cn ? ' به ' + cn : ''), sub: (t.total > (t.paid || 0) ? 'نسیه ' + C.fmtShort(t.total - (t.paid || 0)) + ' • ' : '') + (t.paid ? accName(t.acc) : '') + (t.channel && t.channel !== 'in' ? ' • ' + chanName(t.channel) : '') + (t.promise && t.total > (t.paid || 0) ? ' • قول: ' + C.fmtDateLong(t.promise) : ''), amt: t.total, sg: '+' };
    case 'cpay': return { ic: '⇣', title: 'دریافت از ' + cn, sub: accName(t.acc), amt: t.amount, sg: '+' };
    case 'return': return { ic: '↩', title: 'برگشت کالا' + (cn ? ' از ' + cn : ''), sub: t.mode === 'credit' ? 'از بدهی مشتری کم شد' : 'پرداخت از ' + accName(t.acc), amt: t.amount, sg: '-' };
    case 'copen': return { ic: '📒', title: 'مانده‌ی قبلی ' + cn, sub: '', amt: t.amount, sg: '0' };
    case 'income': return { ic: '＋', title: 'درآمد' + (t.title ? ': ' + t.title : ''), sub: accName(t.acc) + (t.note ? ' • ' + t.note : ''), amt: t.amount, sg: '+' };
    case 'expense': return { ic: '🧾', title: t.cat, sub: (t.scope === zigguratScope ? 'زیگورات • ' : '') + accName(t.acc) + (t.note ? ' • ' + t.note : ''), amt: t.amount, sg: '-' };
    case 'purchase': return { ic: '🛒', title: 'خرید: ' + (t.title || ''), sub: C.isZigguratPurchase(t) ? 'زیگورات • ' + supplierName(t.supplier)
      : (({ stock: 'کالای مغازه', personal: 'خرج', asset: 'دارایی' })[t.kind] || '') + (t.cash ? ' • نقد ' + C.fmtShort(t.cash) : ''), amt: t.total, sg: '-' };
    case 'chq': { const c = S.cheques.find(x => x.id === t.cheque); return { ic: '✔', title: 'چک پاس شد' + (c && c.to ? ' (' + c.to + ')' : ''), sub: accName(t.acc), amt: t.amount, sg: '-' }; }
    case 'dpay': {
      const purchase = t.purchase && S.tx.find(x => x.id === t.purchase);
      const d = S.debts.find(x => x.id === t.debt);
      return { ic: '✔', title: purchase ? 'پرداخت خرید زیگورات · ' + supplierName(purchase.supplier) : 'پرداخت بدهی' + (d ? ' ' + d.title : ''),
        sub: accName(t.acc), amt: t.amount, sg: '-' };
    }
    case 'transfer': return { ic: '⇄', title: 'انتقال', sub: accName(t.from) + ' ← ' + accName(t.to), amt: t.amount, sg: '0' };
    default: return { ic: '•', title: t.t, sub: '', amt: t.amount || 0, sg: '0' };
  }
}
const chanName = c => ({ in: 'حضوری', site: 'سایت', social: 'اینستاگرام/تلگرام/واتساپ' })[c] || '';

/* ---------- فرم‌ها ---------- */
function saleSheet(pre) {
  sheet('نسیه به مشتری', (b, close) => {
    const total = moneyField('مبلغ کل');
    let mode = 'none';
    const modeSeg = seg([['none', 'همه نسیه'], ['part', 'بخشی را داد']], mode, v => { mode = v; sync(); });
    const paid = moneyField('چقدر پرداخت کرد؟');
    const acc = selectEl(accOpts(), defAcc('sale', 'a_mellat'));
    const accF = field('پولی که داد به کدام حساب رفت؟', acc);
    const cp = custPick(pre, false, 'مشتری');
    const date = dateField('تاریخ'); const note = textIn('یادداشت (مثلاً چی برد)');
    const prom = optDateField('قول داده کی بدهد؟');
    const project = projectSelect();
    const err = errBox();
    function sync() { paid.el.style.display = mode === 'part' ? '' : 'none'; accF.style.display = mode === 'none' ? 'none' : ''; }
    b.append(total.el, field('پرداخت', modeSeg.el), paid.el, accF, cp.el, date.el, prom.el, field('یادداشت', note), projectField(project), err,
      h('button', {
        class: 'btn', onclick: () => {
          const tot = total.get(); const d = date.get(); err.textContent = '';
          if (!tot) { err.textContent = 'مبلغ را بنویس.'; return; }
          if (!d) { err.textContent = 'تاریخ درست نیست.'; return; }
          const p = mode === 'none' ? 0 : paid.get();
          if (mode === 'part' && (p <= 0 || p >= tot)) { err.textContent = 'مبلغی که داد باید کمتر از مبلغ کل و بیشتر از صفر باشد.'; return; }
          if (!cp.has()) { err.textContent = 'مشتری را انتخاب کن.'; return; }
          const pr = prom.get(); if (pr === false) { err.textContent = 'تاریخ قول درست نیست.'; return; }
          const cid = cp.get() || null;
          const c = S.customers.find(x => x.id === cid);
          if (c && c.limit > 0) { const R = C.compute(S, today()); const nb = (R.cust[c.id] ? R.cust[c.id].bal : 0) + tot - p; if (nb > c.limit && !confirm('با این فروش، بدهی ' + c.name + ' از سقف اعتبارش (' + C.fmtShort(c.limit) + ') بیشتر می‌شود. ثبت شود؟')) return; }
          rememberAcc('sale', acc.value); close();
          addTx({ t: 'sale', date: d, total: tot, paid: p, acc: acc.value, cust: cid, note: note.value.trim(), promise: pr || undefined, project: project?.value || undefined }, 'نسیه ' + C.fmtShort(tot - p) + ' برای ' + custName(cid) + ' ثبت شد');
        },
      }, 'ثبت نسیه'));
    sync();
  });
}
function cpaySheet(pre) {
  if (!S.customers.length) { toast('اول یک مشتری اضافه کن (تب مشتری‌ها).'); return; }
  sheet('دریافت پول از مشتری', (b, close) => {
    const cp = custPick(pre, false); const R = C.compute(S, today());
    const hint = h('div', { class: 'summary', style: 'display:none' });
    const amt = moneyField('مبلغی که داد');
    const acc = selectEl(accOpts(), defAcc('cpay', 'a_pos')); const date = dateField('تاریخ'); const err = errBox();
    const project = projectSelect();
    const showBal = id => { const c = R.cust[id]; hint.style.display = c ? '' : 'none'; if (c) hint.textContent = 'مانده‌ی فعلی: ' + C.fmt(c.bal) + ' تومان'; };
    cp.onChange(showBal); showBal(pre);
    b.append(cp.el, hint, amt.el, field('به کدام حساب رفت؟', acc), date.el, projectField(project), err, h('button', {
      class: 'btn', onclick: () => {
        if (!cp.has()) { err.textContent = 'مشتری را انتخاب کن.'; return; }
        const a = amt.get(), d = date.get(); if (!a) { err.textContent = 'مبلغ را بنویس.'; return; } if (!d) { err.textContent = 'تاریخ درست نیست.'; return; }
        rememberAcc('cpay', acc.value); const id = cp.get(); close();
        addTx({ t: 'cpay', date: d, amount: a, acc: acc.value, cust: id, project: project?.value || undefined }, C.fmtShort(a) + ' از ' + custName(id) + ' ثبت شد');
      },
    }, 'ثبت دریافت'));
  });
}
function incomeSheet() {
  sheet('ثبت درآمد', (b, close) => {
    const amt = moneyField('مبلغ');
    const title = textIn('از کجا؟ (مثلاً حقوق، اجاره، هدیه)');
    const acc = selectEl(accOpts(), defAcc('inc', 'a_mellat')); const date = dateField('تاریخ'); const note = textIn('یادداشت (اختیاری)'); const err = errBox();
    const project = projectSelect();
    b.append(amt.el, field('عنوان', title), field('به کدام حساب آمد؟', acc), date.el, field('یادداشت', note), projectField(project), err, h('button', {
      class: 'btn', onclick: () => {
        const a = amt.get(), d = date.get(); if (!a) { err.textContent = 'مبلغ را بنویس.'; return; } if (!d) { err.textContent = 'تاریخ درست نیست.'; return; }
        rememberAcc('inc', acc.value); close();
        addTx({ t: 'income', date: d, amount: a, acc: acc.value, title: title.value.trim(), note: note.value.trim(), project: project?.value || undefined }, 'درآمد ' + C.fmtShort(a) + ' ثبت شد');
      },
    }, 'ثبت درآمد'));
  });
}
function purchaseSheet() {
  sheet('ثبت خرید', (b, close) => {
    const title = textIn('چی خریدی؟ (مثلاً گوشی، یخچال)');
    const kind = seg([['personal', 'خرج'], ['asset', 'دارایی / پیش‌پرداخت']], 'personal');
    const total = moneyField('مبلغ کل خرید', 0, () => calc());
    const cash = moneyField('چقدرش را نقد دادی؟', 0, () => calc());
    const acc = selectEl(accOpts(), defAcc('buy', 'a_mellat'));
    const chWrap = h('div'); const chRows = [];
    const addCh = () => {
      const amt = moneyField('مبلغ چک', 0, () => calc()); const dt = dateField('تاریخ سررسید چک', C.addMonths(today(), 1));
      const row = h('div', { class: 'sub' }, amt.el, dt.el, h('button', { class: 'btn sec sm', type: 'button', onclick: () => { chRows.splice(chRows.indexOf(r), 1); row.remove(); calc(); } }, 'حذف این چک'));
      const r = { amt, dt }; chRows.push(r); chWrap.append(row); calc();
    };
    const rate = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'مثلاً ۴', value: '' });
    const months = h('input', { type: 'text', inputmode: 'numeric', placeholder: 'مثلاً ۴', value: '' });
    const debtBox = h('div', { class: 'sub' }, h('div', { class: 'row2' }, field('سود ماهانه (٪)', rate), field('مدت (ماه)', months)));
    const sum = h('div', { class: 'summary' }); const date = dateField('تاریخ خرید'); const err = errBox();
    const project = projectSelect();
    [rate, months].forEach(i => i.addEventListener('input', () => calc()));
    date.el.querySelector('input').addEventListener('input', () => calc());
    let st = {};
    function calc() {
      const t = total.get(), c = cash.get(), chs = chRows.reduce((a, r) => a + r.amt.get(), 0), rem = Math.round(t - c - chs);
      const m = Math.max(1, Math.round(C.num(months.value)) || 1), rt = C.num(rate.value);
      const dc = C.debtCalc(Math.max(0, rem), rt, m); const d = date.get(); const due = d ? C.addMonths(d, m) : null;
      st = { t, c, chs, rem, m, rt, dc, due };
      debtBox.style.display = rem > 0 ? '' : 'none';
      if (!t) { sum.textContent = 'مبلغ کل را بنویس؛ بقیه خودکار حساب می‌شود.'; return; }
      if (rem < 0) { sum.textContent = 'جمع نقد و چک‌ها از مبلغ کل بیشتر است.'; return; }
      sum.textContent = (rem > 0 ? 'باقی‌مانده ' + C.fmt(rem) + ' تومان می‌شود بدهی' + (rt ? ' با سود ' + C.fmt(dc.interest) + ' → جمع ' + C.fmt(dc.total) + ' تومان' : '') + (due ? '، سررسید ' + C.fmtDateLong(due) : '') + '.' : 'همه‌ی مبلغ با نقد و چک پرداخت می‌شود.');
    }
    b.append(field('عنوان', title), field('نوع خرید', kind.el), h('div', { class: 'sm mut', style: 'margin:-6px 2px 12px' }, '«دارایی» یعنی پولت به چیزی تبدیل شده که ارزش دارد (مثل طلا یا پیش‌پرداخت) و در خرج ماه حساب نمی‌شود.'), total.el, cash.el, field('نقد از کدام حساب؟', acc),
      h('div', { class: 'field' }, h('label', null, 'چک‌های داده‌شده'), chWrap, h('button', { class: 'btn sec sm', type: 'button', onclick: addCh }, '+ افزودن چک')),
      debtBox, sum, date.el, projectField(project), err,
      h('button', {
        class: 'btn', onclick: () => {
          calc(); const d = date.get(); err.textContent = '';
          if (!st.t) { err.textContent = 'مبلغ کل را بنویس.'; return; } if (!d) { err.textContent = 'تاریخ خرید درست نیست.'; return; }
          if (st.rem < 0) { err.textContent = 'جمع نقد و چک‌ها از مبلغ کل بیشتر است.'; return; }
          for (const r of chRows) { if (!r.amt.get() || !r.dt.get()) { err.textContent = 'مبلغ و تاریخ هر چک را کامل کن.'; return; } }
          const pid = C.uid(); const ttl = title.value.trim() || 'خرید';
          const tx = { id: pid, t: 'purchase', date: d, total: st.t, cash: st.c, acc: acc.value, kind: kind.get(), title: ttl, interest: st.rem > 0 ? st.dc.interest : 0, project: project?.value || undefined };
          chRows.forEach(r => S.cheques.push({ id: C.uid(), amount: r.amt.get(), date: r.dt.get(), to: ttl, status: 'pending', purchase: pid }));
          if (st.rem > 0) S.debts.push({ id: C.uid(), title: ttl, principal: st.rem, rate: st.rt, months: st.m, start: d, due: st.due, total: st.dc.total, purchase: pid });
          rememberAcc('buy', acc.value); close(); addTx(tx, 'خرید ثبت شد');
        },
      }, 'ثبت خرید'));
    calc();
  });
}
// scope: 'home' یعنی از بخش خانه باز شده؛ خالی یعنی از صفحهٔ اصلی و بالایش خانه/زیگورات انتخاب می‌شود
function expenseSheet(scope) {
  sheet(scope === 'home' ? 'ثبت خرج خانه' : 'ثبت خرج', (b, close) => {
    let where = 'home';
    const amt = moneyField('مبلغ');
    const mk = () => h('select', null, myCats().map(c => h('option', { value: c.n }, c.n)), h('option', { value: '__new' }, '+ دسته‌ی جدید…'));
    let catRef = mk();
    const holder = h('div');
    const bindCat = sel => {
      holder.innerHTML = ''; holder.append(sel); catRef = sel;
      sel.addEventListener('change', () => {
        if (sel.value !== '__new') return; const n = (prompt('اسم دسته‌ی جدید؟') || '').trim();
        if (!n) { sel.value = (myCats()[0] || {}).n || ''; return; }
        const old = S.cats.find(c => c.n === n); if (old) old.scope = 'home'; else S.cats.push({ n, scope: 'home' }); save();
        const nw = mk(); bindCat(nw); nw.value = n;
      });
    };
    bindCat(catRef);
    const acc = selectEl(accOpts(), defAcc('exp', 'a_cash')); const date = dateField('تاریخ'); const note = textIn('یادداشت (اختیاری)'); const err = errBox();
    const project = projectSelect();
    const catField = field('برای چی؟', holder);
    const shopTitle = textIn('مثلاً حمل، بسته‌بندی یا تعمیر');
    const shopField = field('عنوان هزینهٔ زیگورات', shopTitle); shopField.hidden = true;
    const receipt = pendingPhoto('عکس رسید یا فیش (اختیاری)');
    const pick = scope === 'home' ? null : seg([['home', 'خانه'], ['ziggurat', 'زیگورات']], where, v => {
      where = v; catField.hidden = v !== 'home'; shopField.hidden = v === 'home'; err.textContent = '';
      acc.value = v === 'home' ? defAcc('exp', 'a_cash') : defAcc('zigguratExpense', 'a_cash');
    });
    b.append(pick ? h('div', { class: 'field' }, pick.el) : '', amt.el, catField, shopField, field('از کدام حساب؟', acc), date.el, field('یادداشت', note), receipt.el, projectField(project), err, h('button', {
      class: 'btn', onclick: () => {
        const a = amt.get(), d = date.get(); if (!a) { err.textContent = 'مبلغ را بنویس.'; return; } if (!d) { err.textContent = 'تاریخ درست نیست.'; return; }
        if (receipt.busy()) { err.textContent = 'صبر کن تا عکس ذخیره شود.'; return; }
        const base = { t: 'expense', date: d, amount: a, acc: acc.value, note: note.value.trim(), project: project?.value || undefined };
        if (receipt.get()) base.receipt = receipt.get();
        if (where === 'ziggurat') {
          const title = shopTitle.value.trim(); if (!title) { err.textContent = 'عنوان هزینه را بنویس.'; return; }
          rememberAcc('zigguratExpense', acc.value); close();
          addTx({ ...base, cat: title, scope: zigguratScope }, 'هزینهٔ زیگورات ' + C.fmtShort(a) + ' ثبت شد');
          return;
        }
        const c = myCats().find(x => x.n === catRef.value); if (!c) { err.textContent = 'دسته را انتخاب کن.'; return; }
        rememberAcc('exp', acc.value); close();
        addTx({ ...base, cat: c.n, scope: 'home' }, 'خرج خانه ' + C.fmtShort(a) + ' ثبت شد');
      },
    }, 'ثبت خرج'));
  });
}
function transferSheet() {
  sheet('انتقال بین حساب‌ها', (b, close) => {
    const amt = moneyField('مبلغ'); const from = selectEl(accOpts(), S.accounts[0].id); const to = selectEl(accOpts(), (S.accounts[1] || S.accounts[0]).id); const date = dateField('تاریخ'); const err = errBox();
    b.append(amt.el, field('از', from), field('به', to), date.el, err, h('button', {
      class: 'btn', onclick: () => {
        const a = amt.get(), d = date.get(); if (!a) { err.textContent = 'مبلغ را بنویس.'; return; } if (!d) { err.textContent = 'تاریخ درست نیست.'; return; }
        if (from.value === to.value) { err.textContent = 'مبدأ و مقصد یکی است.'; return; }
        close(); addTx({ t: 'transfer', date: d, amount: a, from: from.value, to: to.value }, 'انتقال ثبت شد');
      },
    }, 'ثبت انتقال'));
  });
}
function customerForm(c) {
  sheet(c ? 'ویرایش مشتری' : 'مشتری جدید', (b, close) => {
    const name = textIn('نام و نام خانوادگی', c && c.name); const phone = h('input', { type: 'tel', inputmode: 'tel', placeholder: '۰۹۱۲…', value: c ? c.phone : '' });
    const note = textIn('یادداشت (مثلاً مشتری ثابت، آدرس)', c && c.note);
    const limit = moneyField('سقف اعتبار (اختیاری)', c && c.limit);
    const opens = c ? S.tx.filter(t => t.t === 'copen' && t.cust === c.id) : [];
    const open = moneyField(c ? 'بدهی قبلی (حسابی که از قبل داشت)' : 'الان چقدر بدهکار است؟ (اگر حساب قبلی دارد)', opens.reduce((a, t) => a + t.amount, 0)); const err = errBox();
    b.append(field('نام', name), field('تلفن', phone), field('یادداشت', note), limit.el, open.el, err, h('button', {
      class: 'btn', onclick: () => {
        if (!name.value.trim()) { err.textContent = 'نام را بنویس.'; return; }
        if (c) {
          c.name = name.value.trim(); c.phone = phone.value.trim(); c.note = note.value.trim(); c.limit = limit.get();
          // بدهی قبلی: همان ثبت «مانده‌ی قبلی» عوض می‌شود (صفر یعنی حذف)
          const v = open.get(), first = opens[0];
          S.tx = S.tx.filter(t => !opens.includes(t) || t === first);
          if (first && v) first.amount = v;
          else if (first) S.tx = S.tx.filter(t => t !== first);
          else if (v) S.tx.push({ id: C.uid(), t: 'copen', date: today(), amount: v, cust: c.id });
          save(); close(); render(); toast('ذخیره شد');
        }
        else {
          const nm = normQ(name.value);
          if (S.customers.some(x => normQ(x.name) === nm) && !confirm('مشتری‌ای به اسم «' + name.value.trim() + '» از قبل داری. یک مشتری جدید با همین اسم ساخته شود؟')) return;
          const n = { id: C.uid(), name: name.value.trim(), phone: phone.value.trim(), note: note.value.trim(), limit: limit.get() }; S.customers.push(n);
          if (open && open.get()) S.tx.push({ id: C.uid(), t: 'copen', date: today(), amount: open.get(), cust: n.id });
          save(); close(); render(); toast('مشتری اضافه شد');
        }
      },
    }, 'ذخیره'), c ? h('div', null, h('div', { style: 'height:8px' }), h('button', { class: 'btn sec', style: 'color:var(--bad)', onclick: () => deleteCustomer(c, close) }, 'حذف مشتری')) : '');
  });
}
// حذف مشتری: پولی که داده در حساب‌ها و گزارش‌ها می‌ماند (با اسمش)، ولی بدهی قبلی و یادداشت‌هایش پاک می‌شود
function deleteCustomer(c, close) {
  const bal = C.compute(S, today()).cust[c.id].bal;
  const msg = 'مشتری «' + c.name + '» حذف شود؟' + (bal > 0 ? '\nهنوز ' + C.fmt(bal) + ' تومان بدهکار است و این طلب هم پاک می‌شود.' : bal < 0 ? '\n' + C.fmt(-bal) + ' تومان طلبکار است.' : '') + '\nپول‌هایی که داده در حساب‌ها می‌ماند.';
  if (!confirm(msg)) return;
  const snap = JSON.stringify({ customers: S.customers, tx: S.tx, notes: S.notes });
  S.customers = S.customers.filter(x => x.id !== c.id);
  S.tx = S.tx.filter(t => !(t.t === 'copen' && t.cust === c.id));
  S.tx.forEach(t => { if (t.cust === c.id) t.cn = c.name; });
  S.notes = S.notes.filter(n => n.cust !== c.id);
  save(); close(); render();
  toast('مشتری حذف شد', () => { Object.assign(S, JSON.parse(snap)); save(); render(); });
}
const custEffect = t => t.t === 'sale' ? t.total - (t.paid || 0) : t.t === 'cpay' ? -t.amount : t.t === 'return' && t.mode === 'credit' ? -t.amount : t.t === 'copen' ? t.amount : 0;
function statement(c, R) {
  const rows = S.tx.filter(t => t.cust === c.id && custEffect(t) !== 0 || (t.cust === c.id && t.t === 'sale')).sort((a, b) => a.date < b.date ? -1 : 1);
  let s = 'صورت‌حساب ' + c.name + '\nتاریخ: ' + C.fmtDateLong(today()) + '\n------------\n';
  rows.slice(-12).forEach(t => { const i = txInfo(t); s += C.fmtDate(t.date) + '  ' + i.title.replace(c.name, '').trim() + '  ' + C.fmt(custEffect(t)) + '\n'; });
  return s + '------------\nمانده: ' + C.fmt(R.cust[c.id].bal) + ' تومان';
}
/* ---------- صورت‌حساب مرتب به شکل عکس (برای واتساپ و…) ---------- */
function statementRows(c) {
  const all = S.tx.filter(t => t.cust === c.id && (custEffect(t) !== 0 || t.t === 'sale')).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  let run = 0; const rows = all.map(t => { const e = custEffect(t); run += e;
    const d = t.t === 'copen' ? 'مانده‌ی قبلی' : t.t === 'cpay' ? 'پرداخت' : t.t === 'return' ? 'برگشت کالا' : t.t === 'sale' ? (t.paid ? 'خرید ' + C.fmtShort(t.total) + '، ' + C.fmtShort(t.paid) + ' نقد داد' : 'نسیه') : txInfo(t).title;
    return { date: t.date, desc: d, note: t.note || '', e, run }; });
  const MAX = 30;
  if (rows.length > MAX) { const cut = rows.length - MAX, prev = rows[cut - 1].run; return [{ date: rows[cut].date, desc: 'مانده از قبل (' + C.toFa(cut) + ' مورد)', note: '', e: prev, run: prev, carry: true }].concat(rows.slice(cut)); }
  return rows;
}
const FONT = '"Vazirmatn","IRANSans",system-ui,-apple-system,"Geeza Pro",Tahoma,sans-serif';
function statementCanvas(c) {
  const rows = statementRows(c), bal = C.compute(S, today()).cust[c.id].bal, owner = (S.settings.owner || '').trim();
  const W = 1080, P = 56, headH = owner ? 200 : 150;
  const x = document.createElement('canvas').getContext('2d');
  const setF = (size, weight) => { x.font = (weight || 400) + ' ' + size + 'px ' + FONT; };
  // ستون‌ها از راست: تاریخ، شرح، مبلغ، مانده
  const cols = { date: W - P, desc: W - P - 170, amt: P + 450, run: P + 210 };
  const descW = cols.desc - cols.amt - 30;
  const wrap = (t, size, w, max, wt) => { setF(size, wt); const out = []; let line = '';
    for (const wd of t.split(/\s+/)) { const tr = line ? line + ' ' + wd : wd; if (x.measureText(tr).width <= w || !line) line = tr; else { out.push(line); line = wd; } }
    if (line) out.push(line);
    if (out.length > max) { out.length = max; out[max - 1] += ' …'; }
    return out.map(l => { while (l.length > 1 && x.measureText(l).width > w) l = l.slice(0, -2) + '…'; return l; }); };
  rows.forEach(r => { r.lines = wrap(r.desc, 28, descW, 2, 600); r.nlines = r.note ? wrap(r.note, 23, descW, 3) : []; r.h = 64 + (r.lines.length - 1) * 36 + r.nlines.length * 32; });
  const bodyH = rows.length ? rows.reduce((a, r) => a + r.h, 0) : 80;
  const H = headH + 140 + 62 + bodyH + 230;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const txt = (t, px, py, size, color, weight, align, ltr, width = W - 2 * P) => { g.direction = ltr ? 'ltr' : 'rtl'; g.font = (weight || 400) + ' ' + size + 'px ' + FONT; g.fillStyle = color; g.textAlign = align || 'right'; g.fillText(t, px, py, width); };
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#0f766e'; g.fillRect(0, 0, W, headH);
  txt('صورت‌حساب', W - P, 92, 54, '#fff', 800);
  if (owner) txt(owner, W - P, 152, 32, '#ccfbf1', 600);
  txt(C.fmtDateLong(today()), P, 92, 30, '#ccfbf1', 500, 'left');
  let y = headH + 75;
  txt(c.name, W - P, y, 44, '#1c2822', 800, 'right', false, c.phone ? 700 : W - 2 * P);
  if (c.phone) txt(C.toFa(c.phone), P, y, 30, '#6b7a72', 400, 'left', true);
  y += 65;
  g.fillStyle = '#eef3f0'; g.fillRect(P - 16, y - 42, W - 2 * P + 32, 62);
  txt('تاریخ', cols.date, y, 26, '#6b7a72', 700); txt('شرح', cols.desc, y, 26, '#6b7a72', 700);
  txt('مبلغ', cols.amt, y, 26, '#6b7a72', 700, 'right'); txt('مانده', cols.run, y, 26, '#6b7a72', 700, 'right');
  y += 20;
  if (!rows.length) txt('هنوز حرکتی ثبت نشده.', W / 2, y + 50, 28, '#6b7a72', 400, 'center');
  rows.forEach((r, i) => {
    if (i % 2) { g.fillStyle = '#f6f8f7'; g.fillRect(P - 16, y, W - 2 * P + 32, r.h); }
    const by = y + 43;
    txt(C.fmtDate(r.date), cols.date, by, 27, '#1c2822', 500);
    r.lines.forEach((l, k) => txt(l, cols.desc, by + k * 36, 28, '#1c2822', 600));
    r.nlines.forEach((l, k) => txt(l, cols.desc, by + (r.lines.length - 1) * 36 + 34 + k * 32, 23, '#6b7a72', 400));
    const col = r.carry ? '#1c2822' : r.e > 0 ? '#b91c1c' : r.e < 0 ? '#15803d' : '#6b7a72';
    if (!r.carry) txt((r.e > 0 ? '+' : r.e < 0 ? '−' : '') + C.fmt(Math.abs(r.e)), cols.amt, by, 28, col, 700, 'right', true, 210);
    txt(C.fmt(r.run), cols.run, by, 28, '#1c2822', 600, 'right', true, 210);
    y += r.h;
  });
  if (!rows.length) y += 80;
  y += 40;
  g.fillStyle = bal > 0 ? '#fee2e2' : bal < 0 ? '#dcfce7' : '#eef3f0'; g.beginPath(); (g.roundRect ? g.roundRect(P - 16, y, W - 2 * P + 32, 120, 24) : g.rect(P - 16, y, W - 2 * P + 32, 120)); g.fill();
  txt(bal > 0 ? 'مانده‌ی بدهی' : bal < 0 ? 'طلب شما (پیش‌پرداخت)' : 'حساب صاف است', W - P + 4, y + 75, 36, '#1c2822', 700);
  if (bal) txt(C.fmt(Math.abs(bal)) + ' تومان', P - 4, y + 77, 44, bal > 0 ? '#991b1b' : '#166534', 800, 'left');
  txt('قرمز: اضافه به بدهی   •   سبز: کاهش بدهی', W / 2, H - 30, 22, '#6b7a72', 400, 'center');
  return cv;
}
function statementSheet(c) {
  sheet('صورت‌حساب ' + c.name, (b, close) => {
    const img = h('img', { style: 'width:100%;border-radius:12px;border:1px solid var(--line);display:block;margin-bottom:12px', alt: 'صورت‌حساب' });
    const draw = () => { img.src = statementCanvas(c).toDataURL('image/png'); };
    const owner = textIn('اسم شما بالای صورت‌حساب (اختیاری)', S.settings.owner || '');
    owner.addEventListener('change', () => { S.settings.owner = owner.value.trim(); save(true); draw(); });
    const R = C.compute(S, today());
    const sendImg = async () => {
      const png = img.src.split(',')[1];
      if (!png) { toast('عکس ساخته نشد'); return; }
      const bytes = Uint8Array.from(atob(png), ch => ch.charCodeAt(0));
      const r = await shareOrDownload(new File([bytes], 'صورت‌حساب ' + c.name + '.png', { type: 'image/png' }), 'صورت‌حساب ' + c.name);
      if (r) toast(r === 'shared' ? 'فرستاده شد' : 'عکس ذخیره شد');
    };
    const sendText = async () => {
      const text = statement(c, R);
      try {
        if (navigator.share) { await navigator.share({ text }); return; }
        await navigator.clipboard.writeText(text); toast('متن صورت‌حساب کپی شد');
      } catch (e) { if (e.name !== 'AbortError') toast('متن صورت‌حساب فرستاده نشد'); }
    };
    b.append(img, field('اسم شما', owner),
      h('button', { class: 'btn', onclick: sendImg }, '📤 فرستادن عکس (واتساپ، تلگرام…)'), h('div', { style: 'height:8px' }),
      h('button', { class: 'btn sec', onclick: sendText }, 'فرستادن به شکل متن'),
      h('div', { class: 'sm mut', style: 'margin-top:8px' }, statementRows(c).some(r => r.carry) ? '۳۰ حرکت آخر نشان داده شده؛ قبلی‌ها در یک ردیف «مانده از قبل» جمع شده‌اند.' : ''));
    if (document.fonts && document.fonts.status === 'loading') document.fonts.ready.then(draw);
    draw();
  });
}
const intlPhone = p => { p = C.normDigits(p).replace(/\D/g, ''); return p.startsWith('0') ? '98' + p.slice(1) : p; };
function customerSheet(id) {
  const c = S.customers.find(x => x.id === id); if (!c) return;
  sheet(c.name, (b, close) => {
    const R = C.compute(S, today()); const bal = R.cust[c.id].bal;
    b.append(h('div', { class: 'card' }, h('div', { class: 'mut sm' }, bal > 0 ? 'بدهکار است' : bal < 0 ? 'طلبکار است (پیش‌پرداخت)' : 'حسابش صاف است'), h('div', { style: 'font-size:28px;font-weight:800' }, num(Math.abs(bal), bal > 0 ? 'negc' : 'pos'), ' ', h('small', { class: 'mut' }, 'تومان')), c.phone ? h('div', { class: 'sm mut' }, c.phone) : '', c.note ? h('div', { class: 'sm' }, c.note) : ''),
      h('div', { class: 'btns', style: 'margin-bottom:10px' }, h('button', { class: 'btn', onclick: () => { close(); saleSheet(c.id); } }, 'نسیه داد / جنس برد'), h('button', { class: 'btn sec', onclick: () => { close(); cpaySheet(c.id); } }, 'پول داد')),
      h('div', { class: 'btns', style: 'margin-bottom:12px' },
        c.phone ? h('a', { class: 'btn sec sm', style: 'text-align:center;text-decoration:none', href: 'tel:' + c.phone }, 'تماس') : '',
        c.phone ? h('a', { class: 'btn sec sm', style: 'text-align:center;text-decoration:none', target: '_blank', rel: 'noopener', href: 'https://wa.me/' + intlPhone(c.phone) + '?text=' + encodeURIComponent(statement(c, R)) }, 'واتساپ (صورت‌حساب)') : '',
        h('button', { class: 'btn sec sm', onclick: () => statementSheet(c) }, '🧾 صورت‌حساب'),
        h('button', { class: 'btn sec sm', onclick: () => { close(); customerForm(c); } }, 'ویرایش')));
    b.append(notesBox(c));
    const rows = S.tx.filter(t => t.cust === c.id).sort((a, b) => a.date < b.date ? 1 : -1);
    b.append(h('h2', null, 'ریز حساب'), rows.length ? h('div', { class: 'card list' }, rows.slice(0, 40).map(t => { const i = txInfo(t), e = custEffect(t); return h('div', { class: 'it', style: 'cursor:pointer', onclick: () => { close(); custTxSheet(t, c); } }, h('div', { class: 'm' }, h('b', null, i.title), h('span', { class: 'sm mut' }, C.fmtDate(t.date) + (i.sub ? ' • ' + i.sub : '') + (t.note ? ' • ' + t.note : '') + (t.receipt ? ' • 📎 رسید' : ''))), h('div', null, num(e, e > 0 ? 'negc' : e < 0 ? 'pos' : '')), h('span', { class: 'sm mut' }, '✎')); })) : h('div', { class: 'empty' }, 'هنوز حرکتی ثبت نشده.'));
    b.append(h('div', { class: 'sm mut' }, 'قرمز = اضافه شدن به بدهی، سبز = کم شدن از بدهی. برای ویرایش یا حذف، روی هر ردیف بزن.'));
  });
}
// ویرایش هر ثبت (مبلغ، حساب، تاریخ، یادداشت و…) یا حذف آن. back: بعد از بستن کجا برگردد
function custTxSheet(t, c) { txSheet(t, () => customerSheet(c.id)); }
function txSheet(t, back) {
  if (C.isZigguratPurchase(t)) { zigguratPurchaseDetail(t.id); return; }
  back = back || (() => { });
  sheet('ویرایش: ' + txInfo(t).title, (b, close) => {
    const k = t.t, err = errBox(), date = dateField('تاریخ', t.date), note = textIn('یادداشت (اختیاری)', t.note);
    const isSale = k === 'sale', fixedAmt = k === 'chq' || k === 'purchase';
    const amtLabel = { sale: 'مبلغ کل', cpay: 'مبلغی که داد', copen: 'بدهی قبلی', income: 'مبلغ', expense: 'مبلغ', transfer: 'مبلغ', dpay: 'مبلغ پرداخت', return: 'مبلغ' }[k] || 'مبلغ';
    const amt = fixedAmt ? null : moneyField(amtLabel, isSale ? t.total : t.amount);
    const paid = isSale ? moneyField('چقدرش را همان موقع داد؟ (اگر همه نسیه بود خالی بگذار)', t.paid || 0) : null;
    const prom = isSale ? optDateField('قول داده کی بدهد؟', t.promise) : null;
    const accKey = ['sale', 'cpay', 'income', 'expense', 'chq', 'dpay'].includes(k) || (k === 'return' && t.mode !== 'credit') || (k === 'purchase' && t.cash) ? 'acc' : null;
    const acc = selectEl(accOpts(), t.acc || S.accounts[0].id);
    const from = k === 'transfer' ? selectEl(accOpts(), t.from) : null, to = k === 'transfer' ? selectEl(accOpts(), t.to) : null;
    const title = k === 'income' || k === 'purchase' ? textIn(k === 'income' ? 'از کجا؟' : 'چی خریدی؟', t.title) : null;
    const shopExpense = k === 'expense' && t.scope === zigguratScope;
    let cat = null;
    if (shopExpense) cat = textIn('عنوان هزینه', t.cat);
    else if (k === 'expense') { const cs = myCats().map(x => x.n); if (t.cat && !cs.includes(t.cat)) cs.unshift(t.cat); cat = h('select', null, cs.map(n => h('option', { value: n, selected: n === t.cat }, n))); }
    const kind = k === 'purchase' ? seg([['personal', 'خرج'], ['asset', 'دارایی / پیش‌پرداخت']], t.kind === 'asset' ? 'asset' : 'personal') : null;
    const accLabel = ['sale', 'cpay', 'income'].includes(k) ? 'پول به کدام حساب رفت؟' : 'از کدام حساب؟';
    const receipt = receiptField(t);
    const purchase = k === 'chq' || k === 'dpay' ? C.purchaseLookup(S)(t) : null;
    const project = C.projectAssignable(t) && !purchase ? projectSelect(t.project) : null;
    b.append(
      title ? field('عنوان', title) : '', kind ? field('نوع خرید', kind.el) : '',
      amt ? amt.el : '', paid ? paid.el : '', cat ? field('برای چی؟', cat) : '',
      accKey ? field(accLabel, acc) : '', from ? field('از', from) : '', to ? field('به', to) : '',
      date.el, prom ? prom.el : '', ['sale', 'cpay', 'income', 'expense'].includes(k) ? field('یادداشت', note) : '',
      projectField(project), purchaseProjectField(purchase), receipt,
      fixedAmt ? h('div', { class: 'sm mut', style: 'margin-bottom:10px' }, k === 'purchase' ? 'مبلغ خرید، چک‌ها و قسط‌هایش اینجا عوض نمی‌شود. اگر مبلغ اشتباه است، این خرید را حذف و دوباره ثبت کن.' : 'مبلغ چک از خود چک می‌آید؛ برای عوض کردنش چک را در «تعهدات» ویرایش کن.') : '',
      err,
      h('button', {
        class: 'btn', onclick: () => {
          if (receipt.getAttribute('aria-busy') === 'true') { err.textContent = 'صبر کن تا عکس ذخیره شود.'; return; }
          const a = amt ? amt.get() : 0, d = date.get(), p = paid ? paid.get() : 0; err.textContent = '';
          if (amt && !a) { err.textContent = 'مبلغ را بنویس.'; return; }
          if (!d) { err.textContent = 'تاریخ درست نیست.'; return; }
          if (isSale && (p < 0 || p > a)) { err.textContent = 'پرداختی نباید از مبلغ کل بیشتر باشد.'; return; }
          const pr = prom ? prom.get() : null; if (pr === false) { err.textContent = 'تاریخ قول درست نیست.'; return; }
          if (from && from.value === to.value) { err.textContent = 'مبدأ و مقصد یکی است.'; return; }
          const index = S.tx.indexOf(t);
          if (index < 0) { err.textContent = 'این ثبت دیگر در حساب نیست.'; return; }
          if (shopExpense && (a <= 0 || !cat.value.trim())) { err.textContent = 'عنوان و مبلغ هزینه را درست بنویس.'; return; }
          if (k === 'dpay' && C.isZigguratPurchase(purchase)) {
            const remaining = C.zigguratPurchases(S).get(purchase.id).remaining;
            if (a <= 0 || C.moneyRound(a - t.amount - remaining) > 0) { err.textContent = 'مبلغ پرداخت باید بیشتر از صفر و در حد ماندهٔ خرید باشد.'; return; }
          }
          const next = { ...t, date: d };
          if (prom) { if (pr) next.promise = pr; else delete next.promise; }
          if (project) { if (project.value) next.project = project.value; else delete next.project; }
          if (isSale) { next.total = a; next.paid = p; } else if (amt) next.amount = a;
          if (accKey) next.acc = acc.value;
          if (from) { next.from = from.value; next.to = to.value; }
          if (title) next.title = title.value.trim() || (k === 'purchase' ? 'خرید' : '');
          if (cat) { next.cat = cat.value.trim(); const cc = !shopExpense && S.cats.find(x => x.n === cat.value); if (cc) next.scope = cc.scope; }
          if (kind) next.kind = kind.get();
          if (['sale', 'cpay', 'income', 'expense'].includes(k)) next.note = note.value.trim();
          const bill = k === 'expense' && t.billItem ? S.billItems.find(x => x.id === t.billItem) : null;
          const previousAmount = bill?.amount;
          S.tx[index] = next;
          if (bill) bill.amount = a;
          if (!save()) { S.tx[index] = t; if (bill) bill.amount = previousAmount; return; }
          close(); render(); back(); toast('ذخیره شد');
        },
      }, 'ذخیره'),
      h('div', { style: 'height:8px' }),
      h('div', { class: 'btns' },
        h('button', { class: 'btn sec', onclick: () => { close(); back(); } }, 'برگشت'),
        h('button', { class: 'btn sec', style: 'color:var(--bad)', onclick: () => {
          if (!confirm(k === 'purchase' ? 'این خرید حذف شود؟ (چک‌ها و قسط‌هایش هم پاک می‌شود)' : 'این ثبت حذف شود؟')) return;
          const snap = JSON.stringify({ tx: S.tx, cheques: S.cheques, debts: S.debts, billItems: S.billItems });
          if (!deleteTx(t.id)) return;
          close(); back();
          toast('حذف شد', () => { Object.assign(S, JSON.parse(snap)); save(); render(); });
        } }, 'حذف')));
  });
}

/* ---------- یادداشت‌های هر نفر: هر کدام یک کارت جدا با تاریخ ---------- */
function setTa(ta, value, a, b) { ta.value = value; ta.setSelectionRange(a, b); ta.dispatchEvent(new Event('input', { bubbles: true })); }
function autoGrow(ta) {
  const f = () => {
    const sc = ta.closest('.sheet'), sy = sc ? sc.scrollTop : 0;
    ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + 3) + 'px';
    if (sc && sc.scrollTop !== sy) sc.scrollTop = sy;
  };
  ta.addEventListener('input', f); requestAnimationFrame(f);
  // Enter داخل لیست شماره‌دار: خط بعد خودش شماره می‌گیرد
  ta.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || ta.selectionStart !== ta.selectionEnd) return;
    const r = C.listEnter(ta.value, ta.selectionStart); if (!r) return;
    e.preventDefault(); setTa(ta, r.value, r.caret, r.caret);
  });
  return ta;
}
function listTools(ta) {
  const clr = h('button', { type: 'button', class: 'chip', onmousedown: e => e.preventDefault(), onclick: () => {
    const before = ta.value; setTa(ta, C.clearDone(ta.value), 0, 0);
    toast('تیک‌خورده‌ها پاک شدن', () => setTa(ta, before, 0, 0));
  } }, '🧹 پاک کردن تیک‌خورده‌ها');
  const sync = () => { clr.style.display = C.listStats(ta.value).done ? '' : 'none'; };
  ta.addEventListener('input', sync); sync();
  return h('div', { class: 'chips ltools' },
    h('button', { type: 'button', class: 'chip', onmousedown: e => e.preventDefault(), onclick: () => {
      const r = C.toggleNumbers(ta.value, ta.selectionStart, ta.selectionEnd); setTa(ta, r.value, r.end, r.end); ta.focus();
    } }, '۱. شماره‌گذاری'), clr);
}
const tickInfo = text => { const st = C.listStats(text); return st.total ? ' · ☑ ' + C.toFa(st.done) + ' از ' + C.toFa(st.total) : ''; };
function noteDate(ts) {
  const d = new Date(ts), iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  return C.fmtDate(iso) + ' · ساعت ' + C.toFa(String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'));
}
// متن کارت: خط‌های شماره‌دار با تیک؛ ضربه روی تیک یادداشت را باز نمی‌کند
function noteBody(n, redraw) {
  if (!C.listStats(n.text).total) return h('div', { class: 'ntext' }, n.text);
  const box = h('div', { class: 'nlist' });
  n.text.split('\n').forEach((l, i) => {
    const it = C.listLine(l);
    if (!it || !it.text.trim()) { if (l.trim()) box.append(h('div', { class: 'nline' }, l)); return; }
    box.append(h('div', { class: 'nrow' + (it.done ? ' done' : '') },
      h('button', { class: 'ckbox', onclick: e => { e.stopPropagation(); n.text = C.toggleDone(n.text, i); n.updated = Date.now(); save(); redraw(); } }, it.done ? '✓' : ''),
      h('span', { class: 'nnum' }, (it.fa ? C.toFa(it.n) : it.n) + it.sep),
      h('span', { class: 'ntx' }, it.text)));
  });
  return box;
}
const custNotes = id => S.notes.filter(n => n.cust === id);
// بخش یادداشت‌ها در صفحه‌ی هر نفر؛ کارت‌های انجام‌شده پایین، بقیه جدیدترین بالا
function notesBox(c) {
  const box = h('div');
  const draw = () => {
    box.innerHTML = '';
    const list = custNotes(c.id).sort((a, b) => b.created - a.created);
    const num = new Map(); list.slice().reverse().forEach((n, i) => num.set(n, i + 1));
    box.append(h('div', { class: 'nhead2' }, h('h2', null, 'یادداشت‌ها' + (list.length ? ' ' + C.toFa(list.length) : '')), h('button', { class: 'btn sm', onclick: () => noteSheet(c, null, draw) }, '+ یادداشت')));
    if (!list.length) { box.append(h('div', { class: 'empty', style: 'padding:14px 10px' }, 'هر چی خواستی یادت بمونه اینجا بنویس: چی خرید، چی فروختی، قیمتی که گفتید، کارهایی که مونده…')); return; }
    list.filter(n => !n.done).concat(list.filter(n => n.done)).forEach(n => box.append(h('div', { class: 'ncard' + (n.done ? ' cdone' : ''), onclick: () => noteSheet(c, n, draw) },
      h('div', { class: 'nhead' }, h('span', { class: 'cnum' }, C.toFa(num.get(n))),
        h('span', { class: 'ndate' }, noteDate(n.created) + (n.updated - n.created > 60000 ? ' · ویرایش شده' : '') + tickInfo(n.text)),
        h('button', { class: 'ckbox ctick', onclick: e => { e.stopPropagation(); n.done = !n.done; n.updated = Date.now(); save(); draw(); render(); toast(n.done ? 'انجام شد ✓ رفت پایین' : 'تیک برداشته شد'); } }, n.done ? '✓' : '')),
      noteBody(n, draw))));
  };
  draw(); return box;
}
function noteSheet(c, n, after) {
  sheet(n ? 'یادداشت ' + c.name : 'یادداشت تازه برای ' + c.name, (b, close) => {
    const ta = autoGrow(h('textarea', { rows: 6, placeholder: 'بنویس…\nبرای لیست تیک‌دار، خط را با «۱.» شروع کن.' }));
    ta.value = n ? n.text : '';
    let note = n, gone = false;
    // متن همیشه نگه داشته می‌شود: با دکمه‌ی ذخیره، با بستن، یا وقتی برنامه به پس‌زمینه می‌رود
    const persist = () => {
      const t = ta.value.trim(); if (gone || !t) return false;
      if (!note) { note = C.newNote(c.id, t); S.notes.push(note); return true; }
      if (t !== note.text) { note.text = t; note.updated = Date.now(); return true; }
      return false;
    };
    b.append(listTools(ta), ta, h('div', { style: 'height:10px' }), h('button', { class: 'btn', onclick: () => { if (!ta.value.trim()) { ta.focus(); return; } close(); } }, 'ذخیره'));
    if (n) b.append(h('div', { class: 'btns', style: 'margin-top:8px' },
      h('button', { class: 'btn sec', onclick: async () => { try { await navigator.clipboard.writeText(ta.value); toast('کپی شد'); } catch (e) { toast('کپی نشد'); } } }, 'کپی'),
      h('button', { class: 'btn sec', style: 'color:var(--bad)', onclick: () => {
        gone = true; const i = S.notes.indexOf(n); if (i >= 0) S.notes.splice(i, 1); save(); close(); after(); render();
        toast('یادداشت حذف شد', () => { if (!S.notes.includes(n)) S.notes.splice(Math.min(i, S.notes.length), 0, n); save(); after(); render(); });
      } }, 'حذف')));
    else setTimeout(() => ta.focus(), 250);
    return bg => { const ch = persist(); if (ch) save(); if (!bg) { after(); render(); if (ch) toast(n ? 'ذخیره شد' : 'یادداشت ذخیره شد'); } };
  });
}

/* ---------- تعهدات ---------- */
function accSelectWithWarn(def, amount) {
  const sel = selectEl(accOpts(), def); const w = h('div', { class: 'err' });
  const R = C.compute(S, today());
  const upd = () => { const bl = R.bal[sel.value]; w.textContent = amount && bl < amount ? 'موجودی این حساب (' + C.fmtShort(bl) + ') کمتر از مبلغ است.' : ''; };
  sel.addEventListener('change', upd); upd(); return { sel, w };
}
function payObl(o, back) {
  if (o.kind === 'ziggurat') { zigguratPurchaseDetail(o.id); return; }
  if (o.kind === 'rent') { zigguratRentMonth(o.ref.lease, o.ref.ym); return; }
  if (o.kind === 'cheque') {
    const ch = S.cheques.find(x => x.id === o.id);
    if (!ch) return;
    const purchase = C.purchaseLookup(S)({ t: 'chq', cheque: ch.id });
    if (C.isZigguratPurchase(purchase)) { zigguratChequeSheet(ch, purchase, back); return; }
    sheet('پاس شدن چک', (b, close) => {
      const a = accSelectWithWarn(defAcc('chq', 'a_mellat'), ch.amount); const date = dateField('تاریخ پاس شدن');
      const project = purchase ? null : projectSelect();
      b.append(h('div', { class: 'summary' }, ch.to + ' — ' + C.fmt(ch.amount) + ' تومان'), field('از کدام حساب کم شد؟', a.sel, a.w), date.el, projectField(project), purchaseProjectField(purchase), h('button', {
        class: 'btn', onclick: () => { const d = date.get(); if (!d) return; rememberAcc('chq', a.sel.value); ch.status = 'passed'; close(); addTx({ t: 'chq', date: d, amount: ch.amount, acc: a.sel.value, cheque: ch.id, project: project?.value || undefined }, 'چک پاس شد'); },
      }, 'چک پاس شد'),
        h('div', { style: 'height:8px' }), h('div', { class: 'btns' }, h('button', { class: 'btn sec', onclick: () => { close(); chequeForm(ch); } }, 'ویرایش چک'), h('button', { class: 'btn sec', onclick: () => { if (confirm('این چک حذف شود؟')) { S.cheques = S.cheques.filter(x => x.id !== ch.id); save(); close(); render(); } } }, 'حذف')));
    });
  } else if (o.kind === 'debt') {
    const d = o.ref;
    sheet('پرداخت بدهی', (b, close) => {
      const amt = moneyField('مبلغ پرداخت', o.amount); const a = accSelectWithWarn(defAcc('debt', 'a_mellat'), o.amount); const date = dateField('تاریخ'); const err = errBox();
      const purchase = C.purchaseLookup(S)({ t: 'dpay', debt: d.id });
      const project = purchase ? null : projectSelect();
      b.append(h('div', { class: 'summary' }, d.title + ' — مانده‌ی بدهی ' + C.fmt(o.amount) + ' تومان' + (d.rate ? ' (با سود ' + C.toFa(d.rate) + '٪ ماهانه، سررسید ' + C.fmtDate(d.due) + ')' : ' (سررسید ' + C.fmtDate(d.due) + ')')), amt.el, field('از کدام حساب؟', a.sel, a.w), date.el, projectField(project), purchaseProjectField(purchase), err,
        h('button', { class: 'btn', onclick: () => { const v = amt.get(), dt = date.get(); if (!v || !dt) { err.textContent = 'مبلغ و تاریخ را درست بنویس.'; return; } rememberAcc('debt', a.sel.value); close(); addTx({ t: 'dpay', date: dt, amount: v, acc: a.sel.value, debt: d.id, project: project?.value || undefined }, 'پرداخت ثبت شد'); } }, 'ثبت پرداخت'),
        h('div', { style: 'height:8px' }), h('div', { class: 'btns' }, h('button', { class: 'btn sec', onclick: () => { close(); debtForm(d); } }, 'ویرایش بدهی'), h('button', { class: 'btn sec', onclick: () => { if (confirm('این بدهی حذف شود؟ (پرداخت‌های قبلی آن هم پاک می‌شود)')) { S.tx = S.tx.filter(t => !(t.t === 'dpay' && t.debt === d.id)); S.debts = S.debts.filter(x => x.id !== d.id); save(); close(); render(); } } }, 'حذف')));
    });
  } else {
    const it = o.ref; const bill = S.bills.find(x => x.id === it.bill);
    sheet(bill.name, (b, close) => {
      const amt = moneyField('مبلغ قبض / پرداخت این ماه', o.known ? o.amount : (bill.last || 0)); const a = accSelectWithWarn(defAcc('bill', 'a_cash'), 0); const date = dateField('تاریخ پرداخت'); const err = errBox();
      const project = projectSelect(); const receipt = pendingPhoto('عکس قبض یا رسید پرداخت (اختیاری)');
      b.append(h('div', { class: 'summary' }, 'سررسید: ' + C.fmtDateLong(it.due)), amt.el, field('از کدام حساب؟', a.sel, a.w), date.el, receipt.el, projectField(project), err,
        h('button', { class: 'btn', onclick: () => { const v = amt.get(), dt = date.get(); if (!v || !dt) { err.textContent = 'مبلغ و تاریخ را درست بنویس.'; return; } if (receipt.busy()) { err.textContent = 'صبر کن تا عکس ذخیره شود.'; return; } rememberAcc('bill', a.sel.value); bill.last = v; it.status = 'paid'; it.amount = v; close(); addTx({ t: 'expense', date: dt, amount: v, acc: a.sel.value, cat: bill.name, scope: bill.scope, billItem: it.id, project: project?.value || undefined, receipt: receipt.get() || undefined }, 'پرداخت شد'); } }, 'پرداخت شد'),
        h('div', { style: 'height:8px' }), h('div', { class: 'btns' }, h('button', { class: 'btn sec', onclick: () => { close(); billForm(bill); } }, 'ویرایش این هزینه‌ی ثابت'), h('button', { class: 'btn sec', onclick: () => { it.status = 'skipped'; save(); close(); render(); } }, 'این ماه رد شود')));
    });
  }
}
function chequeForm(ch, back) {
  const purchase = ch && C.purchaseLookup(S)({ t: 'chq', cheque: ch.id });
  if (C.isZigguratPurchase(purchase)) { zigguratChequeEdit(ch, purchase, back); return; }
  sheet(ch ? 'ویرایش چک' : 'چک جدید', (b, close) => {
    const to = textIn('به نام چه کسی / برای چی', ch && ch.to); const amt = moneyField('مبلغ چک', ch && ch.amount); const dt = dateField('تاریخ سررسید', ch && ch.date); const err = errBox();
    b.append(field('به', to), amt.el, dt.el, err, h('button', { class: 'btn', onclick: () => { const a = amt.get(), d = dt.get(); if (!a || !d) { err.textContent = 'مبلغ و تاریخ را درست بنویس.'; return; } if (ch) { ch.to = to.value.trim(); ch.amount = a; ch.date = d; } else S.cheques.push({ id: C.uid(), amount: a, date: d, to: to.value.trim(), status: 'pending' }); save(); close(); render(); toast('ذخیره شد'); } }, 'ذخیره'));
  });
}
function debtForm(d) {
  sheet('ویرایش بدهی', (b, close) => {
    const t = textIn('عنوان', d.title); const dt = dateField('سررسید', d.due); const err = errBox();
    b.append(field('عنوان', t), dt.el, h('div', { class: 'sm mut', style: 'margin-bottom:10px' }, 'مبلغ و سود تغییر نمی‌کند. اگر اشتباه بود، خرید را از «گزارش» حذف و دوباره ثبت کن.'), err, h('button', { class: 'btn', onclick: () => { const x = dt.get(); if (!x) { err.textContent = 'تاریخ درست نیست.'; return; } d.title = t.value.trim() || d.title; d.due = x; save(); close(); render(); toast('ذخیره شد'); } }, 'ذخیره'));
  });
}
function billForm(bl) {
  sheet(bl ? 'ویرایش هزینه‌ی ثابت' : 'هزینه‌ی ثابت ماهانه', (b, close) => {
    const name = textIn('مثلاً کرایه خانه، قبض برق، قسط وام', bl && bl.name);
    const day = h('input', { type: 'text', inputmode: 'numeric', value: bl ? C.toFa(bl.day) : '', placeholder: 'روز ماه (۱ تا ۳۱)' }); const amt = moneyField('مبلغ معمول (اختیاری؛ قبض‌ها هر ماه فرق می‌کند)', bl && bl.amount); const err = errBox();
    b.append(field('اسم', name), field('هر ماه چندم؟', day), amt.el, err, h('button', {
      class: 'btn', onclick: () => {
        const dd = Math.round(C.num(day.value)); if (!name.value.trim()) { err.textContent = 'اسم را بنویس.'; return; } if (dd < 1 || dd > 31) { err.textContent = 'روز ماه بین ۱ تا ۳۱ باشد.'; return; }
        if (bl) { bl.name = name.value.trim(); bl.scope = 'home'; bl.day = dd; bl.amount = amt.get(); }
        else { S.bills.push({ id: C.uid(), name: name.value.trim(), scope: 'home', day: dd, amount: amt.get(), active: true, from: C.ym(today()) }); if (!S.cats.some(c => c.n === name.value.trim())) S.cats.push({ n: name.value.trim(), scope: 'home' }); }
        C.ensureBills(S, today()); save(); close(); render(); toast('ذخیره شد');
      },
    }, 'ذخیره'), bl ? h('div', null, h('div', { style: 'height:8px' }), h('button', { class: 'btn sec', onclick: () => { if (confirm('این هزینه‌ی ثابت حذف شود؟')) { S.bills = S.bills.filter(x => x.id !== bl.id); S.billItems = S.billItems.filter(x => x.bill !== bl.id || x.status === 'paid'); save(); close(); render(); } } }, 'حذف')) : '');
  });
}
function accountForm(a) {
  sheet(a ? a.name : 'حساب جدید', (b, close) => {
    const R = C.compute(S, today()); const name = textIn('مثلاً بانک ملی', a && a.name); const bal = moneyField(a ? 'موجودی واقعی همین الان' : 'موجودی فعلی', a ? R.bal[a.id] : 0); const err = errBox();
    b.append(field('اسم حساب', name), bal.el, a ? h('div', { class: 'sm mut', style: 'margin-bottom:10px' }, 'هر وقت موجودی واقعی با برنامه فرق داشت، همین‌جا درستش کن. برنامه خودش تنظیم می‌کند.') : '', err, h('button', {
      class: 'btn', onclick: () => {
        if (!name.value.trim()) { err.textContent = 'اسم را بنویس.'; return; }
        if (a) { a.opening = (a.opening || 0) + (bal.get() - R.bal[a.id]); a.name = name.value.trim(); }
        else S.accounts.push({ id: C.uid(), name: name.value.trim(), opening: bal.get() });
        save(); close(); render(); toast('ذخیره شد');
      },
    }, 'ذخیره'), a && S.accounts.length > 1 ? h('div', null, h('div', { style: 'height:8px' }), h('button', { class: 'btn sec', onclick: () => { if (S.tx.some(t => t.acc === a.id || t.from === a.id || t.to === a.id)) { toast('این حساب حرکت دارد؛ حذفش ممکن نیست.'); return; } if (confirm('حذف شود؟')) { S.accounts = S.accounts.filter(x => x.id !== a.id); save(); close(); render(); } } }, 'حذف حساب')) : '');
  });
}

/* ---------- صفحه‌ها ---------- */
function topBar(t, sub) { return h('div', { class: 'top' }, h('h1', null, t), h('span', null, sub || '')); }
function renderHome(R) {
  const el = h('div'); const m = R.month; const t = today();
  const box = (l, v) => h('div', { class: 'box' }, h('div', { class: 't' }, l), h('div', { class: 'v' }, num(v), ' ', h('small', null, 'تومان')));
  el.append(topBar('حسابداری', C.fmtDateLong(t)),
    h('div', { class: 'card hero' }, h('div', { class: 'lab' }, 'پول در دسترس (همه‌ی حساب‌ها و نقد)'), h('div', { class: 'big' }, num(R.total), h('small', null, 'تومان')), h('div', { class: 'words' }, C.fmtShort(R.total) + ' تومان'),
      h('div', { class: 'row' }, box('طلب از مشتری‌ها', R.receivable), box('تعهد ۳۰ روز آینده', R.next30)),
      h('div', { class: 'after' }, 'بعد از پرداخت تعهدات ۳۰ روز آینده می‌ماند: ', num(R.afterNext30, R.afterNext30 < 0 ? 'neg' : '')))
    , h('div', { class: 'grid' },
      [['buy', '🧾', 'خرج', () => expenseSheet()], ['sale', '＋', 'درآمد', incomeSheet], ['', '🛒', 'خرید', purchaseSheet], ['', '📒', 'نسیه', () => saleSheet()], ['pay', '⇣', 'دریافت از مشتری', () => cpaySheet()], ['', '⇄', 'انتقال', transferSheet]]
        .map(([c, ic, t2, f]) => h('button', { class: 'act ' + c, onclick: f }, h('i', null, ic), t2))),
    h('div', { class: 'section-entries' },
      h('button', { class: 'act ziggurat-entry', onclick: () => { tab = 'manzel'; window.scrollTo(0, 0); render(); } },
        h('i', { 'aria-hidden': 'true' }, '⌂'), 'خانه', h('span', { 'aria-hidden': 'true' }, '‹')),
      h('button', { class: 'act ziggurat-entry', onclick: () => { tab = 'ziggurat'; window.scrollTo(0, 0); render(); } },
        h('i', { 'aria-hidden': 'true' }, '▤'), 'زیگورات', h('span', { 'aria-hidden': 'true' }, '‹'))));
  if (needBackup()) el.append(h('div', { class: 'card bkb' }, h('div', null, h('b', null, '💾 پشتیبان امروز'), h('div', { class: 'sm' }, S.settings.lastBackup ? 'از آخرین پشتیبان (' + C.fmtDateLong(S.settings.lastBackup) + ') تغییر داشتی. با یک ضربه فایلش را در Files یا iCloud ذخیره کن.' : 'هنوز پشتیبان نگرفته‌ای. اطلاعات فقط روی همین گوشی است؛ یک فایل پشتیبان در Files یا iCloud ذخیره کن.')),
    h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: exportBackup }, 'گرفتن پشتیبان'), h('button', { class: 'btn sec', style: 'flex:0 0 auto;width:auto', onclick: () => { bkLater = true; render(); } }, 'بعداً'))));
  const adv = C.advice(S, t, R);
  el.append(h('h2', null, 'دستیار'), h('div', { class: 'card' }, adv.map(a => h('div', {
    class: 'adv ' + a.lvl + (a.act ? ' go' : ''), onclick: a.act ? () => { if (a.act === 'cust' && a.id) customerSheet(a.id); else if (a.act === 'rent') { tab = 'ziggurat'; zigguratTab = 'rent'; window.scrollTo(0, 0); render(); } else if (a.act === 'homeRent') { tab = 'manzel'; homeTab = 'rent'; window.scrollTo(0, 0); render(); } else { tab = a.act; render(); } } : null,
  }, h('span', { class: 'dot' }), h('span', null, a.text)))));
  el.append(h('h2', null, C.ymLabel(R.ym)), h('div', { class: 'card' },
    h('div', { class: 'kv' }, h('span', null, 'درآمد'), h('b', null, num(m.income))),
    h('div', { class: 'kv' }, h('span', null, 'خرج'), h('b', null, num(m.spend))),
    h('div', { class: 'kv sm mut' }, h('span', null, '· از این، خرج خانه'), h('span', null, num(C.homeMonth(S, R.ym).total))),
    h('div', { class: 'kv' }, h('span', null, 'باقی‌مانده'), h('b', null, num(m.net, m.net >= 0 ? 'pos' : 'negc')))));
  return el;
}
const normQ = s => C.normDigits(s).replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\u200c/g, ' ').trim().toLowerCase();
function renderCust(R) {
  const el = h('div'); el.append(topBar('مشتری‌ها', 'طلب کل: ' + C.fmtShort(R.receivable)));
  const sInp = h('input', { class: 'search', placeholder: 'جستجو (اسم، شماره یا متن یادداشت)…', value: search });
  const listBox = h('div');
  // دیرکرده: بدهکار و ۳۰ روز است پولی نداده؛ قول: موعد قولش امروز/فردا یا گذشته
  const isLate = c => { const r = R.cust[c.id]; return r.bal > 0 && C.diffDays(r.lastPay || r.first || today(), today()) >= 30; };
  const promDue = new Set(C.promises(S, today(), R).filter(x => x.days <= 1).map(x => x.cust.id));
  const CUST_F = [['', 'همه', () => true], ['owe', 'بدهکار', c => R.cust[c.id].bal > 0], ['late', 'دیرکرده', isLate], ['prom', 'سررسید قول', c => promDue.has(c.id)], ['cred', 'طلبکار', c => R.cust[c.id].bal < 0], ['zero', 'حساب صاف', c => R.cust[c.id].bal === 0]];
  const chips = h('div', { class: 'chips', style: 'flex-wrap:wrap;margin:0 0 10px' });
  const drawChips = () => {
    chips.innerHTML = '';
    CUST_F.forEach(([k, l, f]) => { const n = S.customers.filter(f).length; if (k && !n && custF !== k) return;
      chips.append(h('button', { class: 'chip' + (custF === k ? ' on' : ''), onclick: () => { custF = custF === k ? '' : k; drawChips(); draw(); } }, l + (k ? ' ' + C.toFa(n) : ''))); });
  };
  const draw = () => {
    listBox.innerHTML = ''; const q = normQ(search);
    const arr = S.customers.filter(c => (!custF || CUST_F.find(f => f[0] === custF)[2](c)) && (!q || normQ(c.name).includes(q) || normQ(c.phone).replace(/\s/g, '').includes(q.replace(/\s/g, '')) || custNotes(c.id).some(n => normQ(n.text).includes(q)))).sort((a, b) => (R.cust[b.id].bal - R.cust[a.id].bal) || byName(a, b));
    if (!arr.length) { listBox.append(h('div', { class: 'empty' }, S.customers.length ? custF ? 'در این دسته مشتری‌ای نیست.' : 'مشتری پیدا نشد.' : 'هنوز مشتری‌ای نداری. با دکمه‌ی «+ مشتری جدید» اضافه کن؛ می‌توانی بدهی قبلی‌اش را هم بنویسی.')); return; }
    listBox.append(h('div', { class: 'card list' }, arr.map(c => { const bl = R.cust[c.id].bal; const late = bl > 0 && C.diffDays(R.cust[c.id].lastPay || R.cust[c.id].first || today(), today()) >= 30;
      return h('div', { class: 'it', onclick: () => customerSheet(c.id) }, h('div', { class: 'm' }, h('b', null, c.name), h('span', { class: 'sm mut' }, (() => { const nn = custNotes(c.id), open = nn.filter(n => !n.done).length; return [nn.length ? '📝 ' + C.toFa(nn.length) + ' یادداشت' + (open && open < nn.length ? ' (' + C.toFa(open) + ' باز)' : '') : '', c.phone || c.note || ''].filter(Boolean).join(' • '); })())), promDue.has(c.id) ? h('span', { class: 'pill bad' }, 'قول') : late ? h('span', { class: 'pill warn' }, 'دیر کرده') : '', h('div', null, bl === 0 ? h('span', { class: 'mut' }, '—') : num(Math.abs(bl), bl > 0 ? 'negc' : 'pos')), h('span', { class: 'sm mut' }, bl > 0 ? 'بدهکار' : bl < 0 ? 'طلبکار' : '')); })));
  };
  sInp.addEventListener('input', () => { search = sInp.value; draw(); });
  el.append(h('div', { class: 'btns', style: 'margin-bottom:10px' }, h('button', { class: 'btn', onclick: () => customerForm() }, '+ مشتری جدید')), sInp, S.customers.length ? chips : '', listBox); drawChips(); draw(); return el;
}
function renderObl(R) {
  const el = h('div'); el.append(topBar('تعهدات', 'چک، بدهی و قبض‌ها'));
  el.append(h('div', { class: 'btns', style: 'margin-bottom:12px' }, h('button', { class: 'btn sec sm', onclick: () => chequeForm() }, '+ چک'), h('button', { class: 'btn sec sm', onclick: purchaseSheet }, '+ خرید قسطی'), h('button', { class: 'btn sec sm', onclick: () => billForm() }, '+ هزینه‌ی ثابت')));
  const groups = [['سررسید گذشته', o => o.days < 0, 'bad'], ['۷ روز آینده', o => o.days >= 0 && o.days <= 7, 'warn'], ['تا ۳۰ روز آینده', o => o.days > 7 && o.days <= 30, ''], ['بعدتر', o => o.days > 30, '']];
  let any = false;
  groups.forEach(([t, f, cls]) => {
    const arr = R.obl.filter(f); if (!arr.length) return; any = true;
    el.append(h('h2', null, t + ' — ' + C.fmtShort(arr.reduce((a, o) => a + o.amount, 0))), h('div', { class: 'card list' }, arr.map(o => h('div', { class: 'it', onclick: () => payObl(o) },
      h('div', { class: 'm' }, h('b', null, o.title), h('span', { class: 'sm mut' }, C.fmtDate(o.due) + ' • ' + C.relDays(o.days))),
      h('div', null, o.known ? num(o.amount) : h('span', { class: 'mut sm' }, 'مبلغ نامشخص')), h('span', { class: 'pill ' + (o.days < 0 ? 'bad' : cls) }, ({ cheque: 'چک', debt: 'بدهی', ziggurat: 'زیگورات', bill: 'قبض', rent: 'کرایه' })[o.kind])))));
  });
  if (!any) el.append(h('div', { class: 'empty' }, 'تعهدی ثبت نشده. چک‌های داده‌شده، خریدهای قسطی، کرایهٔ مغازه و خانه و قبض‌های ثابت ماهانه اینجا می‌آیند و قبل از سررسید یادآوری می‌شوند.'));
  el.append(h('div', { class: 'sm mut', style: 'margin-top:8px' }, 'روی هر مورد بزن تا «پرداخت شد» را ثبت کنی.'));
  return el;
}
/* ---------- سود پروژه‌ها ---------- */
const profitColor = n => n < 0 ? 'negc' : n > 0 ? 'pos' : '';
function saveProjects(projects) {
  const previous = S.projects;
  S.projects = projects;
  if (!save()) { S.projects = previous; return false; }
  render();
  return true;
}
function projectForm(project) {
  sheet(project ? 'ویرایش پروژه' : 'پروژهٔ جدید', (b, close) => {
    const name = textIn('مثلاً تولید محتوای پاییز', project?.name);
    name.setAttribute('aria-label', 'نام پروژه');
    const err = errBox();
    const back = () => { close(); if (project) projectSheet(project.id); else projectsSheet(); };
    const submit = () => {
      const value = name.value.trim();
      if (!value) { err.textContent = 'نام پروژه را بنویس.'; return; }
      if (S.projects.some(p => p.id !== project?.id && normQ(p.name) === normQ(value))) {
        err.textContent = 'پروژه‌ای با این نام وجود دارد.'; return;
      }
      const updated = project ? S.projects.map(p => p.id === project.id ? { ...p, name: value } : p)
        : [...S.projects, { id: C.uid(), name: value }];
      if (!saveProjects(updated)) return;
      back(); toast('پروژه ذخیره شد');
    };
    name.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) submit(); });
    const canDelete = project && !S.tx.some(t => t.project === project.id);
    b.append(field('نام پروژه', name), err, h('button', { class: 'btn', onclick: submit }, 'ذخیرهٔ پروژه'),
      h('div', { class: 'btns', style: 'margin-top:8px' },
        h('button', { class: 'btn sec', onclick: back }, 'برگشت'),
        canDelete ? h('button', { class: 'btn sec negc', onclick: () => {
          if (S.tx.some(t => t.project === project.id)) { err.textContent = 'این پروژه ثبت مالی دارد.'; return; }
          if (!confirm('پروژهٔ «' + project.name + '» حذف شود؟')) return;
          if (saveProjects(S.projects.filter(p => p.id !== project.id))) { close(); projectsSheet(); toast('پروژه حذف شد'); }
        } }, 'حذف پروژه') : ''));
  });
}
function projectsSheet() {
  const stats = C.projectStats(S);
  sheet('سود پروژه‌ها', (b, close) => {
    b.append(h('button', { class: 'btn', onclick: () => { close(); projectForm(); } }, '+ پروژهٔ جدید'));
    if (!S.projects.length) {
      b.append(h('div', { class: 'empty' }, 'برای شروع یک پروژه بساز و دریافت‌ها و هزینه‌هایش را به آن وصل کن.'));
      return;
    }
    b.append(h('div', { class: 'card list project-list' }, S.projects.slice().sort(byName).map(p => {
      const result = stats.get(p.id);
      return h('button', { class: 'it', onclick: () => { close(); projectSheet(p.id); } },
        h('span', { class: 'm' }, h('b', null, p.name), h('span', { class: 'sm mut' }, C.toFa(result.rows.length) + ' ثبت')),
        h('span', { class: 'sm' }, num(result.net, profitColor(result.net)), ' تومان'));
    })));
  });
}
function projectSheet(id) {
  const project = S.projects.find(p => p.id === id);
  if (!project) return;
  const result = C.projectStats(S).get(id);
  const rows = result.rows.sort((a, b) => (b.t.date || '').localeCompare(a.t.date || ''));
  sheet(project.name, (b, close) => {
    const total = (label, amount, color) => h('div', { class: 'kv' }, h('span', null, label),
      h('b', null, num(amount, color), ' ', h('small', { class: 'mut' }, 'تومان')));
    b.append(h('div', { class: 'card' },
      total('دریافتی خالص', result.income), total('هزینهٔ پرداخت‌شده', result.spend),
      total('سود / زیان نقدی', result.net, profitColor(result.net)),
      h('div', { class: 'sm mut' }, 'دریافت‌های ثبت‌شده پس از کسر بازپرداخت، منهای هزینه‌های پرداخت‌شده. خریدهای ثبت‌شده به‌عنوان دارایی در هزینه نمی‌آیند.')),
      h('div', { class: 'btns' },
        h('button', { class: 'btn sec sm', onclick: () => { close(); projectsSheet(); } }, 'همهٔ پروژه‌ها'),
        h('button', { class: 'btn sec sm', onclick: () => { close(); projectForm(project); } }, 'ویرایش پروژه')),
      h('h2', { style: 'margin-top:14px' }, 'ثبت‌های پروژه'));
    if (!rows.length) {
      b.append(h('div', { class: 'empty' }, 'موقع ثبت درآمد، دریافت یا خرج، نام این پروژه را انتخاب کن. برای ثبت‌های قبلی، ردیف را در گزارش ویرایش کن.'));
      return;
    }
    b.append(h('div', { class: 'card list project-list' }, rows.map(({ t, impact }) => {
      const info = txInfo(t);
      return h('button', { class: 'it', onclick: () => { close(); txSheet(t, () => projectSheet(id)); } },
        h('span', { 'aria-hidden': 'true' }, info.ic), h('span', { class: 'm' }, h('b', null, info.title),
          h('span', { class: 'sm mut' }, [C.fmtDate(t.date), t.note].filter(Boolean).join(' • '))),
        impact ? h('span', { class: 'sm' }, num(impact, profitColor(impact)), ' تومان') : h('span', { class: 'sm mut' }, 'بدون اثر در سود'));
    })));
  });
}
function cashFlowChart(firstMonth) {
  const series = Array.from({ length: 6 }, (_, i) => {
    const ym = C.ymShift(firstMonth, i);
    const { income, spend } = C.monthStats(S, ym);
    return { ym, income, spend };
  });
  const amounts = series.flatMap(m => [m.income, m.spend]);
  const max = Math.max(1, ...amounts.map(Math.abs));
  const digits = Math.max(...amounts.map(amount => C.fmt(amount).length));
  const bar = (label, amount, kind) => h('span', { class: 'flow-line' },
    h('span', { class: 'flow-track', 'aria-hidden': 'true' }, h('span', { class: kind, style: 'width:' + (Math.abs(amount) / max * 100) + '%' })),
    h('span', { class: 'num', title: label + ' ' + C.fmt(amount) + ' تومان' }, C.fmt(amount)));
  return h('section', { class: 'card flow-chart', 'aria-label': 'نمودار درآمد و خرج شش ماه اخیر', style: '--flow-value-width:' + (digits + 1) + 'ch' },
    h('h2', null, 'درآمد و خرج ۶ ماه اخیر'),
    h('div', { class: 'flow-legend sm' }, h('span', null, h('i', { class: 'flow-income' }), 'درآمد'), h('span', null, h('i', { class: 'flow-spend' }), 'خرج'), h('span', { class: 'mut' }, 'تومان')),
    series.map(({ ym, income, spend }) => h('button', {
      class: 'flow-month', 'aria-pressed': String(repYM === ym),
      'aria-label': C.ymLabel(ym) + '، درآمد ' + C.fmt(income) + ' تومان، خرج ' + C.fmt(spend) + ' تومان',
      onclick: () => { repYM = ym; render(); $('.flow-month[aria-pressed="true"]').focus({ preventScroll: true }); },
    }, h('b', null, C.ymLabel(ym)), h('span', { class: 'flow-bars' }, bar('درآمد', income, 'flow-income'), bar('خرج', spend, 'flow-spend')))));
}
function renderReport(R) {
  const el = h('div'); const m = C.monthStats(S, repYM); el.append(topBar('گزارش'));
  el.append(h('button', { class: 'btn sec', style: 'margin-bottom:10px', onclick: projectsSheet }, 'سود پروژه‌ها'));
  el.append(h('div', { class: 'mn' }, h('button', { onclick: () => { repYM = C.ymShift(repYM, 1); render(); } }, '›'), h('b', null, C.ymLabel(repYM)), h('button', { onclick: () => { repYM = C.ymShift(repYM, -1); render(); } }, '‹')));
  const kv = (l, v, cls) => h('div', { class: 'kv' }, h('span', null, l), h('b', null, num(v, cls)));
  el.append(h('div', { class: 'card' }, kv('درآمد', m.income), kv('خرج', -m.spend), h('div', { class: 'kv' }, h('span', null, 'باقی‌مانده'), h('b', null, num(m.net, m.net >= 0 ? 'pos' : 'negc'))),
    m.income > 0 && m.spend > m.income ? h('div', { class: 'err', style: 'margin-top:6px' }, 'خرج این ماه از درآمدش بیشتر است.') : ''));
  el.append(cashFlowChart(C.ymShift(R.ym, -5)));
  const cl = (title, o) => { const e = Object.entries(o).sort((a, b) => b[1] - a[1]); if (!e.length) return ''; return [h('h2', null, title), h('div', { class: 'card' }, e.map(([k, v]) => h('div', { class: 'kv' }, h('span', null, k), h('b', null, num(v)))))]; };
  el.append(...[].concat(cl('خرج‌ها به تفکیک', m.cats), cl('درآمدها', m.incomes)).filter(Boolean));
  el.append(h('h2', null, 'حساب‌ها'), h('div', { class: 'card' }, S.accounts.map(a => h('div', { class: 'kv' }, h('span', null, a.name), h('b', null, num(R.bal[a.id], R.bal[a.id] < 0 ? 'negc' : ''))))));
  el.append(txFinder());
  el.append(h('div', { class: 'btns', style: 'margin-top:10px' }, h('button', { class: 'btn sec', onclick: exportCSV }, 'خروجی جدول (CSV برای Excel)')));
  return el;
}
/* ---------- جستجو و فیلتر ثبت‌ها (در گزارش) ---------- */
const TX_TYPES = [['', 'همه'], ['spend', 'خرج و خرید'], ['income', 'درآمد'], ['cust', 'مشتری‌ها'], ['transfer', 'انتقال']];
const typeOf = t => ['expense', 'purchase', 'chq', 'dpay'].includes(t.t) ? 'spend' : t.t === 'income' ? 'income' : ['sale', 'cpay', 'copen', 'return'].includes(t.t) ? 'cust' : t.t === 'transfer' ? 'transfer' : '';
function txMatch(t, q, project) {
  const i = txInfo(t), a = Math.round(txAmt(t) || 0);
  const text = normQ([i.title, i.sub, t.note, t.cat, t.title, txCust(t), project, C.fmtDate(t.date)].filter(Boolean).join(' '));
  if (text.includes(q)) return true;
  const qd = q.replace(/[^\d]/g, ''); // جستجوی مبلغ: «۱۲۰۰۰۰» یا «۱۲۰٬۰۰۰»
  return qd.length >= 2 && qd === q.replace(/[\s٬,]/g, '') && String(a).includes(qd);
}
function txFinder() {
  const box = h('div'), listBox = h('div');
  const inp = h('input', { class: 'search', type: 'search', placeholder: 'جستجو: اسم، پروژه، مبلغ، دسته یا یادداشت…', value: RF.q });
  const purchaseFor = C.purchaseLookup(S);
  const txProjectName = t => projectName((purchaseFor(t) || t).project);
  const chips = h('div', { class: 'chips', style: 'flex-wrap:wrap;margin:0 0 8px' });
  const drawChips = () => {
    chips.innerHTML = '';
    TX_TYPES.forEach(([k, l]) => chips.append(h('button', { class: 'chip' + (RF.type === k ? ' on' : ''), onclick: () => { RF.type = k; RF.n = 40; drawChips(); draw(); } }, l)));
    chips.append(h('button', { class: 'chip' + (RF.all ? ' on' : ''), onclick: () => { RF.all = !RF.all; RF.n = 40; drawChips(); draw(); } }, RF.all ? '✓ همه‌ی ماه‌ها' : 'فقط ' + C.ymLabel(repYM)));
  };
  const draw = () => {
    listBox.innerHTML = '';
    const q = normQ(RF.q);
    const arr = S.tx.filter(t => (RF.all || (t.date && C.ym(t.date) === repYM)) && (!RF.type || typeOf(t) === RF.type) && (!q || txMatch(t, q, txProjectName(t))))
      .sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
    if (!arr.length) { listBox.append(h('div', { class: 'empty' }, S.tx.length ? 'چیزی پیدا نشد.' : 'هنوز چیزی ثبت نشده.')); return; }
    if (q || RF.type) {
      const sum = arr.reduce((a, t) => a + (txAmt(t) || 0), 0);
      listBox.append(h('div', { class: 'sm mut', style: 'margin:0 2px 8px' }, C.toFa(arr.length) + ' ثبت • جمع ', num(sum), ' تومان'));
    }
    listBox.append(h('div', { class: 'card list' }, arr.slice(0, RF.n).map(t => {
      const i = txInfo(t);
      const details = [C.fmtDate(t.date), i.sub, t.note && !i.sub.includes(t.note) ? t.note : '', txProjectName(t), t.receipt ? '📎 رسید' : ''];
      return h('div', { class: 'it', style: 'cursor:pointer', onclick: () => txSheet(t) }, h('span', null, i.ic),
        h('div', { class: 'm' }, h('b', null, i.title), h('span', { class: 'sm mut' }, details.filter(Boolean).join(' • '))),
        num(i.amt, i.sg === '+' ? 'pos' : i.sg === '-' ? 'negc' : ''),
        h('button', { class: 'x', title: 'حذف', onclick: e => { e.stopPropagation(); if (confirm(t.t === 'purchase' ? 'این خرید و پرداخت‌ها و چک‌هایش حذف شود؟' : 'این ثبت حذف شود؟')) deleteTx(t.id); } }, '✕'));
    })));
    if (arr.length > RF.n) listBox.append(h('button', { class: 'btn sec sm', style: 'margin-top:-4px', onclick: () => { RF.n += 60; draw(); } }, 'نمایش بیشتر (' + C.toFa(arr.length - RF.n) + ' مورد دیگر)'));
  };
  inp.addEventListener('input', () => { RF.q = inp.value; RF.n = 40; draw(); });
  drawChips(); draw();
  box.append(h('h2', null, 'ثبت‌ها'), inp, chips, h('div', { class: 'sm mut', style: 'margin:0 2px 8px' }, 'برای ویرایش روی هر ردیف بزن.'), listBox);
  return box;
}
function renderSettings(R) {
  const el = h('div'); el.append(topBar('تنظیمات'));
  el.append(h('h2', null, 'حساب‌ها و موجودی'), h('div', { class: 'card list' }, S.accounts.map(a => h('div', { class: 'it', onclick: () => accountForm(a) }, h('div', { class: 'm' }, h('b', null, a.name)), num(R.bal[a.id]), h('span', { class: 'sm mut' }, 'ویرایش'))),
    h('div', { class: 'it', onclick: () => accountForm() }, h('b', { style: 'color:var(--acc)' }, '+ حساب جدید'))),
    h('div', { class: 'sm mut', style: 'margin:-4px 2px 12px' }, 'اول از همه موجودی واقعی هر حساب و پول نقدت را اینجا درست کن.'));
  el.append(h('h2', null, 'هزینه‌های ثابت ماهانه'), h('div', { class: 'card list' }, S.bills.map(b => h('div', { class: 'it', onclick: () => billForm(b) }, h('div', { class: 'm' }, h('b', null, b.name), h('span', { class: 'sm mut' }, 'هر ماه روز ' + C.toFa(b.day))), b.amount ? num(b.amount) : '')), h('div', { class: 'it', onclick: () => billForm() }, h('b', { style: 'color:var(--acc)' }, '+ هزینه‌ی ثابت جدید'))));
  el.append(h('h2', null, 'پشتیبان و امنیت'), h('div', { class: 'card' },
    h('div', { class: 'sm mut', style: 'margin-bottom:8px' }, S.settings.lastBackup ? 'آخرین پشتیبان: ' + C.fmtDateLong(S.settings.lastBackup) : 'هنوز پشتیبان نگرفته‌ای.'),
    h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: exportBackup }, 'گرفتن پشتیبان'), h('button', { class: 'btn sec', onclick: importBackup }, 'بازگردانی از فایل')),
    h('div', { style: 'height:10px' }), h('div', { class: 'btns' }, h('button', { class: 'btn sec', onclick: setPin }, S.settings.pin ? 'تغییر یا حذف رمز' : 'گذاشتن رمز قفل'))));
  el.append(h('h2', null, 'نسخه‌های خودکار (۷ روز آخر)'), snapList(), h('div', { class: 'sm mut', style: 'margin:-4px 2px 12px' }, 'برنامه هر روز خودش یک نسخه از اطلاعات را روی همین گوشی نگه می‌دارد. اگر چیزی اشتباهی پاک یا خراب شد، از اینجا برگردان. این جای پشتیبان فایلی را نمی‌گیرد؛ اگر گوشی عوض شود این نسخه‌ها هم می‌روند.'));
  el.append(h('h2', null, 'نصب روی گوشی'), h('div', { class: 'card sm' }, 'در Safari دکمه‌ی اشتراک‌گذاری را بزن، بعد «Add to Home Screen». بعد از آن مثل یک اپ و بدون اینترنت کار می‌کند. داده‌ها فقط روی همین گوشی می‌مانند، پس پشتیبان را فراموش نکن.'));
  el.append(h('div', { class: 'btns', style: 'margin-top:14px' }, h('button', { class: 'btn red sm', onclick: () => { if (confirm('همه‌ی اطلاعات پاک شود؟ این کار برگشت ندارد.') && confirm('مطمئنی؟ اول پشتیبان گرفته‌ای؟')) { S = C.newState(); save(); render(); toast('پاک شد'); } } }, 'پاک کردن همه‌ی اطلاعات')));
  return el;
}
/* ---------- پشتیبان ---------- */
async function shareOrDownload(file, title) {
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return false; } }
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: file.name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return 'downloaded';
}
async function sendBackup(file) {
  const r = await shareOrDownload(file, 'پشتیبان حسابداری');
  // در برنامه‌ی نصب‌شده روی آیفون، دانلود معمولاً جایی ذخیره نمی‌شود؛ فقط اشتراک موفق حساب است
  if (r === 'shared' || (r === 'downloaded' && !navigator.standalone)) { S.settings.lastBackup = today(); S.settings.lastBackupAt = Date.now(); save(true); render(); toast('پشتیبان گرفته شد ✓ فایل را در Files یا iCloud نگه دار.'); }
  else if (r === 'downloaded') toast('اگر فایل ذخیره نشد، برنامه را در Safari باز کن و دوباره پشتیبان بگیر.', null, null, 6000);
}
function fileDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
function exportBackup() {
  const state = JSON.parse(JSON.stringify(S));
  const ids = [...receiptIds(state)];
  const file = () => new File([JSON.stringify(state)], 'accounting-backup-' + today() + '.json', { type: 'application/json' });
  if (!ids.length) { sendBackup(file()); return; }
  // فایل پیش از لمس دکمه آماده می‌شود تا در آیفون بتوان آن را با همان لمس فرستاد.
  sheet('پشتیبان حسابداری', (b, close) => {
    let backup;
    const status = h('div', { class: 'sm mut', role: 'status' }, 'در حال آماده‌سازی پشتیبان همراه عکس‌ها…');
    const send = h('button', { class: 'btn', disabled: true, onclick: () => { close(); sendBackup(backup); } }, 'ذخیره یا ارسال پشتیبان');
    b.append(status, send);
    (async () => {
      try {
        state.receiptFiles = [];
        for (const id of ids) {
          const blob = await IDB.get('imgs', id);
          if (!blob) { status.textContent = 'یکی از عکس‌های رسید روی دستگاه پیدا نشد.'; return; }
          state.receiptFiles.push([id, await fileDataURL(blob)]);
        }
        backup = file();
        status.textContent = 'پشتیبان با ' + C.toFa(ids.length) + ' عکس آماده است.';
        send.disabled = false;
      } catch (e) { status.textContent = 'ساخت پشتیبان همراه عکس‌ها ممکن نبود.'; }
    })();
  });
}
function restoreReceiptFiles(data, state) {
  const ids = receiptIds(state);
  if (!ids.size) return [];
  const files = new Map(data.receiptFiles);
  const remap = new Map();
  const entries = [];
  for (const id of ids) {
    const url = files.get(id);
    const prefix = 'data:image/jpeg;base64,';
    if (typeof url !== 'string' || !url.startsWith(prefix)) throw new Error('Missing receipt photo');
    const bytes = Uint8Array.from(atob(url.slice(prefix.length)), ch => ch.charCodeAt(0));
    if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) throw new Error('Invalid receipt image');
    const next = receiptId();
    remap.set(id, next); entries.push([next, new Blob([bytes], { type: 'image/jpeg' })]);
  }
  state.tx.forEach(t => { if (t.receipt) t.receipt = remap.get(t.receipt); });
  state.leases.forEach(l => { if (l.photos) l.photos = l.photos.map(id => remap.get(id)); });
  return entries;
}
function importBackup() {
  const inp = h('input', { type: 'file', accept: '.json,application/json', onchange: async () => {
    const f = inp.files[0]; if (!f) return;
    let state, entries;
    try {
      const data = JSON.parse(await f.text());
      if (!data || !Array.isArray(data.accounts) || !Array.isArray(data.tx)) throw new Error('Invalid backup');
      state = C.migrate(data);
      entries = restoreReceiptFiles(data, state);
      delete state.receiptFiles;
    } catch (e) { toast('این فایل پشتیبان معتبر نیست.'); return; }
    if (!confirm('اطلاعات فعلی با این پشتیبان جایگزین شود؟')) return;
    const previous = S;
    const editedAt = S.settings.editedAt;
    try { if (entries.length) await IDB.putImages(entries); }
    catch (e) { toast('بازیابی عکس‌های پشتیبان ممکن نبود.'); return; }
    if (S !== previous || S.settings.editedAt !== editedAt) { toast('اطلاعات تغییر کرد. دوباره بازگردانی کن.'); return; }
    S = state;
    if (!save()) { S = previous; return; }
    render(); toast('بازگردانی شد');
  } }); inp.click();
}
async function exportCSV() {
  const rows = [['تاریخ', 'نوع', 'شرح', 'مبلغ', 'حساب', 'مشتری']]; const T = { income: 'درآمد', sale: 'نسیه/فروش', cpay: 'دریافت', return: 'برگشت', copen: 'مانده قبلی', expense: 'خرج', purchase: 'خرید', chq: 'چک', dpay: 'پرداخت بدهی', transfer: 'انتقال' };
  S.tx.slice().sort((a, b) => a.date < b.date ? -1 : 1).forEach(t => { const i = txInfo(t); rows.push([C.normDigits(C.fmtDate(t.date)), T[t.t] || t.t, i.title, Math.round(i.amt), t.acc || t.from ? accName(t.acc || t.from) : '', C.isZigguratPurchase(t) ? supplierName(t.supplier) : txCust(t)]); });
  const csv = '\ufeff' + rows.map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\n');
  await shareOrDownload(new File([csv], 'accounting-' + today() + '.csv', { type: 'text/csv' }), 'حسابداری');
}

/* ---------- انبار IndexedDB: نسخه‌های خودکار و عکس‌ها ---------- */
const IDB = (() => {
  let p = null;
  const open = () => p || (p = new Promise((res, rej) => {
    if (!window.indexedDB) { rej(new Error('no idb')); return; }
    const r = indexedDB.open('accounting_db', 1);
    r.onupgradeneeded = () => { const d = r.result; for (const n of ['snaps', 'kv', 'imgs']) if (!d.objectStoreNames.contains(n)) d.createObjectStore(n); };
    r.onsuccess = () => res(r.result); r.onerror = () => { p = null; rej(r.error); };
  }));
  const tx = (store, mode, fn) => open().then(d => new Promise((res, rej) => {
    const t = d.transaction(store, mode), q = fn(t.objectStore(store));
    t.oncomplete = () => res(q ? q.result : undefined); t.onerror = t.onabort = () => rej(t.error);
  }));
  return {
    get: (st, k) => tx(st, 'readonly', s => s.get(k)),
    put: (st, k, v) => tx(st, 'readwrite', s => { s.put(v, k); }),
    putImages: entries => tx('imgs', 'readwrite', s => { entries.forEach(([id, blob]) => s.put(blob, id)); }),
    del: (st, k) => tx(st, 'readwrite', s => { s.delete(k); }),
    keys: st => tx(st, 'readonly', s => s.getAllKeys()),
  };
})();

/* ---------- عکس رسید هر ثبت ---------- */
const receiptId = () => Date.now() + '-' + C.uid();
// عکس‌های رسید هر ثبت و عکس‌های قرارداد کرایه
const receiptIds = state => new Set([...state.tx.map(t => t.receipt), ...(state.leases || []).flatMap(l => l.photos || [])].filter(Boolean));
async function shrinkReceipt(file, maxSide = 1600) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = url; });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.86));
    if (!blob) throw new Error('JPEG encoding failed');
    return blob;
  } finally { URL.revokeObjectURL(url); }
}
function receiptField(t) {
  const actions = h('div', { class: 'btns' });
  const status = h('div', { class: 'sm mut', role: 'status' });
  const picker = h('input', { type: 'file', accept: 'image/*', hidden: true });
  const box = field('عکس رسید یا فیش', picker, actions, status);
  let busy = false;
  const isOpen = () => S.tx.includes(t) && box.closest('.ov')?.classList.contains('open');
  const updateReceipt = id => {
    const old = t.receipt;
    if (id) t.receipt = id; else delete t.receipt;
    if (!save()) { if (old) t.receipt = old; else delete t.receipt; return false; }
    render();
    return true;
  };
  const view = async () => {
    const id = t.receipt;
    try {
      const blob = await IDB.get('imgs', id);
      if (!isOpen() || t.receipt !== id) return;
      if (!blob) { status.textContent = 'این عکس روی دستگاه پیدا نشد.'; return; }
      sheet('عکس رسید', b => {
        const url = URL.createObjectURL(blob);
        const img = h('img', { class: 'receipt-image', alt: 'عکس رسید یا فیش واریزی', src: url });
        const release = () => URL.revokeObjectURL(url);
        img.addEventListener('load', release, { once: true });
        img.addEventListener('error', release, { once: true });
        b.append(img);
        return hidden => { if (!hidden) release(); };
      });
    } catch (e) { status.textContent = 'باز کردن عکس ممکن نبود.'; }
  };
  const draw = () => {
    box.setAttribute('aria-busy', String(busy));
    actions.replaceChildren(
      h('button', { class: 'btn sec sm', disabled: busy, onclick: () => picker.click() }, t.receipt ? 'تعویض عکس' : 'افزودن عکس'),
      t.receipt ? h('button', { class: 'btn sec sm', disabled: busy, onclick: view }, 'دیدن عکس') : '',
      t.receipt ? h('button', { class: 'btn sec sm negc', disabled: busy, onclick: () => {
        if (confirm('عکس این ثبت حذف شود؟') && updateReceipt('')) { status.textContent = 'عکس حذف شد.'; draw(); }
      } }, 'حذف عکس') : '');
  };
  picker.addEventListener('change', async () => {
    const file = picker.files[0]; picker.value = '';
    if (!file || busy || !isOpen()) return;
    const old = t.receipt;
    busy = true; draw(); status.textContent = 'در حال آماده‌سازی عکس…';
    try {
      const blob = await shrinkReceipt(file);
      if (!isOpen() || t.receipt !== old) return;
      const id = receiptId();
      await IDB.put('imgs', id, blob);
      if (!isOpen() || t.receipt !== old) return;
      status.textContent = updateReceipt(id) ? 'عکس ذخیره شد.' : 'عکس ذخیره نشد.';
    } catch (e) { status.textContent = 'عکس ذخیره نشد. یک عکس JPG یا PNG امتحان کن.'; }
    finally { busy = false; draw(); }
  });
  draw();
  return box;
}

const hasData = () => !!(S.tx.length || S.customers.length || S.suppliers.length || S.cheques.length || S.debts.length || S.notes.length || S.projects.length || S.leases.length || S.accounts.some(a => +a.opening));
let bkLater = false;
// بنر پشتیبان: اگر از آخرین پشتیبان چیزی عوض شده و امروز هنوز پشتیبان نگرفته
const needBackup = () => !bkLater && hasData() && S.settings.lastBackup !== today() && (!S.settings.lastBackup || (S.settings.editedAt || 0) > (S.settings.lastBackupAt || 0));
const SNAP_KEEP = 7, isDayKey = k => /^\d{4}-\d{2}-\d{2}$/.test(k);
const snapOf = () => ({ at: Date.now(), data: JSON.stringify(S), n: S.tx.length, c: S.customers.length });
async function pruneReceipts(snapshotKeys) {
  // عکس‌های جایگزین یا حذف‌شده تا وقتی نسخه‌ای به آن‌ها اشاره می‌کند باقی می‌مانند.
  const ids = await IDB.keys('imgs');
  if (!ids.length) return;
  const keep = new Set();
  for (const key of snapshotKeys) {
    const snapshot = await IDB.get('snaps', key);
    if (snapshot) receiptIds(JSON.parse(snapshot.data)).forEach(id => keep.add(id));
  }
  receiptIds(load()).forEach(id => keep.add(id));
  receiptIds(S).forEach(id => keep.add(id));
  const previous = new Map((await IDB.get('kv', 'unusedReceipts')) || []);
  const now = Date.now(), cutoff = now - (SNAP_KEEP + 1) * 864e5, pending = [];
  for (const id of ids) {
    if (keep.has(id)) continue;
    const since = previous.get(id) || now;
    if (since < cutoff) await IDB.del('imgs', id);
    else pending.push([id, since]);
  }
  if (pending.length || previous.size) await IDB.put('kv', 'unusedReceipts', pending);
}
async function dailySnap() {
  try {
    const d = today(), keys = (await IDB.keys('snaps')).filter(isDayKey);
    if (hasData() && !keys.includes(d)) { await IDB.put('snaps', d, snapOf()); keys.push(d); }
    keys.sort().reverse();
    for (const k of keys.slice(SNAP_KEEP)) await IDB.del('snaps', k);
    await pruneReceipts(keys.slice(0, SNAP_KEEP));
  } catch (e) { /* مرورگر IndexedDB نداد؛ بقیه‌ی برنامه کار می‌کند */ }
}
function snapList() {
  const box = h('div', { class: 'card list' }, h('div', { class: 'sm mut' }, '…'));
  (async () => {
    let keys = [];
    try { keys = (await IDB.keys('snaps')).filter(isDayKey).sort().reverse(); } catch (e) { box.innerHTML = ''; box.append(h('div', { class: 'sm mut' }, 'این مرورگر نسخه‌ی خودکار را پشتیبانی نمی‌کند.')); return; }
    const rows = [];
    for (const k of keys) { const v = await IDB.get('snaps', k).catch(() => null); if (v) rows.push([k, v]); }
    box.innerHTML = '';
    if (!rows.length) { box.append(h('div', { class: 'sm mut' }, 'هنوز نسخه‌ای نیست. از فردا هر روز یکی ساخته می‌شود.')); return; }
    rows.forEach(([k, v]) => box.append(h('div', { class: 'it' }, h('div', { class: 'm' }, h('b', null, (k === today() ? 'امروز، ' : '') + C.fmtDateLong(k)), h('span', { class: 'sm mut' }, 'ساعت ' + C.toFa(new Date(v.at).toTimeString().slice(0, 5)) + ' • ' + C.toFa(v.n) + ' ثبت، ' + C.toFa(v.c || 0) + ' مشتری')),
      h('button', { class: 'btn sec sm', style: 'width:auto', onclick: () => restoreSnap(k, v) }, 'برگرداندن'))));
  })();
  return box;
}
async function restoreSnap(k, v) {
  if (!confirm('همه‌ی اطلاعات به حالت ' + C.fmtDateLong(k) + ' برگردد؟ چیزهایی که بعد از آن ثبت شده پاک می‌شود.')) return;
  const prev = S;
  try { await IDB.put('snaps', 'undo', snapOf()); } catch (e) { /* ignore */ }
  const st = C.migrate(JSON.parse(v.data)); st.settings = S.settings; S = st; save(); render();
  toast('برگشت به نسخه‌ی ' + C.fmtDateLong(k), () => { S = prev; save(); render(); }, 'پشیمان شدم', 10000);
}

/* ---------- قفل ---------- */
async function sha(s) { try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('acc|' + s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); } catch (e) { return 'x' + btoa(unescape(encodeURIComponent(s))); } }
function setPin() {
  sheet('رمز قفل', (b, close) => {
    const p1 = h('input', { type: 'password', inputmode: 'numeric', placeholder: 'رمز جدید (حداقل ۴ رقم)' }), err = errBox();
    b.append(field('رمز', p1), err, h('button', { class: 'btn', onclick: async () => { const v = C.normDigits(p1.value); if (v.length < 4) { err.textContent = 'حداقل ۴ رقم.'; return; } S.settings.pin = await sha(v); save(); close(); toast('رمز گذاشته شد'); } }, 'ذخیره'),
      S.settings.pin ? h('div', null, h('div', { style: 'height:8px' }), h('button', { class: 'btn sec', onclick: () => { S.settings.pin = null; save(); close(); toast('رمز برداشته شد'); } }, 'برداشتن رمز')) : '');
  });
}
function showLock() {
  if (!S.settings.pin || $('#lock')) return;
  const inp = h('input', { type: 'password', inputmode: 'numeric', autocomplete: 'off' }), err = errBox();
  const go = async () => { if (await sha(C.normDigits(inp.value)) === S.settings.pin) $('#lock').remove(); else { err.textContent = 'رمز اشتباه است.'; inp.value = ''; } };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  document.body.append(h('div', { id: 'lock' }, h('h1', null, 'حسابداری'), h('div', { class: 'mut' }, 'رمز را وارد کن'), inp, err, h('button', { class: 'btn', style: 'max-width:220px', onclick: go }, 'باز کردن')));
  sleep0(() => inp.focus());
}
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); openSheetSavers.forEach(f => f(true)); return; }
  dailySnap(); if (tab === 'home' && !$('.ov')) render(); // روز عوض شده باشد: نسخه‌ی تازه و بنر پشتیبان
  if (S && S.settings.pin && hiddenAt && Date.now() - hiddenAt > 60000) showLock();
});

/* ---------- نمایش اصلی ---------- */
const ICONS = {
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  cust: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-6 6.5-6s6.5 2.5 6.5 6M16 4.5a3.5 3.5 0 0 1 0 7M18 14c2.2.6 3.5 2.6 3.5 5"/>',
  obl: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  report: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
};
const TABS = [['home', 'اصلی'], ['cust', 'مشتری‌ها'], ['obl', 'تعهدات'], ['report', 'گزارش'], ['settings', 'تنظیمات']];
function render() {
  if (C.ensureBills(S, today())) save();
  const R = C.compute(S, today());
  const nav = $('#nav'); nav.innerHTML = '';
  TABS.forEach(([k, t]) => { const b = h('button', { class: k === tab ? 'on' : '', onclick: () => { tab = k; window.scrollTo(0, 0); render(); } }); b.innerHTML = '<svg viewBox="0 0 24 24">' + ICONS[k] + '</svg>'; b.append(t); if (k === 'obl') { const n = R.obl.filter(o => o.days <= 7).length; if (n) b.append(h('span', { class: 'badge' }, C.toFa(n))); } nav.append(b); });
  const app = $('#app'); const y = window.scrollY; app.innerHTML = '';
  app.append(({ home: renderHome, cust: renderCust, obl: renderObl, report: renderReport, settings: renderSettings, ziggurat: renderZiggurat, manzel: renderManzel })[tab](R));
  window.scrollTo(0, y);
}
function boot() {
  S = load(); try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { /* ignore */ }
  render(); showLock(); dailySnap();
  if ('serviceWorker' in navigator) {
    const had = !!navigator.serviceWorker.controller; let shown = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!had || shown) return; shown = true;
      toast('نسخه‌ی تازه‌ی برنامه آماده است.', () => location.reload(), 'به‌روز کن', 600000);
    });
    navigator.serviceWorker.register('sw.js').then(reg => {
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => { }); });
    }).catch(() => { });
  }
}
window.__acc = { get S() { return S; }, render, C }; // برای تست
boot();
