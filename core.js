'use strict';
/* Accounting — منطق خالص برنامه (بدون وابستگی به صفحه). تست‌شده با node. */
(function (root) {
  const C = {};
  const FA = '۰۱۲۳۴۵۶۷۸۹';
  const pad = n => String(n).padStart(2, '0');
  const div = (a, b) => ~~(a / b);
  const mod = (a, b) => a - ~~(a / b) * b;

  /* ---------- اعداد ---------- */
  C.toFa = s => String(s).replace(/[0-9]/g, d => FA[+d]);
  C.normDigits = s => String(s == null ? '' : s)
    .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
    .replace(/[٬,،]/g, '')
    .replace(/٫/g, '.');
  C.num = s => { const n = parseFloat(C.normDigits(s)); return isNaN(n) ? 0 : n; };
  // حساب داخل خانه‌ی مبلغ: «۱۵۰+۸۰»، «۲ میلیون و ۵۰۰ هزار»، «۳×۱۲۰ هزار». اگر نشد NaN.
  const MULT = { 'هزار': 1e3, 'میلیون': 1e6, 'میلیارد': 1e9 };
  C.isExpr = s => /[+\-*\/×÷x−–]|\sو\s|هزار|میلیون|میلیارد/.test(C.normDigits(s).trim().replace(/^-/, ''));
  C.calc = s => {
    const str = C.normDigits(s).replace(/[×xX]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/تومان|تومن/g, ' ');
    const tk = []; const re = /\s*(\d+(?:\.\d+)?|\.\d+|هزار|میلیون|میلیارد|و|[-+*\/()])\s*/y; let m; re.lastIndex = 0;
    while (re.lastIndex < str.length) { const at = re.lastIndex; m = re.exec(str); if (!m) { if (/^\s*$/.test(str.slice(at))) break; return NaN; } tk.push(m[1] === 'و' ? '+' : m[1]); }
    let i = 0;
    const peek = () => tk[i], take = () => tk[i++];
    function factor() {
      const t = take(); let v;
      if (t === '-') return -factor();
      if (t === '+') return factor();
      if (t === '(') { v = expr(); if (take() !== ')') return NaN; }
      else if (t != null && /^[\d.]/.test(t)) v = parseFloat(t);
      else return NaN;
      while (MULT[peek()]) v *= MULT[take()];
      return v;
    }
    function term() { let v = factor(); while (peek() === '*' || peek() === '/') { const op = take(), r = factor(); v = op === '*' ? v * r : r ? v / r : NaN; } return v; }
    function expr() { let v = term(); while (peek() === '+' || peek() === '-') { const op = take(), r = term(); v = op === '+' ? v + r : v - r; } return v; }
    if (!tk.length) return 0;
    const v = expr(); return i === tk.length && isFinite(v) ? v : NaN;
  };
  C.group = n => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  C.fmt = n => { n = Math.round(n || 0); return (n < 0 ? '-' : '') + C.toFa(C.group(n)); };
  C.fmtShort = n => {
    n = n || 0; const a = Math.abs(n), s = n < 0 ? '-' : '';
    const f = (x, u) => s + C.toFa((Math.round(x * 10) / 10).toString().replace('.', '٫')) + ' ' + u;
    if (a >= 1e9) return f(a / 1e9, 'میلیارد');
    if (a >= 1e6) return f(a / 1e6, 'میلیون');
    if (a >= 1e3) return f(a / 1e3, 'هزار');
    return s + C.toFa(Math.round(a));
  };

  /* ---------- تاریخ شمسی (الگوریتم jalaali) ---------- */
  const breaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
  function jalCal(jy, withoutLeap) {
    const bl = breaks.length; let gy = jy + 621, leapJ = -14, jp = breaks[0], jm, jump = 0, leap, leapG, march, n, i;
    if (jy < jp || jy >= breaks[bl - 1]) throw new Error('Invalid Jalaali year ' + jy);
    for (i = 1; i < bl; i += 1) {
      jm = breaks[i]; jump = jm - jp;
      if (jy < jm) break;
      leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4); jp = jm;
    }
    n = jy - jp;
    leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
    if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
    leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
    march = 20 + leapJ - leapG;
    if (withoutLeap) return { gy, march };
    if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
    leap = mod(mod(n + 1, 33) - 1, 4);
    if (leap === -1) leap = 4;
    return { leap, gy, march };
  }
  function g2d(gy, gm, gd) {
    let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
    d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752; return d;
  }
  function d2g(jdn) {
    let j = 4 * jdn + 139361631;
    j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
    const i = div(mod(j, 1461), 4) * 5 + 308;
    const gd = div(mod(i, 153), 5) + 1, gm = mod(div(i, 153), 12) + 1, gy = div(j, 1461) - 100100 + div(8 - gm, 6);
    return { gy, gm, gd };
  }
  function j2d(jy, jm, jd) { const r = jalCal(jy, true); return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1; }
  function d2j(jdn) {
    const gy = d2g(jdn).gy; let jy = gy - 621; const r = jalCal(jy, false), jdn1f = g2d(gy, 3, r.march); let k = jdn - jdn1f, jm, jd;
    if (k >= 0) {
      if (k <= 185) { jm = 1 + div(k, 31); jd = mod(k, 31) + 1; return { jy, jm, jd }; }
      k -= 186;
    } else { jy -= 1; k += 179; if (r.leap === 1) k += 1; }
    jm = 7 + div(k, 30); jd = mod(k, 30) + 1; return { jy, jm, jd };
  }
  C.isLeapJ = jy => jalCal(jy, false).leap === 0;
  C.jMonthLen = (jy, jm) => jm <= 6 ? 31 : jm <= 11 ? 30 : (C.isLeapJ(jy) ? 30 : 29);
  C.MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  C.isoToJ = iso => { const [y, m, d] = iso.split('-').map(Number); return d2j(g2d(y, m, d)); };
  C.jToISO = (jy, jm, jd) => { const g = d2g(j2d(jy, jm, jd)); return g.gy + '-' + pad(g.gm) + '-' + pad(g.gd); };
  C.todayISO = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  C.fmtDate = iso => { if (!iso) return ''; const j = C.isoToJ(iso); return C.toFa(j.jy + '/' + pad(j.jm) + '/' + pad(j.jd)); };
  C.fmtDateLong = iso => { if (!iso) return ''; const j = C.isoToJ(iso); return C.toFa(j.jd) + ' ' + C.MONTHS[j.jm - 1] + ' ' + C.toFa(j.jy); };
  C.parseDate = str => {
    const p = C.normDigits(str).trim().replace(/[-.\s]+/g, '/').split('/').filter(Boolean).map(Number);
    if (p.length !== 3 || p.some(isNaN)) return null;
    let [y, m, d] = p;
    if (y >= 1700) { // میلادی
      const iso = y + '-' + pad(m) + '-' + pad(d); const t = new Date(iso + 'T00:00:00Z');
      return isNaN(t) ? null : iso;
    }
    if (y < 100) y += 1400;
    if (m < 1 || m > 12 || d < 1 || d > C.jMonthLen(y, m)) return null;
    return C.jToISO(y, m, d);
  };
  const utc = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  C.diffDays = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
  C.addDays = (iso, n) => { const t = new Date(utc(iso) + n * 864e5); return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate()); };
  C.addMonths = (iso, n) => {
    const j = C.isoToJ(iso); let m = j.jm - 1 + n; const y = j.jy + Math.floor(m / 12); m = ((m % 12) + 12) % 12 + 1;
    return C.jToISO(y, m, Math.min(j.jd, C.jMonthLen(y, m)));
  };
  C.ym = iso => { const j = C.isoToJ(iso); return j.jy + '-' + pad(j.jm); };
  C.ymLabel = ym => { const [y, m] = ym.split('-').map(Number); return C.MONTHS[m - 1] + ' ' + C.toFa(y); };
  C.ymShift = (ym, n) => { let [y, m] = ym.split('-').map(Number); m = m - 1 + n; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12 + 1; return y + '-' + pad(m); };
  C.relDays = d => d < 0 ? C.toFa(-d) + ' روز گذشته' : d === 0 ? 'امروز' : d === 1 ? 'فردا' : C.toFa(d) + ' روز دیگر';

  /* ---------- سود ماهانه ---------- */
  C.debtCalc = (principal, ratePct, months) => {
    const interest = Math.round(principal * (ratePct || 0) / 100 * (months || 0));
    return { interest, total: Math.round(principal) + interest };
  };

  /* ---------- وضعیت اولیه ---------- */
  // دسته‌های خرج. (داده‌های قدیمی ممکن است دسته‌ی «مغازه» با scope: 'shop' داشته باشند؛ فقط برای سابقه نگه داشته می‌شوند.)
  C.HOME_CATS = ['خوراک و خرید روزانه', 'کرایه خانه', 'قبض برق', 'قبض گاز', 'قبض آب', 'اینترنت و موبایل', 'شارژ ساختمان', 'رفت‌وآمد', 'درمان', 'پوشاک', 'تفریح', 'سایر'];
  C.newState = () => ({
    v: 1,
    settings: { pin: null, online: false, lastBackup: null, lastAcc: {}, created: C.todayISO() },
    accounts: [
      { id: 'a_cash', name: 'پول نقد', opening: 0 },
      { id: 'a_mellat', name: 'کارت ملت', opening: 0 },
      { id: 'a_mehr', name: 'کارت مهر', opening: 0 },
    ],
    cats: C.HOME_CATS.map(n => ({ n, scope: 'home' })),
    customers: [], suppliers: [], tx: [], cheques: [], debts: [], bills: [], billItems: [], notes: [], projects: [], leases: [],
  });
  C.migrate = s => {
    const d = C.newState();
    const r = Object.assign({}, d, s || {});
    r.settings = Object.assign(d.settings, (s && s.settings) || {});
    ['accounts', 'cats', 'customers', 'suppliers', 'tx', 'cheques', 'debts', 'bills', 'billItems', 'notes', 'projects', 'leases'].forEach(k => { if (!Array.isArray(r[k])) r[k] = d[k]; });
    return r;
  };

  /* ---------- هزینه‌های ثابت (قبض/اجاره) ---------- */
  // برای هر هزینه‌ی ثابت، از ماه شروعش تا ماه جاری یک مورد می‌سازد؛ ماهی که اپ باز نشده هم جا نمی‌افتد.
  C.ensureBills = (S, today) => {
    const cur = C.ym(today); let changed = false;
    S.bills.filter(b => b.active !== false).forEach(b => {
      if (!b.from) { // هزینه‌های قدیمی: از اولین موردی که ساخته شده
        const yms = S.billItems.filter(i => i.bill === b.id).map(i => i.ym).sort();
        b.from = yms[0] || cur; changed = true;
      }
      let ym = b.from > cur ? cur : b.from;
      if (C.ymShift(cur, -24) > ym) ym = C.ymShift(cur, -24); // حداکثر ۲ سال عقب
      for (; ym <= cur; ym = C.ymShift(ym, 1)) {
        if (S.billItems.some(i => i.bill === b.id && i.ym === ym)) continue;
        const [y, m] = ym.split('-').map(Number);
        const due = C.jToISO(y, m, Math.min(b.day || 1, C.jMonthLen(y, m)));
        S.billItems.push({ id: 'bi' + b.id + ym, bill: b.id, ym, due, amount: null, status: 'pending' });
        changed = true;
      }
    });
    return changed;
  };

  C.moneyRound = n => Math.round(n * 100) / 100;
  C.isZigguratPurchase = t => t?.t === 'purchase' && t.scope === 'ziggurat';
  C.zigguratPurchases = S => {
    const records = new Map(S.tx.filter(C.isZigguratPurchase).map(purchase => [purchase.id, {
      purchase, payments: [], cheques: [], adjustments: purchase.adjustments || [],
    }]));
    for (const t of S.tx) {
      if (t.t === 'dpay') records.get(t.purchase)?.payments.push(t);
    }
    for (const ch of S.cheques) records.get(ch.purchase)?.cheques.push(ch);
    const sum = rows => C.moneyRound(rows.reduce((total, row) => total + row.amount, 0));
    for (const r of records.values()) {
      r.paid = sum(r.payments) + sum(r.cheques.filter(ch => ch.status === 'passed'));
      r.pending = sum(r.cheques.filter(ch => ch.status === 'pending'));
      r.credit = sum(r.adjustments);
      r.remaining = Math.max(0, C.moneyRound(r.purchase.total - r.paid - r.pending - r.credit));
    }
    return records;
  };

  /* ---------- کرایهٔ مغازه (قرارداد اجاره) ----------
     هر قرارداد: شروع، پایان، کرایهٔ ماهانه و روز پرداخت. هر ماه قرارداد یک سررسید دارد؛
     پرداخت‌ها هزینهٔ زیگورات‌اند با lease و leaseYm (ماه شمسی قرارداد). */
  C.leaseDay = lease => lease.day || C.isoToJ(lease.start).jd;
  C.leaseMonths = (lease, S, today) => {
    const byYm = new Map();
    for (const t of S.tx) {
      if (t.t !== 'expense' || t.lease !== lease.id || !t.leaseYm) continue;
      if (!byYm.has(t.leaseYm)) byYm.set(t.leaseYm, []);
      byYm.get(t.leaseYm).push(t);
    }
    const out = [];
    for (let i = 0; i < 120; i++) {
      const at = C.addMonths(lease.start, i);
      if (at >= lease.end) break;
      const ym = C.ym(at), [y, m] = ym.split('-').map(Number);
      const scheduled = C.jToISO(y, m, Math.min(C.leaseDay(lease), C.jMonthLen(y, m)));
      const due = scheduled < lease.start ? lease.start : scheduled;
      const payments = (byYm.get(ym) || []).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      const paid = C.moneyRound(payments.reduce((total, t) => total + t.amount, 0));
      const left = Math.max(0, C.moneyRound(lease.rent - paid));
      const days = C.diffDays(today, due);
      out.push({ i, ym, due, payments, paid, left, days });
    }
    // پس از کاهش کرایه، مازاد پرداخت را بدون جابه‌جایی تراکنش‌ها به قدیمی‌ترین مانده‌ها اعمال کن.
    let credit = C.moneyRound(out.reduce((sum, m) => sum + Math.max(0, m.paid - lease.rent), 0));
    for (const m of out) {
      m.credit = Math.min(credit, m.left);
      credit = C.moneyRound(credit - m.credit);
      m.left = C.moneyRound(m.left - m.credit);
      m.status = !m.left ? 'paid' : m.days < 0 ? 'late' : m.paid + m.credit > 0 ? 'part' : 'open';
    }
    return out;
  };
  C.leaseSummary = (lease, S, today) => {
    const months = C.leaseMonths(lease, S, today);
    const total = C.moneyRound(lease.rent * months.length);
    const paid = C.moneyRound(months.reduce((sum, m) => sum + m.paid, 0));
    return { months, total, paid, left: Math.max(0, C.moneyRound(total - paid)),
      paidCount: months.filter(m => m.status === 'paid').length, lateCount: months.filter(m => m.status === 'late').length,
      daysLeft: C.diffDays(today, lease.end), started: lease.start <= today, ended: lease.end <= today };
  };
  // هر قرارداد مال مغازه (زیگورات) است یا خانه؛ قراردادهای قدیمی scope ندارند و مال مغازه‌اند.
  C.leaseScope = lease => lease.scope === 'home' ? 'home' : 'ziggurat';
  C.leaseTitle = lease => lease.title || (C.leaseScope(lease) === 'home' ? 'خانه' : 'مغازه');
  // قرارداد جاری: امروز داخلش است؛ وگرنه نزدیک‌ترین بعدی؛ وگرنه آخرین قرارداد.
  C.currentLease = (S, today, scope = 'ziggurat') => {
    const sorted = S.leases.filter(l => C.leaseScope(l) === scope).sort((a, b) => b.start.localeCompare(a.start));
    return sorted.find(l => l.start <= today && today < l.end)
      || sorted.filter(l => l.start > today).pop() || sorted[0] || null;
  };
  C.leaseRenewed = (S, lease) => S.leases.some(l => l !== lease && C.leaseScope(l) === C.leaseScope(lease) && l.start >= lease.end);

  /* ---------- محاسبات اصلی ---------- */
  C.compute = (S, today) => {
    const bal = {}; S.accounts.forEach(a => { bal[a.id] = +a.opening || 0; });
    const cust = {}; S.customers.forEach(c => { cust[c.id] = { bal: 0, lastPay: null, first: null }; });
    const debtPaid = {};
    const add = (a, v) => { if (a in bal) bal[a] += v; };
    const touch = (id, date, isPay) => {
      const c = cust[id]; if (!c) return;
      if (!c.first || date < c.first) c.first = date;
      if (isPay && (!c.lastPay || date > c.lastPay)) c.lastPay = date;
    };
    for (const t of S.tx) {
      switch (t.t) {
        case 'sale': add(t.acc, t.paid || 0); if (t.cust && cust[t.cust]) { cust[t.cust].bal += t.total - (t.paid || 0); touch(t.cust, t.date, (t.paid || 0) > 0); } break;
        case 'cpay': add(t.acc, t.amount); if (cust[t.cust]) { cust[t.cust].bal -= t.amount; touch(t.cust, t.date, true); } break;
        case 'return': if (t.mode === 'credit' && cust[t.cust]) { cust[t.cust].bal -= t.amount; touch(t.cust, t.date, false); } else add(t.acc, -t.amount); break;
        case 'copen': if (cust[t.cust]) { cust[t.cust].bal += t.amount; touch(t.cust, t.date, false); } break;
        case 'income': add(t.acc, t.amount); break;
        case 'expense': add(t.acc, -t.amount); break;
        case 'purchase': add(t.acc, -(t.cash || 0)); break;
        case 'chq': add(t.acc, -t.amount); break;
        case 'dpay': add(t.acc, -t.amount); if (t.debt) debtPaid[t.debt] = (debtPaid[t.debt] || 0) + t.amount; break;
        case 'transfer': add(t.from, -t.amount); add(t.to, t.amount); break;
      }
    }
    const total = Object.values(bal).reduce((a, b) => a + b, 0);
    const receivable = Object.values(cust).reduce((a, c) => a + Math.max(0, c.bal), 0);

    // تعهدات
    const obl = [];
    S.cheques.filter(c => c.status === 'pending' && c.date).forEach(c => obl.push({ kind: 'cheque', id: c.id, title: 'چک' + (c.to ? ' ' + c.to : ''), amount: c.amount, due: c.date, known: true }));
    for (const { purchase, remaining } of C.zigguratPurchases(S).values()) {
      if (remaining > 0 && purchase.due) obl.push({ kind: 'ziggurat', id: purchase.id, title: 'تسویهٔ خرید زیگورات · ' + purchase.title, amount: remaining, due: purchase.due, known: true });
    }
    S.debts.forEach(d => { const rem = Math.round(d.total - (debtPaid[d.id] || 0)); if (rem > 0) obl.push({ kind: 'debt', id: d.id, title: 'بدهی ' + d.title, amount: rem, due: d.due, known: true, ref: d }); });
    for (const lease of S.leases) {
      for (const m of C.leaseMonths(lease, S, today)) {
        if (m.left > 0 && m.days <= 30) obl.push({ kind: 'rent', id: lease.id + '|' + m.ym, title: 'کرایهٔ ' + C.leaseTitle(lease) + ' · ' + C.ymLabel(m.ym), amount: m.left, due: m.due, known: true, ref: { lease: lease.id, ym: m.ym } });
      }
    }
    S.billItems.filter(i => i.status === 'pending').forEach(i => {
      const b = S.bills.find(x => x.id === i.bill); if (!b) return;
      obl.push({ kind: 'bill', id: i.id, title: b.name, amount: i.amount != null ? i.amount : (b.amount || 0), due: i.due, known: i.amount != null || !!b.amount, ref: i });
    });
    obl.forEach(o => { o.days = C.diffDays(today, o.due); });
    obl.sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : 0);
    const next30 = obl.filter(o => o.days <= 30).reduce((a, o) => a + o.amount, 0);

    const ym = C.ym(today);
    return { bal, total, cust, receivable, obl, next30, afterNext30: total - next30, month: C.monthStats(S, ym), ym, debtPaid };
  };

  C.purchaseLookup = S => {
    const purchases = new Map(S.tx.filter(t => t.t === 'purchase').map(t => [t.id, t]));
    const cheques = new Map(S.cheques.map(c => [c.id, c.purchase]));
    const debts = new Map(S.debts.map(d => [d.id, d.purchase]));
    return t => t.t === 'chq' ? purchases.get(cheques.get(t.cheque))
      : t.t === 'dpay' ? purchases.get(t.purchase || debts.get(t.debt)) : undefined;
  };

  // خرید هزینه‌ای به اندازهٔ پرداخت ثبت‌شده در گزارش می‌آید.
  function cashMovement(t, purchase) {
    switch (t.t) {
      case 'income': return ['income', t.amount, t.title || 'درآمد'];
      case 'sale': return t.paid ? ['income', t.paid, 'دریافت از مشتری‌ها'] : null;
      case 'cpay': return ['income', t.amount, 'دریافت از مشتری‌ها'];
      case 'expense': return ['spend', t.amount, t.cat];
      case 'purchase': return t.kind !== 'asset' && t.cash ? ['spend', t.cash, t.title || 'خرید'] : null;
      case 'chq':
      case 'dpay':
        return purchase && purchase.kind !== 'asset'
          ? ['spend', t.amount, (purchase.title || 'خرید') + (t.t === 'chq' ? ' (چک)' : C.isZigguratPurchase(purchase) ? ' (تسویه)' : ' (قسط و سود)')] : null;
      default: return null;
    }
  }

  // آمار یک ماه: درآمد و خرج به تفکیک دسته.
  C.monthStats = (S, ym) => {
    let income = 0, spend = 0, count = 0;
    const cats = {}, incomes = {};
    const bump = (o, k, v) => { o[k] = (o[k] || 0) + v; };
    const purchaseFor = C.purchaseLookup(S);
    for (const t of S.tx) {
      if (!t.date || C.ym(t.date) !== ym) continue;
      count++;
      const movement = cashMovement(t, purchaseFor(t));
      if (movement) {
        const [kind, amount, label] = movement;
        if (kind === 'income') { income += amount; bump(incomes, label, amount); }
        else { spend += amount; bump(cats, label, amount); }
      } else if (t.t === 'purchase' && t.kind === 'asset' && t.interest) {
        spend += t.interest; bump(cats, 'سود خرید اقساطی', t.interest);
      }
    }
    return { income, spend, net: income - spend, count, cats, incomes };
  };

  // خرج‌های خانه: هر خرجی که مال زیگورات (یا دسته‌های قدیمی مغازه) نیست.
  C.isHomeExpense = t => t.t === 'expense' && t.scope !== 'ziggurat' && t.scope !== 'shop';
  C.homeMonth = (S, ym) => {
    const rows = S.tx.filter(t => C.isHomeExpense(t) && t.date && C.ym(t.date) === ym)
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const cats = {};
    let total = 0;
    for (const t of rows) {
      const cat = t.lease ? 'کرایه خانه' : t.cat || 'سایر';
      cats[cat] = C.moneyRound((cats[cat] || 0) + t.amount);
      total = C.moneyRound(total + t.amount);
    }
    return { rows, cats, total };
  };

  C.projectAssignable = t => ['income', 'sale', 'cpay', 'return', 'expense', 'purchase', 'chq', 'dpay'].includes(t.t);
  C.projectStats = S => {
    const stats = new Map(S.projects.map(p => [p.id, { income: 0, spend: 0, net: 0, rows: [] }]));
    const purchaseFor = C.purchaseLookup(S);
    for (const t of S.tx) {
      if (!C.projectAssignable(t)) continue;
      const purchase = purchaseFor(t);
      const result = stats.get(purchase ? purchase.project : t.project);
      if (!result) continue;
      let movement = cashMovement(t, purchase);
      if (t.t === 'return' && t.mode !== 'credit') movement = ['income', -t.amount];
      if (!purchase && (t.t === 'chq' || t.t === 'dpay')) movement = ['spend', t.amount];
      let impact = 0;
      if (movement) {
        const [kind, amount] = movement;
        result[kind] += amount;
        impact = kind === 'income' ? amount : -amount;
      }
      result.rows.push({ t, impact });
    }
    stats.forEach(result => { result.net = result.income - result.spend; });
    return stats;
  };

  /* ---------- قول پرداخت نسیه ----------
     هر نسیه می‌تواند تاریخ «قول داده کی بدهد» داشته باشد. قول عمل‌شده حساب می‌شود اگر
     پول‌هایی که مشتری از روز آن نسیه به بعد داده، به مبلغ نسیه‌اش برسد (یا کل بدهی‌اش صاف شده باشد). */
  C.promises = (S, today, R) => {
    const out = [];
    S.tx.filter(t => t.t === 'sale' && t.promise && t.cust).forEach(t => {
      const c = S.customers.find(x => x.id === t.cust), r = R.cust[t.cust]; if (!c || !r || r.bal <= 0) return;
      const owed = t.total - (t.paid || 0); if (owed <= 0) return;
      const paidAfter = S.tx.filter(x => x.t === 'cpay' && x.cust === t.cust && x.date >= t.date).reduce((a, x) => a + x.amount, 0);
      if (paidAfter >= owed) return;
      out.push({ cust: c, sale: t, amount: Math.min(owed - paidAfter, r.bal), due: t.promise, days: C.diffDays(today, t.promise) });
    });
    return out.sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : 0);
  };

  /* ---------- دستیار ---------- */
  C.advice = (S, today, R) => {
    const out = []; const sh = C.fmtShort;
    const hasData = S.tx.length || S.cheques.length || S.debts.length || S.accounts.some(a => +a.opening);
    if (!hasData) out.push({ lvl: 'info', text: 'برای شروع، موجودی فعلی حساب‌ها و پول نقدت را در «تنظیمات» بنویس. بعد هر درآمد و خرج را با یک ضربه ثبت کن.', act: 'settings' });
    const over = R.obl.filter(o => o.days < 0);
    over.slice(0, 3).forEach(o => out.push({ lvl: 'bad', text: o.title + ' (' + sh(o.amount) + ') ' + C.toFa(-o.days) + ' روز از سررسیدش گذشته!', act: 'obl' }));
    const week = R.obl.filter(o => o.days >= 0 && o.days <= 7);
    if (week.length) {
      const need = week.reduce((a, o) => a + o.amount, 0) + over.reduce((a, o) => a + o.amount, 0);
      const names = week.slice(0, 2).map(o => o.title + ' ' + C.relDays(o.days)).join('، ');
      if (R.total >= need) out.push({ lvl: 'ok', text: 'تا ۷ روز آینده ' + sh(need) + ' تعهد داری (' + names + '). موجودی‌ات کافی است.', act: 'obl' });
      else out.push({ lvl: 'bad', text: 'تا ۷ روز آینده ' + sh(need) + ' تعهد داری (' + names + ') ولی موجودی ' + sh(R.total) + ' است. ' + sh(need - R.total) + ' کم می‌آوری.', act: 'obl' });
    }
    const prom = C.promises(S, today, R).filter(x => x.days <= 1);
    const promised = new Set(prom.map(x => x.cust.id));
    prom.slice(0, 4).forEach(x => out.push({ lvl: x.days < 0 ? 'bad' : 'warn', act: 'cust', id: x.cust.id,
      text: x.cust.name + ' قول داده بود ' + (x.days < 0 ? C.fmtDateLong(x.due) + ' (' + C.toFa(-x.days) + ' روز پیش)' : x.days === 0 ? 'امروز' : 'فردا') + ' ' + sh(x.amount) + ' بدهد' + (x.days < 0 ? '؛ هنوز نداده.' : '.') }));
    const slow = S.customers.map(c => ({ c, r: R.cust[c.id] })).filter(x => x.r && x.r.bal > 0)
      .map(x => ({ c: x.c, bal: x.r.bal, days: C.diffDays(x.r.lastPay || x.r.first || today, today) }))
      .filter(x => x.days >= 30 && !promised.has(x.c.id)).sort((a, b) => b.bal - a.bal).slice(0, 2);
    slow.forEach(x => out.push({ lvl: 'warn', text: x.c.name + ' ' + C.toFa(x.days) + ' روز است پولی نداده؛ مانده ' + sh(x.bal) + '.', act: 'cust', id: x.c.id }));
    for (const scope of ['ziggurat', 'home']) {
      const lease = C.currentLease(S, today, scope);
      if (!lease || C.leaseRenewed(S, lease)) continue;
      const d = C.diffDays(today, lease.end), name = 'قرارداد کرایهٔ ' + C.leaseTitle(lease), act = scope === 'home' ? 'homeRent' : 'rent';
      if (d >= 0 && d <= 30) out.push({ lvl: 'warn', act, text: name + ' ' + (d === 0 ? 'امروز' : C.toFa(d) + ' روز دیگر') + ' (' + C.fmtDateLong(lease.end) + ') تمام می‌شود. برای تمدید با صاحب‌ملک صحبت کن.' });
      else if (d < 0 && d >= -60) out.push({ lvl: 'bad', act, text: name + ' ' + C.toFa(-d) + ' روز است تمام شده و تمدیدش ثبت نشده.' });
    }
    const m = R.month;
    if (m.income > 0 && m.spend > m.income) out.push({ lvl: 'warn', text: 'این ماه خرجت (' + sh(m.spend) + ') از درآمدت (' + sh(m.income) + ') بیشتر شده.', act: 'report' });
    // یادآوری پشتیبان حالا بنر جدای صفحه‌ی خانه است
    if (!out.length) out.push({ lvl: 'ok', text: 'فعلاً همه‌چیز مرتب است. تعهد نزدیکی نداری.' });
    return out;
  };

  /* ---------- یادداشت‌های هر نفر (مثل برنامه‌ی سناریو) ----------
     هر یادداشت یک کارت جدا با تاریخ است. خطی مثل «۱. متن» یک مورد لیست است؛ «۱. ✅ متن» یعنی تیک خورده. */
  C.newNote = (cust, text) => { const now = Date.now(); return { id: C.uid(), cust: cust || '', text: text || '', done: false, created: now, updated: now }; };
  C.DONE = '✅';
  const LIST_RE = /^(\s*)([0-9۰-۹]{1,3})([.)\-](?![0-9۰-۹]))[ \t]*(✅[ \t]*)?(.*)$/;
  const BUL_RE = /^(\s*)([-•*])[ \t]+(.*)$/;
  C.listLine = line => {
    const m = LIST_RE.exec(line); if (!m) return null;
    return { indent: m[1], n: +C.normDigits(m[2]), fa: /[۰-۹]/.test(m[2]), sep: m[3], done: !!m[4], text: m[5] };
  };
  const listNum = (n, isFa) => isFa ? C.toFa(n) : String(n);
  const mkLine = (it, n) => it.indent + listNum(n == null ? it.n : n, it.fa) + it.sep + ' ' + (it.done ? C.DONE + ' ' : '') + it.text;
  C.listStats = text => {
    let total = 0, done = 0;
    for (const l of String(text).split('\n')) { const it = C.listLine(l); if (it && it.text.trim()) { total++; if (it.done) done++; } }
    return { total, done };
  };
  C.toggleDone = (text, i) => {
    const L = String(text).split('\n'), it = C.listLine(L[i] || ''); if (!it) return text;
    it.done = !it.done; L[i] = mkLine(it); return L.join('\n');
  };
  function renumberFrom(L, i) {
    const first = C.listLine(L[i] || ''); if (!first) return; let n = first.n;
    for (let j = i + 1; j < L.length; j++) { const it = C.listLine(L[j]); if (!it) break; n++; if (it.n !== n) { it.fa = first.fa; L[j] = mkLine(it, n); } }
  }
  const runStart = (L, i) => { while (i > 0 && C.listLine(L[i - 1])) i--; return i; };
  C.clearDone = text => {
    const out = String(text).split('\n').filter(l => { const it = C.listLine(l); return !(it && it.done); });
    for (let i = 0; i < out.length; i++) if (C.listLine(out[i]) && (i === 0 || !C.listLine(out[i - 1]))) { out[i] = mkLine(C.listLine(out[i]), 1); renumberFrom(out, i); }
    return out.join('\n');
  };
  // Enter داخل لیست: خط بعد خودش شماره می‌گیرد؛ Enter روی مورد خالی لیست را تمام می‌کند. null یعنی Enter معمولی.
  C.listEnter = (value, caret) => {
    const ls = value.lastIndexOf('\n', caret - 1) + 1; let le = value.indexOf('\n', caret); if (le < 0) le = value.length;
    const line = value.slice(ls, le), it = C.listLine(line), bu = it ? null : BUL_RE.exec(line);
    if (!it && !bu) return null;
    const pre = value.slice(ls, caret);
    if (it && !LIST_RE.test(pre) && pre.trim()) return null;
    if (it ? !it.text.trim() : !bu[3].trim()) return { value: value.slice(0, ls) + value.slice(le), caret: ls };
    const head = it ? it.indent + listNum(it.n + 1, it.fa) + it.sep + ' ' : bu[1] + bu[2] + ' ';
    const v = value.slice(0, caret) + '\n' + head + value.slice(caret).replace(/^[ \t]+/, '');
    const nc = caret + 1 + head.length;
    if (!it) return { value: v, caret: nc };
    const L = v.split('\n'), row = v.slice(0, nc).split('\n').length - 1, before = L.slice(0, row + 1).join('\n').length;
    renumberFrom(L, row);
    return { value: L.join('\n'), caret: nc + (L.slice(0, row + 1).join('\n').length - before) };
  };
  // دکمه‌ی «۱.»: خط‌های انتخاب‌شده (یا خط مکان‌نما) شماره می‌گیرند؛ اگر همه شماره داشتند، شماره برداشته می‌شود
  C.toggleNumbers = (value, start, end) => {
    const ls = value.lastIndexOf('\n', start - 1) + 1;
    let le = value.indexOf('\n', Math.max(end - (end > start && value[end - 1] === '\n' ? 1 : 0), start)); if (le < 0) le = value.length;
    const L = value.slice(ls, le).split('\n');
    const all = L.filter(l => l.trim()).every(l => C.listLine(l));
    const prevL = value.slice(0, ls).split('\n'); prevL.pop();
    const prev = prevL.length ? C.listLine(prevL[prevL.length - 1]) : null;
    const isFa = prev ? prev.fa : !/[0-9]/.test(value) || /[۰-۹]/.test(value);
    let n = prev ? prev.n : 0;
    const mid = L.map(l => {
      if (!l.trim()) return l;
      const it = C.listLine(l);
      if (all) return it.indent + it.text;
      n++;
      return it ? mkLine(Object.assign(it, { fa: isFa }), n) : l.replace(/^(\s*)/, '$1' + listNum(n, isFa) + '. ');
    }).join('\n');
    let v = value.slice(0, ls) + mid + value.slice(le);
    if (!all) { const A = v.split('\n'), row = value.slice(0, ls).split('\n').length - 1 + L.length - 1; renumberFrom(A, runStart(A, row)); v = A.join('\n'); }
    return { value: v, start: ls, end: ls + mid.length };
  };

  /* ---------- کمک‌های داده ---------- */
  C.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  if (typeof module !== 'undefined' && module.exports) module.exports = C; else root.Core = C;
})(typeof window !== 'undefined' ? window : globalThis);
