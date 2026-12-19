'use strict';

let zigguratTab = 'purchase';
const zigguratScope = 'ziggurat';
const settlementKinds = [
  { v: 'payment', t: 'پرداخت از حساب یا نقد' },
  { v: 'cheque', t: 'چک داده‌شده' },
  { v: 'exchange', t: 'تعویض کالا' },
  { v: 'return', t: 'مرجوعی کالا' },
];
const supplierName = id => S.suppliers.find(supplier => supplier.id === id)?.name || 'طرف حساب';
const zigguratButton = (label, onclick, style = 'btn sec sm') => h('button', { type: 'button', class: style, onclick }, label);
const zigguratMoney = amount => C.fmt(amount) + ' تومان';
const zigguratLine = (label, value) => h('div', { class: 'kv' }, h('span', null, label), h('b', null, value));
const zigguratNewest = (a, b) => (b.date || '').localeCompare(a.date || '');

function saveZiggurat(changes) {
  const previous = Object.fromEntries(Object.keys(changes).map(key => [key, S[key]]));
  Object.assign(S, changes);
  if (save()) return true;
  Object.assign(S, previous);
  return false;
}

function zigguratSupplierForm(supplier, after) {
  sheet(supplier ? 'ویرایش طرف حساب' : 'طرف حساب جدید', (b, close) => {
    const name = textIn('نام شخص یا شرکت', supplier?.name);
    const phone = h('input', { type: 'tel', value: supplier?.phone || '', autocomplete: 'off' });
    const address = h('textarea', { rows: 2 }, supplier?.address || '');
    const plaque = textIn('', supplier?.plaque);
    const note = textIn('', supplier?.note);
    const err = errBox();
    b.append(field('نام', name), field('شماره تلفن', phone), field('آدرس', address),
      field('پلاک / واحد', plaque), field('یادداشت', note), err,
      zigguratButton('ذخیرهٔ طرف حساب', () => {
        if (!name.value.trim()) { err.textContent = 'نام طرف حساب را بنویس.'; return; }
        const next = { id: supplier?.id || C.uid(), name: name.value.trim(), phone: phone.value.trim(),
          address: address.value.trim(), plaque: plaque.value.trim(), note: note.value.trim() };
        const suppliers = supplier ? S.suppliers.map(item => item === supplier ? next : item) : [...S.suppliers, next];
        if (!saveZiggurat({ suppliers })) return;
        close(); render(); after?.(next); toast('طرف حساب ذخیره شد');
      }, 'btn'));
  });
}

function zigguratSettlements(capacity) {
  const rows = [], list = h('div'), target = h('div', { class: 'summary', role: 'status' });
  const sum = () => C.moneyRound(rows.reduce((total, row) => total + row.amount.get(), 0));
  const update = () => {
    const left = C.moneyRound(capacity() - sum());
    target.textContent = left < 0 ? 'جمع تسویه از مبلغ قابل تسویه بیشتر است.'
      : 'مانده پس از این ثبت: ' + zigguratMoney(left);
  };
  const add = () => {
    const kind = selectEl(settlementKinds, 'payment');
    const amount = moneyField('مبلغ این بخش', 0, update);
    const account = selectEl(accOpts(), defAcc('ziggurat', 'a_mellat'));
    const chequeDate = optDateField('سررسید چک (اختیاری)');
    const reference = textIn('شمارهٔ چک (اختیاری)');
    const item = textIn('نام و تعداد کالا');
    const paymentFields = field('از کدام حساب؟', account);
    const chequeFields = h('div', null, chequeDate.el, field('شمارهٔ چک', reference));
    const itemFields = field('کالای تعویضی یا مرجوعی', item);
    const row = { kind, amount, account, chequeDate, reference, item };
    const box = h('div', { class: 'sub' }, field('روش تسویه', kind), amount.el,
      paymentFields, chequeFields, itemFields, zigguratButton('حذف این ردیف', () => {
        rows.splice(rows.indexOf(row), 1); box.remove(); update();
      }));
    const show = () => {
      paymentFields.hidden = kind.value !== 'payment';
      chequeFields.hidden = kind.value !== 'cheque';
      itemFields.hidden = kind.value !== 'exchange' && kind.value !== 'return';
    };
    kind.addEventListener('change', show);
    rows.push(row); list.append(box); show(); update();
  };
  const read = () => {
    const entries = [];
    for (const row of rows) {
      const type = row.kind.value, amount = row.amount.get();
      const rawAmount = row.amount.input.value.trim();
      if (rawAmount && !Number.isFinite(C.calc(rawAmount))) throw new Error('مبلغ یکی از ردیف‌های تسویه درست نیست.');
      if (type === 'payment' || type === 'cheque') {
        if (amount <= 0) throw new Error('مبلغ پرداخت یا چک باید بیشتر از صفر باشد.');
        if (type === 'payment') {
          if (!S.accounts.some(account => account.id === row.account.value)) throw new Error('حساب پرداخت را دوباره انتخاب کن.');
          entries.push({ type, amount, acc: row.account.value });
          rememberAcc('ziggurat', row.account.value);
        } else {
          const date = row.chequeDate.get();
          if (date === false) throw new Error('تاریخ سررسید چک درست نیست.');
          entries.push({ type, amount, date, reference: row.reference.value.trim() });
        }
      } else {
        const item = row.item.value.trim();
        if (!item || amount < 0) throw new Error('برای تعویض یا مرجوعی، توضیح کالا و در صورت وجود مبلغ کسرشده را وارد کن.');
        entries.push({ type, amount, item });
      }
    }
    return entries;
  };
  const el = h('div', { class: 'field' }, zigguratButton('+ افزودن روش تسویه', add), list, target);
  update();
  return { el, add, update, read };
}

function storeZigguratPurchase(purchase, entries, date) {
  const payments = [], cheques = [], adjustments = [...(purchase.adjustments || [])];
  for (const entry of entries) {
    if (entry.type === 'payment') {
      payments.push({ id: C.uid(), t: 'dpay', purchase: purchase.id, date, amount: entry.amount, acc: entry.acc });
    } else if (entry.type === 'cheque') {
      cheques.push({ id: C.uid(), purchase: purchase.id, amount: entry.amount, date: entry.date, issued: date,
        reference: entry.reference, to: supplierName(purchase.supplier), status: 'pending' });
    } else {
      adjustments.push({ ...entry, id: C.uid(), date });
    }
  }
  const next = { ...purchase, adjustments };
  const tx = S.tx.some(t => t.id === next.id) ? S.tx.map(t => t.id === next.id ? next : t) : [...S.tx, next];
  return saveZiggurat({ tx: [...tx, ...payments], cheques: [...S.cheques, ...cheques] });
}

function zigguratPurchaseForm(purchase, preselect) {
  sheet(purchase ? 'ویرایش خرید زیگورات' : 'خرید جدید زیگورات', (b, close) => {
    const supplier = h('select', { 'aria-label': 'طرف حساب' });
    const fillSuppliers = id => supplier.replaceChildren(h('option', { value: '' }, 'انتخاب طرف حساب'),
      ...S.suppliers.slice().sort(byName).map(s => h('option', { value: s.id, selected: s.id === id }, s.name)));
    fillSuppliers(purchase?.supplier || preselect);
    const items = h('textarea', { rows: 3, placeholder: 'نام و تعداد کالاها را بنویس' }, purchase?.title || '');
    let settlement;
    const total = moneyField('مبلغ کل خرید قبل از تسویه', purchase?.total, () => settlement?.update());
    const date = dateField('تاریخ خرید', purchase?.date);
    const due = optDateField('تاریخ توافق‌شده برای تسویه (اختیاری)', purchase?.due);
    const note = textIn('شماره فاکتور، شرایط توافق یا توضیح', purchase?.note);
    const project = projectSelect(purchase?.project);
    if (!purchase) settlement = zigguratSettlements(total.get);
    const err = errBox();
    b.append(field('طرف حساب', supplier, zigguratButton('+ طرف حساب جدید', () => zigguratSupplierForm(null, s => fillSuppliers(s.id)))),
      field('چه چیزی خریدی؟', items), total.el, date.el, settlement?.el, due.el,
      field('یادداشت', note), projectField(project), err,
      zigguratButton('ذخیرهٔ خرید', () => {
        const amount = total.get(), boughtOn = date.get(), promisedOn = due.get();
        if (!S.suppliers.some(s => s.id === supplier.value)) { err.textContent = 'طرف حساب را انتخاب کن.'; return; }
        if (!items.value.trim() || amount <= 0) { err.textContent = 'شرح کالاها و مبلغ خرید را بنویس.'; return; }
        if (!boughtOn || promisedOn === false) { err.textContent = 'تاریخ خرید یا تسویه درست نیست.'; return; }
        const record = purchase && C.zigguratPurchases(S).get(purchase.id);
        if (purchase && record?.purchase !== purchase) { err.textContent = 'این خرید تغییر کرده است. دوباره بازش کن.'; return; }
        let entries;
        try { entries = settlement?.read() || []; } catch (e) { err.textContent = e.message; return; }
        const committed = record ? record.paid + record.pending + record.credit : entries.reduce((sum, entry) => sum + entry.amount, 0);
        if (C.moneyRound(committed - amount) > 0) { err.textContent = 'جمع پرداخت‌ها، چک‌ها و کسری کالا از مبلغ خرید بیشتر است.'; return; }
        const next = { ...purchase, id: purchase?.id || C.uid(), t: 'purchase', kind: 'stock', scope: zigguratScope,
          title: items.value.trim(), supplier: supplier.value, total: amount, date: boughtOn, due: promisedOn,
          note: note.value.trim(), project: project?.value || undefined };
        if (!storeZigguratPurchase(next, entries, boughtOn)) return;
        close(); render(); toast('خرید زیگورات ذخیره شد');
      }, 'btn'));
  });
}

function zigguratSettleForm(id, after) {
  sheet('ثبت تسویهٔ خرید', (b, close) => {
    const capacity = () => C.zigguratPurchases(S).get(id)?.remaining || 0;
    const settlement = zigguratSettlements(capacity);
    const date = dateField('تاریخ ثبت تسویه');
    const err = errBox();
    settlement.add();
    b.append(date.el, settlement.el, err, zigguratButton('ذخیرهٔ تسویه', () => {
      const record = C.zigguratPurchases(S).get(id), paidOn = date.get();
      if (!record || !paidOn) { err.textContent = 'خرید پیدا نشد یا تاریخ درست نیست.'; return; }
      let entries;
      try { entries = settlement.read(); } catch (e) { err.textContent = e.message; return; }
      if (!entries.length) { err.textContent = 'یک ردیف تسویه اضافه کن.'; return; }
      if (C.moneyRound(entries.reduce((sum, entry) => sum + entry.amount, 0) - record.remaining) > 0) {
        err.textContent = 'مبلغ تسویه از ماندهٔ خرید بیشتر است.'; return;
      }
      if (!storeZigguratPurchase(record.purchase, entries, paidOn)) return;
      close(); render(); after(); toast('تسویه ذخیره شد');
    }, 'btn'));
  });
}

function zigguratPurchaseDetail(id) {
  const record = C.zigguratPurchases(S).get(id);
  if (!record) return;
  const { purchase, payments, cheques, adjustments, paid, pending, credit, remaining } = record;
  sheet('جزئیات خرید زیگورات', (b, close) => {
    const reopen = () => zigguratPurchaseDetail(id);
    const receipt = receiptField(purchase);
    const rows = [
      ...payments.map(t => zigguratButton('پرداخت از ' + accName(t.acc) + ' · ' + zigguratMoney(t.amount) + ' · ' + C.fmtDate(t.date), () => {
        close(); txSheet(t, reopen);
      })),
      ...cheques.map(ch => {
        const label = 'چک' + (ch.reference ? ' ' + ch.reference : '') + ' · ' + zigguratMoney(ch.amount)
          + ' · ' + (ch.status === 'passed' ? 'پاس شده' : 'در انتظار پاس شدن')
          + (ch.date ? ' · سررسید ' + C.fmtDate(ch.date) : ' · بدون سررسید');
        const payment = S.tx.find(t => t.t === 'chq' && t.cheque === ch.id);
        return zigguratButton(label, () => {
          if (receipt.getAttribute('aria-busy') === 'true') return;
          close();
          if (payment) txSheet(payment, reopen);
          else payObl({ kind: 'cheque', id: ch.id }, reopen);
        });
      }),
      ...adjustments.map(item => h('div', { class: 'sub' },
        h('div', null, (item.type === 'exchange' ? 'تعویض' : 'مرجوعی') + ' · ' + item.item + ' · ' + zigguratMoney(item.amount)),
        h('div', { class: 'sm mut' }, C.fmtDate(item.date)),
        zigguratButton('حذف این مورد', () => {
          if (receipt.getAttribute('aria-busy') === 'true' || !confirm('این مورد از تسویه حذف شود؟')) return;
          const next = { ...purchase, adjustments: adjustments.filter(row => row.id !== item.id) };
          if (saveZiggurat({ tx: S.tx.map(t => t === purchase ? next : t) })) { close(); render(); reopen(); }
        }))),
    ];
    b.append(h('div', { class: 'card' }, h('b', null, supplierName(purchase.supplier)),
      h('div', { class: 'ntext' }, purchase.title), h('div', { class: 'sm mut' }, C.fmtDate(purchase.date)),
      purchase.note ? h('div', { class: 'ntext' }, purchase.note) : '',
      purchaseProjectField(purchase)),
      h('div', { class: 'card' }, zigguratLine('مبلغ خرید', zigguratMoney(purchase.total)),
        zigguratLine('پرداخت شده', zigguratMoney(paid)), zigguratLine('چک در انتظار پاس شدن', zigguratMoney(pending)),
        zigguratLine('کسر از بابت تعویض و مرجوعی', zigguratMoney(credit)),
        zigguratLine('ماندهٔ بدون چک', zigguratMoney(remaining)),
        remaining > 0 ? h('div', { class: 'sm mut' }, purchase.due ? 'تاریخ توافق: ' + C.fmtDate(purchase.due) : 'تاریخ تسویه تعیین نشده') :
          h('div', { class: 'sm ' + (pending ? 'mut' : 'pos') }, pending ? 'مانده در انتظار پاس شدن چک است.' : 'تسویه شده')),
      h('h2', null, 'ریز تسویه'), rows.length ? h('div', { class: 'ziggurat-actions' }, rows) : h('div', { class: 'empty' }, 'تسویه‌ای ثبت نشده.'),
      receipt,
      h('div', { class: 'btns' },
        zigguratButton('+ ثبت تسویه', () => {
          if (receipt.getAttribute('aria-busy') === 'true') return;
          close(); zigguratSettleForm(id, reopen);
        }, 'btn'),
        zigguratButton('ویرایش خرید', () => {
          if (receipt.getAttribute('aria-busy') === 'true') return;
          close(); zigguratPurchaseForm(purchase);
        }, 'btn sec')),
      zigguratButton('حذف خرید', () => {
        if (receipt.getAttribute('aria-busy') === 'true' || !confirm('این خرید و تمام پرداخت‌ها و چک‌های مرتبط حذف شوند؟')) return;
        const chequeIds = new Set(cheques.map(ch => ch.id));
        if (saveZiggurat({
          tx: S.tx.filter(t => t.id !== id && t.purchase !== id && !chequeIds.has(t.cheque)),
          cheques: S.cheques.filter(ch => ch.purchase !== id),
        })) { close(); render(); toast('خرید حذف شد'); }
      }, 'btn sec sm negc'));
  });
}

function zigguratChequeSheet(ch, purchase, back) {
  sheet('پاس شدن چک زیگورات', (b, close) => {
    const account = accSelectWithWarn(defAcc('chq', 'a_mellat'), ch.amount);
    const date = dateField('تاریخ پاس شدن');
    const err = errBox();
    b.append(h('div', { class: 'summary' }, supplierName(purchase.supplier) + ' · ' + zigguratMoney(ch.amount)),
      field('از کدام حساب کم شد؟', account.sel, account.w), date.el, err,
      zigguratButton('چک پاس شد', () => {
        const paidOn = date.get();
        if (!paidOn) { err.textContent = 'تاریخ پاس شدن را درست بنویس.'; return; }
        if (!S.cheques.includes(ch) || ch.status !== 'pending') { err.textContent = 'وضعیت چک تغییر کرده است.'; return; }
        const payment = { id: C.uid(), t: 'chq', date: paidOn, amount: ch.amount, acc: account.sel.value, cheque: ch.id };
        if (saveZiggurat({ tx: [...S.tx, payment], cheques: S.cheques.map(c => c === ch ? { ...ch, status: 'passed' } : c) })) {
          close(); render(); back?.(); toast('چک پاس شد');
        }
      }, 'btn'),
      h('div', { class: 'btns ziggurat-actions' },
        zigguratButton('ویرایش چک', () => { close(); chequeForm(ch, back); }),
        zigguratButton('حذف چک', () => {
          if (confirm('این چک از خرید حذف شود؟') && saveZiggurat({ cheques: S.cheques.filter(c => c !== ch) })) {
            close(); render(); back?.(); toast('چک حذف شد');
          }
        })));
  });
}

function zigguratChequeEdit(ch, purchase, back) {
  sheet('ویرایش چک زیگورات', (b, close) => {
    const amount = moneyField('مبلغ چک', ch.amount);
    const date = optDateField('سررسید چک (اختیاری)', ch.date);
    const reference = textIn('', ch.reference);
    const err = errBox();
    b.append(amount.el, date.el, field('شمارهٔ چک', reference), err,
      zigguratButton('ذخیرهٔ چک', () => {
        const value = amount.get(), due = date.get();
        const record = C.zigguratPurchases(S).get(purchase.id);
        if (!record?.cheques.includes(ch) || ch.status !== 'pending') { err.textContent = 'وضعیت چک تغییر کرده است.'; return; }
        if (value <= 0 || C.moneyRound(value - ch.amount - record.remaining) > 0) {
          err.textContent = 'مبلغ چک باید بیشتر از صفر و در حد ماندهٔ خرید باشد.'; return;
        }
        if (due === false) { err.textContent = 'سررسید چک درست نیست.'; return; }
        const next = { ...ch, amount: value, date: due, reference: reference.value.trim() };
        if (saveZiggurat({ cheques: S.cheques.map(c => c === ch ? next : c) })) {
          close(); render(); back?.(); toast('چک ذخیره شد');
        }
      }, 'btn'));
  });
}

function zigguratExpenseForm() {
  sheet('ثبت هزینهٔ زیگورات', (b, close) => {
    const title = textIn('مثلاً اجاره، حمل یا بسته‌بندی');
    const amount = moneyField('مبلغ هزینه');
    const date = dateField('تاریخ');
    const account = selectEl(accOpts(), defAcc('zigguratExpense', 'a_cash'));
    const note = textIn('');
    const project = projectSelect();
    const receipt = pendingPhoto('عکس رسید یا فاکتور (اختیاری)');
    const err = errBox();
    b.append(field('عنوان هزینه', title), amount.el, field('از کدام حساب؟', account), date.el,
      field('یادداشت (اختیاری)', note), receipt.el, projectField(project), err,
      zigguratButton('ثبت هزینه', () => {
        const cat = title.value.trim(), value = amount.get(), paidOn = date.get();
        if (receipt.busy()) { err.textContent = 'صبر کن تا عکس ذخیره شود.'; return; }
        if (!cat || value <= 0 || !paidOn) { err.textContent = 'عنوان، مبلغ و تاریخ هزینه را کامل کن.'; return; }
        const next = { id: C.uid(), t: 'expense', scope: zigguratScope, cat, amount: value, date: paidOn,
          acc: account.value, note: note.value.trim(), project: project?.value || undefined };
        if (receipt.get()) next.receipt = receipt.get();
        const settings = { ...S.settings, lastAcc: { ...S.settings.lastAcc, zigguratExpense: account.value } };
        if (!saveZiggurat({ tx: [...S.tx, next], settings })) return;
        close(); render(); toast('هزینهٔ زیگورات ثبت شد');
      }, 'btn'));
  });
}

function zigguratPurchaseList(records, open = zigguratPurchaseDetail) {
  const sorted = [...records].sort((a, b) => zigguratNewest(a.purchase, b.purchase));
  if (!sorted.length) return h('div', { class: 'empty' }, 'خریدی ثبت نشده.');
  return h('div', { class: 'card list project-list' }, sorted.map(({ purchase, remaining, pending }) =>
    h('button', { type: 'button', class: 'it', onclick: () => open(purchase.id) },
      h('span', { class: 'm' }, h('b', null, purchase.title), h('span', { class: 'sm mut' },
        supplierName(purchase.supplier) + ' · ' + C.fmtDate(purchase.date))),
      h('span', { class: 'sm' }, num(purchase.total), h('span', { class: 'sm mut ziggurat-state' },
        remaining > 0 ? 'مانده ' + C.fmtShort(remaining) : pending ? 'چک در انتظار' : 'تسویه شده')))));
}

function zigguratSuppliers() {
  sheet('طرف حساب‌های زیگورات', b => {
    const list = h('div', { class: 'list project-list' });
    const show = () => list.replaceChildren(...(S.suppliers.length ? S.suppliers.slice().sort(byName).map(s =>
      h('button', { type: 'button', class: 'it', onclick: () => zigguratSupplierDetail(s.id, show) },
        h('span', { class: 'm' }, h('b', null, s.name)), h('span', { class: 'sm mut' }, s.phone))) :
      [h('div', { class: 'empty' }, 'طرف حسابی ثبت نشده.')]));
    b.append(zigguratButton('+ طرف حساب جدید', () => zigguratSupplierForm(null, show)), list);
    show();
  });
}

function zigguratSupplierDetail(id, after) {
  const supplier = S.suppliers.find(s => s.id === id);
  if (!supplier) return;
  const records = [...C.zigguratPurchases(S).values()].filter(record => record.purchase.supplier === id);
  sheet(supplier.name, (b, close) => {
    b.append(h('div', { class: 'card' },
      supplier.phone ? zigguratLine('شماره تلفن', h('bdi', null, supplier.phone)) : '',
      supplier.address ? zigguratLine('آدرس', supplier.address) : '',
      supplier.plaque ? zigguratLine('پلاک / واحد', supplier.plaque) : '',
      supplier.note ? h('div', { class: 'ntext' }, supplier.note) : '',
      zigguratLine('ماندهٔ خریدها', zigguratMoney(records.reduce((sum, r) => sum + r.remaining + r.pending, 0)))),
      h('div', { class: 'btns ziggurat-actions' },
        zigguratButton('+ خرید برای این طرف حساب', () => { close(); zigguratPurchaseForm(null, id); }, 'btn'),
        zigguratButton('ویرایش طرف حساب', () => {
          close(); zigguratSupplierForm(supplier, () => { after(); zigguratSupplierDetail(id, after); });
        }, 'btn sec')),
      h('h2', null, 'خریدها'), zigguratPurchaseList(records, purchaseId => { close(); zigguratPurchaseDetail(purchaseId); }));
  });
}

/* ---------- کرایهٔ مغازه: قرارداد، عکس‌ها و ماه‌به‌ماه ---------- */
// قرارداد انتخاب‌شده در هر بخش (زیگورات یا خانه)
const leasePick = { ziggurat: '', home: '' };
const leaseById = id => S.leases.find(lease => lease.id === id);
const leaseName = lease => 'کرایهٔ ' + C.leaseTitle(lease);

// عکس را کوچک می‌کند و در انبار عکس‌ها می‌گذارد؛ عکسی که به ثبتی وصل نشود خودش بعداً پاک می‌شود.
async function storePhoto(file, maxSide) {
  const blob = await shrinkReceipt(file, maxSide);
  const id = receiptId();
  await IDB.put('imgs', id, blob);
  return id;
}
function showPhoto(id, title, onDelete) {
  IDB.get('imgs', id).then(blob => {
    if (!blob) { toast('این عکس روی دستگاه پیدا نشد.'); return; }
    sheet(title, (b, close) => {
      const url = URL.createObjectURL(blob);
      b.append(h('img', { class: 'receipt-image', alt: title, src: url }));
      if (onDelete) b.append(h('div', { style: 'height:10px' }), zigguratButton('حذف این عکس', () => {
        if (confirm('این عکس حذف شود؟') && onDelete()) close();
      }, 'btn sec sm negc'));
      return hidden => { if (!hidden) URL.revokeObjectURL(url); };
    });
  }).catch(() => toast('باز کردن عکس ممکن نبود.'));
}
function photoThumb(id, label, onclick) {
  const img = h('img', { alt: label });
  IDB.get('imgs', id).then(blob => {
    if (!blob) { img.replaceWith(h('span', { class: 'sm mut' }, 'پیدا نشد')); return; }
    const url = URL.createObjectURL(blob);
    img.addEventListener('load', () => URL.revokeObjectURL(url), { once: true });
    img.src = url;
  }).catch(() => { });
  return h('button', { type: 'button', class: 'lease-thumb', 'aria-label': label, onclick }, img);
}
// انتخاب عکس پیش از ذخیرهٔ ثبت (رسید پرداخت)
function pendingPhoto(label) {
  let id = '', busy = false;
  const picker = h('input', { type: 'file', accept: 'image/*', hidden: true });
  const status = h('div', { class: 'sm mut', role: 'status' });
  const actions = h('div', { class: 'btns' });
  const draw = () => actions.replaceChildren(
    h('button', { type: 'button', class: 'btn sec sm', disabled: busy, onclick: () => picker.click() }, id ? 'تعویض عکس' : '📎 افزودن عکس'),
    id ? photoThumb(id, label, () => showPhoto(id, label)) : '',
    id ? h('button', { type: 'button', class: 'btn sec sm negc', disabled: busy, onclick: () => { id = ''; status.textContent = ''; draw(); } }, 'برداشتن') : '');
  picker.addEventListener('change', async () => {
    const file = picker.files[0]; picker.value = '';
    if (!file || busy) return;
    busy = true; draw(); status.textContent = 'در حال آماده‌سازی عکس…';
    try { id = await storePhoto(file); status.textContent = 'عکس آماده است.'; }
    catch (e) { status.textContent = 'عکس ذخیره نشد. یک عکس JPG یا PNG امتحان کن.'; }
    finally { busy = false; draw(); }
  });
  draw();
  return { el: field(label, picker, actions, status), get: () => id, busy: () => busy };
}

function zigguratLeaseForm(lease, renewFrom, scope = zigguratScope) {
  const base = lease || renewFrom;
  if (base) scope = C.leaseScope(base);
  const place = scope === 'home' ? 'خانه' : 'مغازه';
  sheet(lease ? 'ویرایش قرارداد کرایه' : renewFrom ? 'تمدید قرارداد کرایه' : 'قرارداد کرایهٔ ' + place, (b, close) => {
    const title = textIn(scope === 'home' ? 'مثلاً خانه' : 'مثلاً مغازه یا انبار', base?.title || place);
    const landlord = textIn('نام صاحب‌ملک', base?.landlord);
    const phone = h('input', { type: 'tel', value: base?.phone || '', autocomplete: 'off' });
    const deposit = moneyField('مبلغ رهن (ودیعه)', base?.deposit);
    const rent = moneyField(renewFrom ? 'کرایهٔ ماهانهٔ جدید' : 'کرایهٔ ماهانه', base?.rent);
    const firstDay = lease?.start || renewFrom?.end || today();
    const start = dateField('تاریخ شروع قرارداد', firstDay);
    const end = dateField('تاریخ پایان قرارداد', lease?.end || C.addMonths(firstDay, 12));
    const length = h('div', { class: 'chips', style: 'flex-wrap:wrap;margin:-6px 0 12px' },
      [['۶ ماه', 6], ['یک‌ساله', 12], ['دو ساله', 24]].map(([label, n]) => h('button', { type: 'button', class: 'chip', onclick: () => {
        const from = start.get(); if (from) end.set(C.addMonths(from, n));
      } }, label)));
    const day = h('input', { type: 'text', inputmode: 'numeric', value: base?.day ? C.toFa(base.day) : '', placeholder: 'خالی = همان روزِ شروع قرارداد' });
    const note = h('textarea', { rows: 2, placeholder: 'مثلاً شرایط قرارداد، شارژ، قبض‌ها' }, lease?.note || '');
    const err = errBox();
    b.append(renewFrom ? h('div', { class: 'summary' }, 'قرارداد قبلی: ' + C.fmtDate(renewFrom.start) + ' تا ' + C.fmtDate(renewFrom.end) + ' · کرایه ' + zigguratMoney(renewFrom.rent)) : '',
      field('عنوان', title), field('صاحب‌ملک', landlord), field('شماره تلفن صاحب‌ملک', phone),
      deposit.el, rent.el, start.el, end.el, length, field('هر ماه چندم کرایه داده می‌شود؟', day),
      field('یادداشت (اختیاری)', note), err,
      zigguratButton('ذخیرهٔ قرارداد', () => {
        const from = start.get(), to = end.get(), monthly = rent.get(), dd = day.value.trim() ? Math.round(C.num(day.value)) : 0;
        if (monthly <= 0) { err.textContent = 'کرایهٔ ماهانه را بنویس.'; return; }
        if (!from || !to) { err.textContent = 'تاریخ شروع و پایان را درست بنویس.'; return; }
        if (to <= from) { err.textContent = 'پایان قرارداد باید بعد از شروعش باشد.'; return; }
        if (to > C.addMonths(from, 60)) { err.textContent = 'مدت قرارداد حداکثر پنج سال باشد.'; return; }
        if (day.value.trim() && (dd < 1 || dd > 31)) { err.textContent = 'روز پرداخت بین ۱ تا ۳۱ باشد.'; return; }
        const next = { id: lease?.id || C.uid(), title: title.value.trim() || place, scope: scope === 'home' ? 'home' : undefined, landlord: landlord.value.trim(), phone: phone.value.trim(),
          deposit: deposit.get(), rent: monthly, start: from, end: to, day: dd || undefined, note: note.value.trim(), photos: lease?.photos || [] };
        if (lease) {
          const yms = new Set(C.leaseMonths(next, S, today()).map(m => m.ym));
          const outside = S.tx.filter(t => t.lease === lease.id && !yms.has(t.leaseYm));
          if (outside.length) { err.textContent = C.toFa(outside.length) + ' پرداخت ثبت‌شده بیرون از این تاریخ‌ها می‌افتد. اول آن پرداخت‌ها را حذف کن.'; return; }
        }
        const leases = lease ? S.leases.map(item => item === lease ? next : item) : [...S.leases, next];
        if (!saveZiggurat({ leases })) return;
        leasePick[scope] = next.id; close(); render(); toast(renewFrom ? 'قرارداد تمدید شد' : 'قرارداد ذخیره شد');
      }, 'btn'),
      lease ? h('div', null, h('div', { style: 'height:8px' }), zigguratButton('حذف قرارداد', () => {
        if (S.tx.some(t => t.lease === lease.id)) { err.textContent = 'این قرارداد پرداخت ثبت‌شده دارد؛ اول پرداخت‌هایش را حذف کن.'; return; }
        if (!confirm('این قرارداد و عکس‌هایش حذف شود؟')) return;
        if (saveZiggurat({ leases: S.leases.filter(item => item !== lease) })) { leasePick[scope] = ''; close(); render(); toast('قرارداد حذف شد'); }
      }, 'btn sec sm negc')) : '');
  });
}

function zigguratLeasePhotos(lease) {
  const picker = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
  const status = h('div', { class: 'sm mut', role: 'status' });
  const setPhotos = photos => {
    const current = leaseById(lease.id); if (!current) return false;
    return saveZiggurat({ leases: S.leases.map(item => item === current ? { ...current, photos } : item) });
  };
  const add = h('button', { type: 'button', class: 'lease-thumb lease-add', onclick: () => picker.click() }, '+', h('span', null, 'عکس'));
  picker.addEventListener('change', async () => {
    const files = [...picker.files]; picker.value = '';
    if (!files.length) return;
    add.disabled = true; status.textContent = 'در حال ذخیرهٔ ' + C.toFa(files.length) + ' عکس…';
    const ids = [];
    for (const file of files) { try { ids.push(await storePhoto(file, 2200)); } catch (e) { /* عکس خراب */ } }
    add.disabled = false;
    const current = leaseById(lease.id);
    if (!ids.length || !current) { status.textContent = 'عکس ذخیره نشد. یک عکس JPG یا PNG امتحان کن.'; return; }
    if (setPhotos([...(current.photos || []), ...ids])) { render(); toast(C.toFa(ids.length) + ' عکس قرارداد اضافه شد'); }
  });
  const photos = lease.photos || [];
  return h('div', { class: 'field' }, h('label', null, 'عکس‌های قرارداد' + (photos.length ? ' (' + C.toFa(photos.length) + ')' : '')),
    h('div', { class: 'lease-photos' }, photos.map((id, i) => {
      const label = 'قرارداد · صفحهٔ ' + C.toFa(i + 1);
      return photoThumb(id, label, () => showPhoto(id, label, () => {
        const current = leaseById(lease.id);
        if (!current || !setPhotos((current.photos || []).filter(x => x !== id))) return false;
        render(); toast('عکس حذف شد'); return true;
      }));
    }), add), picker, status);
}

const rentStates = { paid: ['ok', 'پرداخت شد'], late: ['bad', 'دیرکرد'], part: ['warn', 'ناقص'], open: ['', 'مانده'] };
function zigguratRentMonth(leaseId, ym) {
  const lease = leaseById(leaseId); if (!lease) return;
  const month = C.leaseMonths(lease, S, today()).find(m => m.ym === ym); if (!month) return;
  sheet(leaseName(lease) + ' · ' + C.ymLabel(ym), (b, close) => {
    const reopen = () => zigguratRentMonth(leaseId, ym);
    const [cls, label] = rentStates[month.status];
    b.append(h('div', { class: 'card' },
      zigguratLine('سررسید', C.fmtDateLong(month.due) + ' (' + C.relDays(month.days) + ')'),
      zigguratLine('کرایهٔ این ماه', zigguratMoney(lease.rent)),
      zigguratLine('پرداخت شده', zigguratMoney(month.paid)),
      month.credit ? zigguratLine('از اضافه‌پرداخت ماه‌های دیگر', zigguratMoney(month.credit)) : '',
      zigguratLine('مانده', zigguratMoney(month.left)),
      h('div', { style: 'margin-top:6px' }, h('span', { class: 'pill ' + cls }, label))));
    if (month.payments.length) b.append(h('h2', null, 'پرداخت‌ها'), h('div', { class: 'card list project-list' }, month.payments.map(t =>
      h('button', { type: 'button', class: 'it', onclick: () => { close(); txSheet(t, reopen); } },
        h('span', { class: 'm' }, h('b', null, C.fmtDate(t.date) + ' · ' + accName(t.acc)),
          h('span', { class: 'sm mut' }, t.receipt ? '📎 رسید دارد · برای دیدن یا تعویض بزن' : 'بدون رسید · برای افزودن عکس بزن')),
        num(t.amount)))));
    if (month.left <= 0) return;
    const amount = moneyField(month.paid ? 'مبلغ باقی‌مانده' : 'مبلغ کرایه', month.left);
    const home = C.leaseScope(lease) === 'home', accKey = home ? 'homeRent' : 'zigguratRent';
    const account = accSelectWithWarn(defAcc(accKey, home ? defAcc('exp', 'a_cash') : defAcc('zigguratExpense', 'a_cash')), month.left);
    const date = dateField('تاریخ پرداخت');
    const receipt = pendingPhoto('عکس رسید یا فیش واریز');
    const note = textIn('مثلاً کارت به کارت، شمارهٔ پیگیری');
    const err = errBox();
    b.append(h('h2', null, month.paid ? 'پرداخت بقیهٔ کرایه' : 'ثبت پرداخت'), amount.el, field('از کدام حساب؟', account.sel, account.w), date.el, receipt.el,
      field('یادداشت (اختیاری)', note), err,
      zigguratButton('ثبت پرداخت کرایه', () => {
        const value = amount.get(), paidOn = date.get();
        if (receipt.busy()) { err.textContent = 'صبر کن تا عکس ذخیره شود.'; return; }
        if (value <= 0 || C.moneyRound(value - month.left) > 0) { err.textContent = 'مبلغ باید بیشتر از صفر و حداکثر ' + zigguratMoney(month.left) + ' باشد.'; return; }
        if (!paidOn) { err.textContent = 'تاریخ پرداخت درست نیست.'; return; }
        const next = { id: C.uid(), t: 'expense', scope: home ? 'home' : zigguratScope, cat: (home ? 'کرایه خانه · ' : 'کرایهٔ ') + C.ymLabel(ym), amount: value, date: paidOn,
          acc: account.sel.value, note: note.value.trim(), lease: lease.id, leaseYm: ym };
        if (receipt.get()) next.receipt = receipt.get();
        const settings = { ...S.settings, lastAcc: { ...S.settings.lastAcc, [accKey]: account.sel.value } };
        if (!saveZiggurat({ tx: [...S.tx, next], settings })) return;
        close(); render(); toast('کرایهٔ ' + C.ymLabel(ym) + ' ثبت شد');
      }, 'btn'));
  });
}

function zigguratRent(scope = zigguratScope) {
  const el = h('div');
  const add = zigguratButton('+ قرارداد کرایه', () => zigguratLeaseForm(null, null, scope), 'btn');
  const mine = S.leases.filter(l => C.leaseScope(l) === scope);
  if (!mine.length) {
    el.append(h('div', { class: 'empty' }, 'قرارداد کرایهٔ ' + (scope === 'home' ? 'خانه' : 'مغازه') + ' را ثبت کن تا ماه‌به‌ماه کرایه، رسید هر ماه و عکس قرارداد یک‌جا باشد و قبل از هر سررسید و پایان قرارداد یادآوری شود.'), add);
    return el;
  }
  const t = today();
  const picked = leaseById(leasePick[scope]);
  const lease = picked && C.leaseScope(picked) === scope ? picked : C.currentLease(S, t, scope);
  const sum = C.leaseSummary(lease, S, t);
  const state = !sum.started ? ['', 'شروع نشده'] : sum.ended ? ['', 'تمام شده'] : sum.daysLeft <= 30 ? ['warn', C.toFa(sum.daysLeft) + ' روز مانده'] : ['ok', 'فعال'];
  const tel = lease.phone ? h('a', { href: 'tel:' + C.normDigits(lease.phone).replace(/[^\d+]/g, ''), class: 'num' }, lease.phone) : '';
  el.append(h('div', { class: 'card' },
    h('div', { class: 'lease-head' }, h('b', null, leaseName(lease)), h('span', { class: 'pill ' + state[0] }, state[1])),
    lease.landlord || tel ? zigguratLine('صاحب‌ملک', h('span', null, lease.landlord || '', lease.landlord && tel ? ' · ' : '', tel)) : '',
    lease.deposit ? zigguratLine('رهن', zigguratMoney(lease.deposit)) : '',
    zigguratLine('کرایهٔ ماهانه', zigguratMoney(lease.rent)),
    zigguratLine('مدت قرارداد', C.fmtDate(lease.start) + ' تا ' + C.fmtDate(lease.end)),
    zigguratLine('روز پرداخت', 'هر ماه روز ' + C.toFa(C.leaseDay(lease))),
    lease.note ? h('div', { class: 'ntext sm', style: 'margin:6px 0' }, lease.note) : '',
    zigguratLeasePhotos(lease),
    h('div', { class: 'btns' }, zigguratButton('ویرایش قرارداد', () => zigguratLeaseForm(lease)),
      zigguratButton('تمدید قرارداد', () => zigguratLeaseForm(null, lease)))));
  const pct = sum.total ? Math.min(100, Math.round(sum.paid / sum.total * 100)) : 0;
  el.append(h('h2', null, 'کل قرارداد: ' + C.fmtDate(lease.start) + ' تا ' + C.fmtDate(lease.end)), h('div', { class: 'card' },
    zigguratLine('ماه‌های پرداخت‌شده', C.toFa(sum.paidCount) + ' از ' + C.toFa(sum.months.length)),
    zigguratLine('جمع کرایهٔ کل قرارداد', zigguratMoney(sum.total)),
    zigguratLine('پرداخت شده', zigguratMoney(sum.paid)),
    zigguratLine('مانده تا پایان قرارداد', zigguratMoney(sum.left)),
    h('div', { class: 'lease-bar', role: 'img', 'aria-label': C.toFa(pct) + ' درصد پرداخت شده' }, h('span', { style: 'width:' + pct + '%' })),
    sum.lateCount ? h('div', { class: 'sm negc', style: 'margin-top:6px' }, C.toFa(sum.lateCount) + ' ماه دیرکرد دارد.') : ''));
  el.append(h('div', { class: 'card list project-list' }, sum.months.map(m => {
    const [cls, label] = m.status === 'open' && m.days <= 7 ? ['warn', C.relDays(m.days)] : rentStates[m.status];
    const hasReceipt = m.payments.some(p => p.receipt);
    return h('button', { type: 'button', class: 'it', onclick: () => zigguratRentMonth(lease.id, m.ym) },
      h('span', { class: 'cnum' }, C.toFa(m.i + 1)),
      h('span', { class: 'm' }, h('b', null, C.ymLabel(m.ym)), h('span', { class: 'sm mut' }, 'سررسید ' + C.fmtDate(m.due) + (hasReceipt ? ' · 📎 رسید' : ''))),
      h('span', { class: 'sm' }, num(m.status === 'paid' ? m.paid + m.credit : m.left), h('span', { class: 'pill ' + cls + ' ziggurat-state' }, label)));
  })));
  const others = mine.filter(l => l !== lease).sort((a, b) => b.start.localeCompare(a.start));
  el.append(h('div', { class: 'ziggurat-actions' }, add));
  if (others.length) el.append(h('h2', null, 'قراردادهای دیگر'), h('div', { class: 'card list project-list' }, others.map(l =>
    h('button', { type: 'button', class: 'it', onclick: () => { leasePick[scope] = l.id; render(); window.scrollTo(0, 0); } },
      h('span', { class: 'm' }, h('b', null, leaseName(l)), h('span', { class: 'sm mut' }, C.fmtDate(l.start) + ' تا ' + C.fmtDate(l.end))),
      num(l.rent)))));
  return el;
}

function renderZiggurat() {
  const main = h('div');
  const tabs = seg([['expense', 'هزینه'], ['purchase', 'خرید'], ['rent', 'کرایه']], zigguratTab, value => { zigguratTab = value; render(); });
  const back = zigguratButton('› بازگشت به صفحهٔ اصلی', () => { tab = 'home'; window.scrollTo(0, 0); render(); });
  main.append(back, topBar('زیگورات', 'مغازه'), tabs.el);
  if (zigguratTab === 'expense') {
    const expenses = S.tx.filter(t => t.scope === zigguratScope && t.t === 'expense').sort(zigguratNewest);
    main.append(h('div', { class: 'ziggurat-actions' }, zigguratButton('+ هزینهٔ جدید', zigguratExpenseForm, 'btn')),
      expenses.length ? h('div', { class: 'card list project-list' }, expenses.map(t =>
        h('button', { type: 'button', class: 'it', onclick: () => txSheet(t) },
          h('span', { class: 'm' }, h('b', null, t.cat), h('span', { class: 'sm mut' }, accName(t.acc) + ' · ' + C.fmtDate(t.date))), num(t.amount)))) :
        h('div', { class: 'empty' }, 'هزینه‌ای ثبت نشده.'));
  } else if (zigguratTab === 'rent') {
    main.append(h('div', { style: 'height:12px' }), zigguratRent());
  } else {
    main.append(h('div', { class: 'btns ziggurat-actions' },
      zigguratButton('+ خرید جدید', () => zigguratPurchaseForm(), 'btn'),
      zigguratButton('طرف حساب‌ها', zigguratSuppliers, 'btn sec')),
      zigguratPurchaseList(C.zigguratPurchases(S).values()));
  }
  return main;
}
