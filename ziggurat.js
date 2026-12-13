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
    const err = errBox();
    b.append(field('عنوان هزینه', title), amount.el, field('از کدام حساب؟', account), date.el,
      field('یادداشت (اختیاری)', note), projectField(project), err,
      zigguratButton('ثبت هزینه', () => {
        const cat = title.value.trim(), value = amount.get(), paidOn = date.get();
        if (!cat || value <= 0 || !paidOn) { err.textContent = 'عنوان، مبلغ و تاریخ هزینه را کامل کن.'; return; }
        const next = { id: C.uid(), t: 'expense', scope: zigguratScope, cat, amount: value, date: paidOn,
          acc: account.value, note: note.value.trim(), project: project?.value || undefined };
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

function renderZiggurat() {
  const main = h('div');
  const tabs = seg([['expense', 'هزینه'], ['purchase', 'خرید']], zigguratTab, value => { zigguratTab = value; render(); });
  const back = zigguratButton('› بازگشت به خانه', () => { tab = 'home'; window.scrollTo(0, 0); render(); });
  main.append(back, topBar('زیگورات', 'مغازه'), tabs.el);
  if (zigguratTab === 'expense') {
    const expenses = S.tx.filter(t => t.scope === zigguratScope && t.t === 'expense').sort(zigguratNewest);
    main.append(h('div', { class: 'ziggurat-actions' }, zigguratButton('+ هزینهٔ جدید', zigguratExpenseForm, 'btn')),
      expenses.length ? h('div', { class: 'card list project-list' }, expenses.map(t =>
        h('button', { type: 'button', class: 'it', onclick: () => txSheet(t) },
          h('span', { class: 'm' }, h('b', null, t.cat), h('span', { class: 'sm mut' }, accName(t.acc) + ' · ' + C.fmtDate(t.date))), num(t.amount)))) :
        h('div', { class: 'empty' }, 'هزینه‌ای ثبت نشده.'));
  } else {
    main.append(h('div', { class: 'btns ziggurat-actions' },
      zigguratButton('+ خرید جدید', () => zigguratPurchaseForm(), 'btn'),
      zigguratButton('طرف حساب‌ها', zigguratSuppliers, 'btn sec')),
      zigguratPurchaseList(C.zigguratPurchases(S).values()));
  }
  return main;
}
