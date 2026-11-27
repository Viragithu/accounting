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
  C.SHOP_CATS = ['اجاره مغازه', 'برق مغازه', 'شارژ پاساژ', 'حقوق و کارمند', 'حمل و بسته‌بندی', 'تبلیغات', 'سایر مغازه'];
  C.HOME_CATS = ['کرایه خانه', 'برق خانه', 'گاز خانه', 'آب خانه', 'شارژ و نگهداری ساختمان', 'هزینه‌های منزل', 'تاکسی و رفت‌وآمد', 'سایر شخصی'];
  C.newState = () => ({
    v: 1,
    settings: { pin: null, online: false, lastBackup: null, lastAcc: {}, created: C.todayISO() },
    accounts: [
      { id: 'a_cash', name: 'صندوق نقد', opening: 0 },
      { id: 'a_pos', name: 'کارتخوان (ملت)', opening: 0 },
      { id: 'a_mellat', name: 'کارت‌به‌کارت ملت', opening: 0 },
      { id: 'a_mehr', name: 'کارت‌به‌کارت مهر', opening: 0 },
    ],
    cats: C.SHOP_CATS.map(n => ({ n, scope: 'shop' })).concat(C.HOME_CATS.map(n => ({ n, scope: 'home' }))),
    customers: [], tx: [], cheques: [], debts: [], bills: [], billItems: [],
  });
  C.migrate = s => {
    const d = C.newState();
    const r = Object.assign(d, s || {});
    r.settings = Object.assign(d.settings, (s && s.settings) || {});
    ['accounts', 'cats', 'customers', 'tx', 'cheques', 'debts', 'bills', 'billItems'].forEach(k => { if (!Array.isArray(r[k])) r[k] = d[k]; });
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
        case 'expense': add(t.acc, -t.amount); break;
        case 'purchase': add(t.acc, -(t.cash || 0)); break;
        case 'chq': add(t.acc, -t.amount); break;
        case 'dpay': add(t.acc, -t.amount); debtPaid[t.debt] = (debtPaid[t.debt] || 0) + t.amount; break;
        case 'transfer': add(t.from, -t.amount); add(t.to, t.amount); break;
      }
    }
    const total = Object.values(bal).reduce((a, b) => a + b, 0);
    const receivable = Object.values(cust).reduce((a, c) => a + Math.max(0, c.bal), 0);

    // تعهدات
    const obl = [];
    S.cheques.filter(c => c.status === 'pending').forEach(c => obl.push({ kind: 'cheque', id: c.id, title: 'چک' + (c.to ? ' ' + c.to : ''), amount: c.amount, due: c.date, known: true }));
    S.debts.forEach(d => { const rem = Math.round(d.total - (debtPaid[d.id] || 0)); if (rem > 0) obl.push({ kind: 'debt', id: d.id, title: 'بدهی ' + d.title, amount: rem, due: d.due, known: true, ref: d }); });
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

  C.monthStats = (S, ym) => {
    let sales = 0, returns = 0, stock = 0, shopExp = 0, draw = 0, count = 0;
    const shopCats = {}, homeCats = {};
    const bump = (o, k, v) => { o[k] = (o[k] || 0) + v; };
    // خرید شخصی: هر بار که پولش واقعاً پرداخت شد (نقد، پاس شدن چک، قسط) برداشت حساب می‌شود
    const pKind = {}; S.tx.forEach(t => { if (t.t === 'purchase') pKind[t.id] = t; });
    const personalOf = pid => { const p = pid && pKind[pid]; return p && p.kind === 'personal' ? p : null; };
    for (const t of S.tx) {
      if (!t.date || C.ym(t.date) !== ym) continue;
      count++;
      if (t.t === 'sale') sales += t.total;
      else if (t.t === 'return') returns += t.amount;
      else if (t.t === 'expense') { if (t.scope === 'home') { draw += t.amount; bump(homeCats, t.cat, t.amount); } else { shopExp += t.amount; bump(shopCats, t.cat, t.amount); } }
      else if (t.t === 'purchase') {
        const itx = t.interest || 0;
        if (t.kind === 'stock') stock += t.total;
        else if (t.kind === 'personal') { if (t.cash) { draw += t.cash; bump(homeCats, t.title || 'خرید شخصی', t.cash); } }
        if (itx && t.kind !== 'personal') { shopExp += itx; bump(shopCats, 'سود خرید اقساطی', itx); }
      }
      else if (t.t === 'chq') {
        const c = S.cheques.find(x => x.id === t.cheque); const p = personalOf(c && c.purchase);
        if (p) { draw += t.amount; bump(homeCats, (p.title || 'خرید شخصی') + ' (چک)', t.amount); }
      }
      else if (t.t === 'dpay') {
        const d = S.debts.find(x => x.id === t.debt); const p = personalOf(d && d.purchase);
        if (p) { draw += t.amount; bump(homeCats, (p.title || 'خرید شخصی') + ' (قسط و سود)', t.amount); }
      }
    }
    return { sales, returns, stock, shopExp, draw, count, profit: sales - returns - stock - shopExp, shopCats, homeCats };
  };

  /* ---------- دستیار ---------- */
  C.advice = (S, today, R) => {
    const out = []; const sh = C.fmtShort;
    const hasData = S.tx.length || S.cheques.length || S.debts.length || S.accounts.some(a => +a.opening);
    if (!hasData) out.push({ lvl: 'info', text: 'برای شروع، موجودی فعلی حساب‌ها و صندوق را در «تنظیمات» بنویس. بعد هر فروش و هزینه را با یک ضربه ثبت کن.', act: 'settings' });
    const over = R.obl.filter(o => o.days < 0);
    over.slice(0, 3).forEach(o => out.push({ lvl: 'bad', text: o.title + ' (' + sh(o.amount) + ') ' + C.toFa(-o.days) + ' روز از سررسیدش گذشته!', act: 'obl' }));
    const week = R.obl.filter(o => o.days >= 0 && o.days <= 7);
    if (week.length) {
      const need = week.reduce((a, o) => a + o.amount, 0) + over.reduce((a, o) => a + o.amount, 0);
      const names = week.slice(0, 2).map(o => o.title + ' ' + C.relDays(o.days)).join('، ');
      if (R.total >= need) out.push({ lvl: 'ok', text: 'تا ۷ روز آینده ' + sh(need) + ' تعهد داری (' + names + '). موجودی‌ات کافی است.', act: 'obl' });
      else out.push({ lvl: 'bad', text: 'تا ۷ روز آینده ' + sh(need) + ' تعهد داری (' + names + ') ولی موجودی ' + sh(R.total) + ' است. ' + sh(need - R.total) + ' کم می‌آوری.', act: 'obl' });
    }
    const slow = S.customers.map(c => ({ c, r: R.cust[c.id] })).filter(x => x.r && x.r.bal > 0)
      .map(x => ({ c: x.c, bal: x.r.bal, days: C.diffDays(x.r.lastPay || x.r.first || today, today) }))
      .filter(x => x.days >= 30).sort((a, b) => b.bal - a.bal).slice(0, 2);
    slow.forEach(x => out.push({ lvl: 'warn', text: x.c.name + ' ' + C.toFa(x.days) + ' روز است پولی نداده؛ مانده ' + sh(x.bal) + '.', act: 'cust', id: x.c.id }));
    const m = R.month;
    if (m.sales > 0 && m.draw > Math.max(0, m.profit)) out.push({ lvl: 'warn', text: 'این ماه برداشت شخصی‌ات (' + sh(m.draw) + ') از سود ساده‌ی مغازه (' + sh(Math.max(0, m.profit)) + ') بیشتر شده.', act: 'report' });
    const last = S.settings.lastBackup;
    if (hasData && (!last || C.diffDays(last, today) >= 7)) out.push({ lvl: 'info', text: last ? 'یک هفته است پشتیبان نگرفتی. یک فایل پشتیبان بگیر که اگر گوشی عوض شد چیزی از دست نرود.' : 'هنوز پشتیبان نگرفته‌ای. یک بار از «تنظیمات» بگیر.', act: 'settings' });
    if (!out.length) out.push({ lvl: 'ok', text: 'فعلاً همه‌چیز مرتب است. تعهد نزدیکی نداری.' });
    return out;
  };

  /* ---------- کمک‌های داده ---------- */
  C.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  if (typeof module !== 'undefined' && module.exports) module.exports = C; else root.Core = C;
})(typeof window !== 'undefined' ? window : globalThis);
