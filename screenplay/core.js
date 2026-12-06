'use strict';
/* Screenplay — منطق خالص برنامه (بدون صفحه). در مرورگر window.Core و در node با require در دسترس است. */
(function (root) {
  const TYPES = [
    { t: 'scene', label: 'صحنه', ph: 'داخلی - مکان - زمان' },
    { t: 'action', label: 'توصیف', ph: 'آنچه دیده می‌شود…' },
    { t: 'char', label: 'شخصیت', ph: 'نام شخصیت' },
    { t: 'ost', label: 'متن تصویر', ph: 'متنی که روی ویدیو نوشته می‌شود' },
    { t: 'paren', label: 'حالت', ph: '(آرام)' },
    { t: 'dlg', label: 'دیالوگ', ph: 'دیالوگ…' },
    { t: 'trans', label: 'گذر', ph: 'کات به:' },
  ];
  const TYPE_SET = new Set(TYPES.map(x => x.t));

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const FA = '۰۱۲۳۴۵۶۷۸۹';
  const fa = n => String(n).replace(/\d/g, d => FA[d]);
  const toEnDigits = s => String(s).replace(/[۰-۹]/g, d => FA.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));

  const STATUS = [
    { k: 'idea', label: 'ایده' }, { k: 'write', label: 'در حال نوشتن' }, { k: 'ready', label: 'آماده‌ی ضبط' },
    { k: 'shot', label: 'ضبط شد' }, { k: 'done', label: 'منتشر شد' },
  ];
  const KINDS = ['ریلز', 'پست', 'استوری', 'یوتیوب', 'تبلیغ', 'سایر'];
  const COLORS = ['#0f766e', '#7c3aed', '#db2777', '#ea580c', '#2563eb', '#65a30d', '#0891b2', '#b45309'];
  function newClient(name, color) {
    const now = Date.now();
    return { id: uid(), name: name || 'مشتری تازه', handle: '', color: color || COLORS[0], notes: '', created: now, updated: now };
  }
  function newScript(title, clientId) {
    const now = Date.now();
    return { id: uid(), clientId: clientId || '', title: title || 'سناریوی بی‌نام', status: 'idea', kind: 'ریلز', due: '',
      author: '', contact: '', logline: '', notes: '', caption: '', tags: '', created: now, updated: now,
      blocks: [{ t: 'scene', x: '' }] };
  }
  const SEED = ['ویرا', 'زیگورات', 'دکتر مهسا صالحی', 'کلینیک ناروین'];
  function newState() {
    return { v: 1, clients: SEED.map((n, i) => newClient(n, COLORS[i])), scripts: [], settings: { fs: 17 } };
  }
  function cleanBlocks(bs) {
    const out = (Array.isArray(bs) ? bs : []).filter(b => b && typeof b === 'object')
      .map(b => ({ t: TYPE_SET.has(b.t) ? b.t : 'action', x: String(b.x == null ? '' : b.x).replace(/\r?\n/g, ' ') }));
    return out.length ? out : [{ t: 'scene', x: '' }];
  }
  function cleanScript(s) {
    const d = newScript();
    const o = Object.assign(d, s && typeof s === 'object' ? s : {});
    for (const k of ['clientId', 'title', 'kind', 'due', 'author', 'contact', 'logline', 'notes', 'caption', 'tags']) o[k] = String(o[k] == null ? '' : o[k]);
    if (!o.title.trim()) o.title = 'سناریوی بی‌نام';
    if (!STATUS.some(x => x.k === o.status)) o.status = 'idea';
    o.id = String(o.id || uid()); o.created = +o.created || Date.now(); o.updated = +o.updated || o.created;
    o.blocks = cleanBlocks(o.blocks);
    return o;
  }
  function cleanClient(c) {
    const o = Object.assign(newClient(), c && typeof c === 'object' ? c : {});
    for (const k of ['name', 'handle', 'color', 'notes']) o[k] = String(o[k] == null ? '' : o[k]);
    if (!o.name.trim()) o.name = 'بی‌نام';
    o.id = String(o.id || uid()); o.created = +o.created || Date.now(); o.updated = +o.updated || o.created;
    return o;
  }
  function migrate(st) {
    const fresh = !(st && typeof st === 'object');
    const s = Object.assign(fresh ? newState() : { v: 1, clients: [], scripts: [], settings: {} }, fresh ? {} : st);
    s.clients = (Array.isArray(s.clients) ? s.clients : []).map(cleanClient);
    s.scripts = (Array.isArray(s.scripts) ? s.scripts : []).map(cleanScript);
    const ids = new Set(s.clients.map(c => c.id));
    for (const sc of s.scripts) if (sc.clientId && !ids.has(sc.clientId)) sc.clientId = '';
    s.settings = Object.assign({ fs: 17 }, s.settings || {});
    s.v = 1;
    return s;
  }
  /* ادغام فایل پشتیبان با داده‌های فعلی: هر سناریو با id یکسان، نسخه‌ی تازه‌تر می‌ماند. */
  function mergeBackup(st, data) {
    const m = migrate(data && (data.scripts || data.clients) ? data : { scripts: Array.isArray(data) ? data : [data] });
    let added = 0, updated = 0;
    for (const c of m.clients) {
      const i = st.clients.findIndex(x => x.id === c.id);
      if (i < 0) st.clients.push(c); else if (c.updated > st.clients[i].updated) st.clients[i] = c;
    }
    const inc = m.scripts;
    for (const s of inc) {
      const i = st.scripts.findIndex(x => x.id === s.id);
      if (i < 0) { st.scripts.push(s); added++; } else if (s.updated > st.scripts[i].updated) { st.scripts[i] = s; updated++; }
    }
    return { added, updated };
  }

  /* ---------- رفتار کلید Enter ---------- */
  // بعد از هر نوع خط، خط بعدی چه باشد
  const NEXT = { scene: 'action', action: 'action', char: 'dlg', paren: 'dlg', dlg: 'char', trans: 'scene', ost: 'action' };
  const nextType = t => NEXT[t] || 'action';
  // Enter روی خط خالی: نوع همان خط عوض می‌شود (خط تازه ساخته نمی‌شود)
  const emptyEnterType = t => (t === 'action' ? 'char' : 'action');

  const SCENE_RE = /^\s*(داخلی|خارجی|داخلی\s*\/\s*خارجی|INT|EXT|INT\.?\/EXT|I\/E)[\s.\-–—:]/i;
  const TRANS_RE = /^\s*(کات|برش|دیزالو|فید|بلک|CUT|DISSOLVE|FADE|SMASH|MATCH)[^]*[:：.]\s*$/i;
  /* هنگام تمام شدن یک خط توصیف، اگر شبیه سرصحنه یا گذر بود نوعش را درست کن */
  function detectType(t, x) {
    if (t !== 'action') return t;
    if (SCENE_RE.test(x)) return 'scene';
    if (TRANS_RE.test(x) && x.length < 30) return 'trans';
    return t;
  }
  /* عوض کردن نوع خط؛ پرانتز برای «حالت» خودکار اضافه/حذف می‌شود */
  function convertText(from, to, x) {
    let s = x;
    if (from === 'paren' && to !== 'paren') s = s.replace(/^\s*\(\s*/, '').replace(/\s*\)\s*$/, '');
    if (to === 'paren' && from !== 'paren') { s = s.trim(); s = '(' + s.replace(/^\(/, '').replace(/\)$/, '') + ')'; }
    return s;
  }

  /* ---------- تحلیل سناریو ---------- */
  function scenes(blocks) {
    const out = []; let n = 0;
    blocks.forEach((b, i) => {
      if (b.t !== 'scene') return;
      n++;
      let first = '';
      for (let j = i + 1; j < blocks.length && blocks[j].t !== 'scene'; j++) if (blocks[j].x.trim()) { first = blocks[j].x.trim(); break; }
      out.push({ i, n, text: b.x.trim(), first });
    });
    return out;
  }
  const normName = s => s.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  function characters(blocks) {
    const m = new Map();
    blocks.forEach((b, i) => {
      if (b.t !== 'char') return;
      const name = normName(b.x); if (!name) return;
      const c = m.get(name) || { name, count: 0, first: i, scenes: new Set() };
      c.count++; m.set(name, c);
    });
    let sc = 0;
    blocks.forEach(b => { if (b.t === 'scene') sc++; else if (b.t === 'char') { const c = m.get(normName(b.x)); if (c) c.scenes.add(sc); } });
    return [...m.values()].map(c => ({ name: c.name, count: c.count, scenes: c.scenes.size, first: c.first }))
      .sort((a, b) => b.count - a.count || a.first - b.first);
  }
  function renameCharacter(blocks, from, to) {
    let n = 0; const t = to.trim(); if (!t) return 0;
    for (const b of blocks) if (b.t === 'char' && normName(b.x) === from) { b.x = b.x.replace(from, t); n++; }
    return n;
  }
  const words = s => (s.trim() ? s.trim().split(/\s+/).length : 0);
  function stats(blocks) {
    let w = 0, dlg = 0, sc = 0;
    for (const b of blocks) { w += words(b.x); if (b.t === 'dlg') dlg++; if (b.t === 'scene') sc++; }
    return { words: w, dialogues: dlg, scenes: sc, characters: characters(blocks).length };
  }

  /* ---------- پیشنهادها (دکمه‌های بالای صفحه‌کلید) ---------- */
  const SC_PREFIX = ['داخلی', 'خارجی', 'داخلی/خارجی'];
  const SC_TIME = ['روز', 'شب', 'صبح', 'عصر', 'غروب', 'سحر', 'ادامه', 'لحظاتی بعد'];
  const TRANS = ['کات به:', 'برش به:', 'دیزالو به:', 'فید این:', 'فید اوت.', 'بلک.'];
  const splitScene = x => x.split(/\s*[-–—]\s*/);
  function suggest(blocks, i, t, x) {
    const q = x.trim();
    const uniq = (arr) => [...new Set(arr)];
    if (t === 'scene') {
      const parts = splitScene(x);
      const hasDash = /[-–—]/.test(x);
      if (!hasDash) {
        return SC_PREFIX.filter(p => !q || (p.startsWith(q) && p !== q)).concat(q && SC_PREFIX.includes(q) ? [q] : [])
          .map(p => ({ label: p, value: p + ' - ' }));
      }
      const locs = uniq(blocks.filter((b, j) => j !== i && b.t === 'scene').map(b => splitScene(b.x)[1] || '').map(s => s.trim()).filter(Boolean));
      if (parts.length === 2) {
        const pre = parts[0].trim(), typed = parts[1].trim();
        return locs.filter(l => !typed || (l.startsWith(typed) && l !== typed)).slice(0, 8).map(l => ({ label: l, value: pre + ' - ' + l + ' - ' }));
      }
      if (parts.length >= 3) {
        const head = parts.slice(0, -1).join(' - '), typed = parts[parts.length - 1].trim();
        return SC_TIME.filter(tm => !typed || (tm.startsWith(typed) && tm !== typed)).map(tm => ({ label: tm, value: head + ' - ' + tm }));
      }
      return [];
    }
    if (t === 'char') {
      const all = characters(blocks.filter((b, j) => j !== i));
      if (!q) {
        // دو نفری که آخر حرف زدند (برای رفت‌وبرگشت گفتگو) اول بیایند
        const recent = [];
        for (let j = i - 1; j >= 0 && recent.length < 2; j--) {
          if (blocks[j].t === 'scene') break;
          if (blocks[j].t === 'char') { const n = normName(blocks[j].x); if (n && !recent.includes(n)) recent.push(n); }
        }
        const order = recent.length === 2 ? [recent[1], recent[0]] : recent;
        return uniq(order.concat(all.map(c => c.name))).slice(0, 10).map(n => ({ label: n, value: n }));
      }
      return all.filter(c => c.name.startsWith(q) && c.name !== q).slice(0, 10).map(c => ({ label: c.name, value: c.name }));
    }
    if (t === 'trans') return TRANS.filter(s => !q || (s.startsWith(q) && s !== q)).map(s => ({ label: s, value: s }));
    return [];
  }

  /* ---------- خروجی متنی ---------- */
  function toText(s) {
    const L = [s.title];
    if (s.author) L.push('نوشته‌ی ' + s.author);
    if (s.logline) L.push('', s.logline);
    L.push('', '');
    let n = 0, prev = null;
    for (const b of s.blocks) {
      const x = b.x.trim(); if (!x) continue;
      const gap = !(b.t === 'dlg' || b.t === 'paren') || !prev;
      if (gap && prev) L.push('');
      if (b.t === 'scene') { n++; L.push(fa(n) + '. ' + x); }
      else if (b.t === 'char') L.push('\t\t' + x);
      else if (b.t === 'paren') L.push('\t\t' + x);
      else if (b.t === 'dlg') L.push('\t' + x);
      else if (b.t === 'trans') L.push('\t\t\t' + x);
      else if (b.t === 'ost') L.push('[متن روی تصویر: ' + x + ']');
      else L.push(x);
      prev = b.t;
    }
    if (s.caption.trim()) L.push('', '', '— کپشن —', s.caption.trim());
    if (s.tags.trim()) L.push('', s.tags.trim());
    return L.join('\n') + '\n';
  }

  /* ---------- صفحه‌بندی برای PDF ---------- */
  // همه‌ی اندازه‌ها به پوینت (۷۲ در هر اینچ). کاغذ A4، راست‌به‌چپ؛ «start» سمت راست است.
  const GEOM = {
    W: 595.28, H: 841.89, top: 64, bottom: 64, right: 86, left: 58, fs: 12, lh: 21,
    col: { // فاصله از راست و چپ ستون متن
      scene: [0, 0], action: [0, 0], char: [0, 0], paren: [125, 125], dlg: [80, 80], trans: [0, 0], ost: [40, 40],
    },
    align: { scene: 'right', action: 'right', char: 'center', paren: 'center', dlg: 'right', trans: 'left', ost: 'center' },
    bold: { scene: true, char: true, trans: true, ost: true },
    before: { scene: 2, action: 1, char: 1, paren: 0, dlg: 0, trans: 1, ost: 1 },
  };
  function wrap(text, width, measure) {
    const out = [];
    for (const para of String(text).split('\n')) {
      const ws = para.split(/\s+/).filter(Boolean);
      if (!ws.length) { out.push(''); continue; }
      let line = '';
      for (let w of ws) {
        // کلمه‌ای که به تنهایی از ستون بلندتر است، شکسته می‌شود
        while (measure(w) > width && w.length > 1) {
          let k = w.length - 1;
          while (k > 1 && measure(w.slice(0, k)) > width) k--;
          if (line) { out.push(line); line = ''; }
          out.push(w.slice(0, k)); w = w.slice(k);
        }
        const tryL = line ? line + ' ' + w : w;
        if (!line || measure(tryL) <= width) line = tryL; else { out.push(line); line = w; }
      }
      if (line) out.push(line);
    }
    return out;
  }
  /* measure(text, bold) → عرض به پوینت. خروجی: صفحه‌ها، هر صفحه آرایه‌ای از خط‌ها {text, x, w, align, bold, y, num} */
  function layout(blocks, measure, g) {
    g = g || GEOM;
    const cw = g.W - g.right - g.left;
    const perPage = Math.floor((g.H - g.top - g.bottom) / g.lh);
    const items = [];
    let n = 0;
    for (const b of blocks) {
      let x = b.x.trim(); if (!x) continue;
      if (b.t === 'ost') x = '«' + x + '»';
      const [r, l] = g.col[b.t], w = cw - r - l, bold = !!g.bold[b.t];
      const lines = wrap(x, w, s => measure(s, bold));
      const it = { t: b.t, lines, before: g.before[b.t], x: g.left + l, w, align: g.align[b.t], bold };
      if (b.t === 'scene') it.num = ++n;
      items.push(it);
    }
    const pages = [[]];
    let row = 0;
    const page = () => pages[pages.length - 1];
    const newPage = () => { pages.push([]); row = 0; };
    const put = (it, line, k) => {
      page().push({ t: it.t, text: line, x: it.x, w: it.w, align: it.align, bold: it.bold, y: g.top + row * g.lh, num: k === 0 ? it.num : undefined });
      row++;
    };
    for (let i = 0; i < items.length; i++) {
      const it = items[i], nx = items[i + 1];
      const gap = row === 0 ? 0 : it.before;
      // سرصحنه، نام شخصیت و حالت نباید ته صفحه تنها بمانند
      const keep = (it.t === 'scene' || it.t === 'char' || it.t === 'paren') && nx ? Math.min(2, nx.lines.length) : 0;
      const need = gap + it.lines.length + keep;
      if (row + need <= perPage) { row += gap; it.lines.forEach((ln, k) => put(it, ln, k)); continue; }
      const room = perPage - row - gap;
      const splittable = (it.t === 'action' || it.t === 'dlg') && it.lines.length >= 4 && room >= 2 && it.lines.length - room >= 2;
      if (splittable) {
        row += gap;
        it.lines.slice(0, room).forEach((ln, k) => put(it, ln, k));
        newPage();
        it.lines.slice(room).forEach((ln, k) => put(it, ln, k + room));
        continue;
      }
      if (row > 0) newPage();
      it.lines.forEach((ln, k) => { if (row >= perPage) newPage(); put(it, ln, k); });
    }
    if (!page().length && pages.length > 1) pages.pop();
    return { pages, perPage };
  }

  /* ---------- ساخت فایل PDF از تصویرهای JPEG صفحه‌ها ---------- */
  function buildPdf(imgs, ptW, ptH) {
    const enc = s => { const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) & 255; return a; };
    const chunks = []; let len = 0; const offs = [];
    const push = a => { if (typeof a === 'string') a = enc(a); chunks.push(a); len += a.length; };
    const obj = (id, body) => { offs[id] = len; push(id + ' 0 obj\n'); body(); push('\nendobj\n'); };
    const W = ptW.toFixed(2), H = ptH.toFixed(2);
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const n = imgs.length, pageId = i => 3 + i * 3;
    obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
    obj(2, () => push('<< /Type /Pages /Count ' + n + ' /Kids [' + imgs.map((_, i) => pageId(i) + ' 0 R').join(' ') + '] >>'));
    imgs.forEach((im, i) => {
      const p = pageId(i);
      obj(p, () => push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /XObject << /I' + i + ' ' + (p + 2) + ' 0 R >> >> /Contents ' + (p + 1) + ' 0 R >>'));
      const cs = 'q ' + W + ' 0 0 ' + H + ' 0 0 cm /I' + i + ' Do Q';
      obj(p + 1, () => { push('<< /Length ' + cs.length + ' >>\nstream\n'); push(cs); push('\nendstream'); });
      obj(p + 2, () => {
        push('<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.jpeg.length + ' >>\nstream\n');
        push(im.jpeg); push('\nendstream');
      });
    });
    const total = 3 + n * 3, xref = len;
    let x = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
    for (let i = 1; i < total; i++) x += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
    push(x + 'trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    const out = new Uint8Array(len); let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  }

  /* ---------- تاریخ شمسی (الگوریتم jalaali) ---------- */
  const div = (a, b) => ~~(a / b), mod = (a, b) => a - ~~(a / b) * b;
  const BRK = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
  function jalCal(jy) {
    const gy = jy + 621; let leapJ = -14, jp = BRK[0], jump = 0;
    for (let i = 1; i < BRK.length; i++) { const jm = BRK[i]; jump = jm - jp; if (jy < jm) break; leapJ += div(jump, 33) * 8 + div(mod(jump, 33), 4); jp = jm; }
    let n = jy - jp;
    leapJ += div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
    if (mod(jump, 33) === 4 && jump - n === 4) leapJ++;
    const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
    if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
    let leap = mod(mod(n + 1, 33) - 1, 4); if (leap === -1) leap = 4;
    return { leap, gy, march: 20 + leapJ - leapG };
  }
  function g2d(gy, gm, gd) {
    let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
    return d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  }
  function d2g(jdn) {
    let j = 4 * jdn + 139361631; j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
    const i = div(mod(j, 1461), 4) * 5 + 308, gd = div(mod(i, 153), 5) + 1, gm = mod(div(i, 153), 12) + 1;
    return { gy: div(j, 1461) - 100100 + div(8 - gm, 6), gm, gd };
  }
  const j2d = (jy, jm, jd) => g2d(jalCal(jy).gy, 3, jalCal(jy).march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
  function d2j(jdn) {
    const gy = d2g(jdn).gy; let jy = gy - 621; const r = jalCal(jy); let k = jdn - g2d(gy, 3, r.march);
    if (k >= 0) { if (k <= 185) return { jy, jm: 1 + div(k, 31), jd: mod(k, 31) + 1 }; k -= 186; }
    else { jy--; k += 179; if (r.leap === 1) k++; }
    return { jy, jm: 7 + div(k, 30), jd: mod(k, 30) + 1 };
  }
  const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  const pad = n => String(n).padStart(2, '0');
  const todayJ = (now) => { const d = new Date(now || Date.now()); const j = d2j(g2d(d.getFullYear(), d.getMonth() + 1, d.getDate())); return j.jy + '-' + pad(j.jm) + '-' + pad(j.jd); };
  const parseJ = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? { jy: +m[1], jm: +m[2], jd: +m[3] } : null; };
  const monthLen = (jy, jm) => (jm <= 6 ? 31 : jm <= 11 ? 30 : (jalCal(jy).leap === 0 ? 30 : 29));
  /* چند روز تا این تاریخ شمسی مانده (منفی یعنی گذشته) */
  function daysUntil(s, now) {
    const a = parseJ(s), b = parseJ(todayJ(now)); if (!a) return null;
    return j2d(a.jy, a.jm, a.jd) - j2d(b.jy, b.jm, b.jd);
  }
  function fmtJ(s, now) {
    const a = parseJ(s); if (!a) return '';
    const y = parseJ(todayJ(now)).jy;
    return fa(a.jd) + ' ' + MONTHS[a.jm - 1] + (a.jy !== y ? ' ' + fa(a.jy) : '');
  }
  function dueLabel(s, now) {
    const d = daysUntil(s, now); if (d == null) return '';
    if (d === 0) return 'امروز'; if (d === 1) return 'فردا'; if (d === -1) return 'دیروز';
    if (d < 0) return fa(-d) + ' روز گذشته';
    if (d < 7) return fa(d) + ' روز دیگر';
    return fmtJ(s, now);
  }

  /* ---------- تاریخ نسبی ---------- */
  function relTime(ts, now) {
    now = now || Date.now();
    const d0 = new Date(now); d0.setHours(0, 0, 0, 0);
    const days = Math.ceil((d0 - ts) / 864e5);
    if (ts >= d0.getTime()) {
      const m = Math.floor((now - ts) / 6e4);
      if (m < 1) return 'همین الان';
      if (m < 60) return fa(m) + ' دقیقه پیش';
      return 'امروز';
    }
    if (days <= 1) return 'دیروز';
    if (days < 30) return fa(days) + ' روز پیش';
    if (days < 365) return fa(Math.floor(days / 30)) + ' ماه پیش';
    return fa(Math.floor(days / 365)) + ' سال پیش';
  }

  const Core = { MONTHS, todayJ, parseJ, monthLen, daysUntil, fmtJ, dueLabel, d2j, j2d, g2d, TYPES, STATUS, KINDS, COLORS, newClient, cleanClient, uid, fa, toEnDigits, newScript, newState, migrate, cleanScript, mergeBackup, nextType, emptyEnterType, detectType, convertText,
    scenes, characters, renameCharacter, normName, stats, words, suggest, toText, GEOM, wrap, layout, buildPdf, relTime };
  if (typeof module === 'object' && module.exports) module.exports = Core; else root.Core = Core;
})(typeof self !== 'undefined' ? self : this);
