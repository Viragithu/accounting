'use strict';

/* ---------- بخش خانه: خرج‌های خانه، قبض‌ها و کرایهٔ خانه ----------
   خرج خانه همان expense است با scope: 'home' (خرج‌های قدیمی بدون scope هم مال خانه‌اند).
   کرایهٔ خانه همان قرارداد کرایهٔ زیگورات است با scope: 'home'. */
let homeTab = 'expense', homeYm = '';

function homeExpenses() {
  const t = today();
  if (!homeYm) homeYm = C.ym(t);
  const month = C.homeMonth(S, homeYm);
  const el = h('div');
  el.append(h('div', { class: 'ziggurat-actions' }, zigguratButton('+ خرج جدید', () => expenseSheet('home'), 'btn')),
    h('div', { class: 'mn' },
      h('button', { type: 'button', 'aria-label': 'ماه بعد', onclick: () => { homeYm = C.ymShift(homeYm, 1); render(); } }, '›'),
      h('b', null, C.ymLabel(homeYm)),
      h('button', { type: 'button', 'aria-label': 'ماه قبل', onclick: () => { homeYm = C.ymShift(homeYm, -1); render(); } }, '‹')));
  const cats = Object.entries(month.cats).sort((a, b) => b[1] - a[1]);
  el.append(h('div', { class: 'card' },
    h('div', { class: 'kv' }, h('span', null, 'خرج خانه در این ماه'), h('b', null, num(month.total))),
    cats.length ? h('div', { class: 'home-cats' }, cats.map(([name, value]) => {
      const pct = month.total ? Math.round(value / month.total * 100) : 0;
      return h('div', { class: 'home-cat' },
        h('div', { class: 'kv' }, h('span', null, name), h('b', null, num(value), h('small', { class: 'mut' }, ' ' + C.toFa(pct) + '٪'))),
        h('div', { class: 'lease-bar', 'aria-hidden': 'true' }, h('span', { style: 'width:' + pct + '%' })));
    })) : ''));
  el.append(month.rows.length ? h('div', { class: 'card list project-list' }, month.rows.map(t =>
    h('button', { type: 'button', class: 'it', onclick: () => txSheet(t) },
      h('span', { class: 'm' }, h('b', null, t.cat), h('span', { class: 'sm mut' }, [accName(t.acc), C.fmtDate(t.date), t.note, t.receipt ? '📎' : ''].filter(Boolean).join(' · '))),
      num(t.amount)))) :
    h('div', { class: 'empty' }, 'در ' + C.ymLabel(homeYm) + ' خرجی برای خانه ثبت نشده.'));
  return el;
}

const homeBillStates = { paid: ['ok', 'پرداخت شد'], skipped: ['', 'رد شد'] };
function homeBills() {
  const t = today(), ym = C.ym(t);
  const el = h('div');
  el.append(h('div', { class: 'ziggurat-actions' }, zigguratButton('+ قبض یا هزینهٔ ثابت', () => billForm(), 'btn')));
  const bills = S.bills.filter(b => b.active !== false);
  if (!bills.length) {
    el.append(h('div', { class: 'empty' }, 'قبض‌ها و هزینه‌های ثابت هر ماه (برق، گاز، آب، اینترنت، شارژ) را اینجا اضافه کن تا هر ماه سر موعد یادآوری شوند.'));
    return el;
  }
  el.append(h('h2', null, 'قبض‌های ' + C.ymLabel(ym)), h('div', { class: 'card list project-list' }, bills.map(bill => {
    const item = S.billItems.find(i => i.bill === bill.id && i.ym === ym);
    const amount = item?.amount != null ? item.amount : bill.amount || 0;
    let cls = '', label = 'روز ' + C.toFa(bill.day);
    if (item && homeBillStates[item.status]) [cls, label] = homeBillStates[item.status];
    else if (item) {
      const days = C.diffDays(t, item.due);
      [cls, label] = days < 0 ? ['bad', C.relDays(days)] : days <= 7 ? ['warn', C.relDays(days)] : ['', C.relDays(days)];
    }
    const open = () => {
      if (item?.status === 'pending') payObl({ kind: 'bill', id: item.id, title: bill.name, amount, due: item.due, known: item.amount != null || !!bill.amount, ref: item });
      else billForm(bill);
    };
    return h('button', { type: 'button', class: 'it', onclick: open },
      h('span', { class: 'm' }, h('b', null, bill.name), h('span', { class: 'sm mut' }, 'هر ماه روز ' + C.toFa(bill.day))),
      h('span', { class: 'sm' }, amount ? num(amount) : h('span', { class: 'mut' }, 'مبلغ نامشخص'), h('span', { class: 'pill ' + cls + ' ziggurat-state' }, label)));
  })), h('div', { class: 'sm mut', style: 'margin-top:8px' }, 'روی قبض این ماه بزن تا پرداختش را ثبت کنی؛ قبض پرداخت‌شده را بزنی ویرایش می‌شود.'));
  return el;
}

function renderManzel() {
  const main = h('div');
  const tabs = seg([['expense', 'هزینه'], ['bills', 'قبض‌ها'], ['rent', 'کرایه خانه']], homeTab, value => { homeTab = value; render(); });
  const back = zigguratButton('› بازگشت به صفحهٔ اصلی', () => { tab = 'home'; window.scrollTo(0, 0); render(); });
  main.append(back, topBar('خانه', 'خرج‌ها، قبض‌ها و کرایه'), tabs.el);
  if (homeTab === 'rent') main.append(h('div', { style: 'height:12px' }), zigguratRent('home'));
  else if (homeTab === 'bills') main.append(homeBills());
  else main.append(homeExpenses());
  return main;
}
