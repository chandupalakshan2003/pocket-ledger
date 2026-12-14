/* Page renderers. Every function returns an HTML string; behaviour lives in forms.js / app.js via data-act hooks. */
import * as K from './core.js';
import { S, fmt, fmtS, num, r2, esc, sum } from './core.js';
import { ui, fx, ic } from './ui.js';
import * as Ch from './charts.js';
import { meta, hasLock, lockType, THEMES } from './store.js';

const { D, dl, dayHead, shortDate, day0, dayDiff, ymd, fromYmd, per, perO, perLabel, perName, inO, totO, bal, bank, cash, ck, catMeta, tc, left, paid, validDay } = K;

/* ---------- small pieces ---------- */
const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
export const avatar = (cls = '') => K.okPic(S.pic) ? '<span class="av pic ' + cls + '" data-pic="' + S.pic + '"></span>' : '<span class="av ' + cls + '">' + (S.name.trim() ? esc(S.name.trim().charAt(0).toUpperCase()) : ic('user')) + '</span>';
const bubble = (name, type) => { const m = catMeta(name, type); return '<span class="ib" data-bg="' + m.color + '">' + ic(m.icon) + '</span>'; };
const plain = (icon, cls = '') => '<span class="ib ' + cls + '">' + ic(icon) + '</span>';
const bar = (p, cls = '') => '<div class="bar ' + cls + '"><i data-w="' + Math.min(100, Math.max(0, Math.round(p * 100))) + '"></i></div>';
const empty = (icon, title, text, cta = '') => '<div class="empty">' + plain(icon, 'lg') + '<b>' + esc(title) + '</b><p>' + esc(text) + '</p>' + cta + '</div>';
const headMain = (t, right = '') => '<header class="pghead"><h1>' + esc(t) + '</h1><div class="hr">' + right + '</div></header>';
const headSub = (t, right = '') => '<header class="pghead sub"><button class="ibtn" data-act="back" aria-label="Back">' + ic('left') + '</button><h1>' + esc(t) + '</h1><div class="hr">' + right + '</div></header>';
const iconBtn = (act, icon, label, a = '', on = false) => '<button class="ibtn' + (on ? ' on' : '') + '" data-act="' + act + '"' + (a !== '' ? ' data-a="' + esc(a) + '"' : '') + ' aria-label="' + esc(label) + '"' + (on ? ' aria-pressed="true"' : '') + '>' + ic(icon) + '</button>';
const sectionTitle = (t, link = '') => '<div class="sec"><h2>' + esc(t) + '</h2>' + link + '</div>';
const seeAll = (act, a, label = 'See all') => '<button class="link" data-act="' + act + '"' + (a ? ' data-a="' + a + '"' : '') + '>' + esc(label) + '</button>';
const when = d => { const n = dayDiff(d, Date.now()); return n < 0 ? 'Overdue by ' + -n + (n === -1 ? ' day' : ' days') : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 7 ? new Date(d).toLocaleDateString('en', { weekday: 'long' }) : shortDate(d); };
const niceCeil = x => { const s = x < 1000 ? 100 : x < 10000 ? 500 : x < 100000 ? 1000 : 5000; return Math.ceil(x / s) * s; };
const hero = n => {
  if (K.isMasked()) return '<small>' + esc(S.cur) + '</small><b>••••••</b>';
  const v = r2(n), a = Math.abs(v), i = Math.floor(a), f = Math.round((a - i) * 100);
  return '<small>' + (v < 0 ? '−' : '') + esc(S.cur) + '</small><b>' + i.toLocaleString('en') + '</b>' + (f ? '<small>.' + String(f).padStart(2, '0') + '</small>' : '');
};

/* ---------- transactions ---------- */
export const txTitle = t => t.note || (t.type === 'xf' ? 'Transfer' : t.type === 'adj' ? 'Balance adjustment' : ck(t));
const txIcon = t => t.type === 'xf' ? plain('swap', 'xf') : t.type === 'adj' ? plain('scale', 'adj') : bubble(ck(t), t.type);
export const accTag = t => S.split && t.acc && t.type !== 'xf' ? (t.acc === 'b' ? 'Bank' : 'Cash') : '';
const txSub = t => t.type === 'xf' ? (t.to === 'b' ? 'Cash to bank' : 'Bank to cash') : [t.note ? ck(t) : (t.type === 'adj' ? 'Adjustment' : ''), accTag(t), t.rec ? 'Repeats' : '', t.receipt ? 'Receipt' : ''].filter(Boolean).join(' · ') || (t.type === 'in' ? 'Income' : '');
export const txRow = (t, withDate = false) => '<button class="row" data-act="txOpen" data-a="' + t.id + '">' + txIcon(t) + '<span class="rt"><b>' + esc(txTitle(t)) + '</b><small>' + esc((withDate ? dl(t.d) + ' · ' : '') + txSub(t)) + '</small></span><em class="amt ' + tc(t) + (t.type === 'xf' ? ' xf' : '') + '">' + (t.type === 'xf' ? fmt(t.amt) : fmtS(K.txv(t))) + '</em></button>';
const groupByDay = list => { const m = new Map(); list.forEach(t => { const k = day0(t.d); if (!m.has(k)) m.set(k, []); m.get(k).push(t); }); return [...m.keys()].sort((a, b) => b - a).map(k => [k, m.get(k)]); };

/* ---------- agenda: bills, debts and reminders coming up ---------- */
export function agenda(days) {
  const now = Date.now(), end = day0(now) + (days + 1) * D - 1, items = [];
  K.scheduled(end).forEach(x => items.push({ d: x.d, icon: bubble(x.cat, x.type === 'in' ? 'in' : 'out'), title: x.note || x.cat, amt: (x.type === 'in' ? 1 : -1) * x.amt, act: 'bills', tag: 'Bill' }));
  S.debts.filter(x => left(x) > 0 && validDay(x.due)).forEach(x => { const d = fromYmd(x.due); if (d <= end) items.push({ d, icon: plain('users'), title: (x.dir === 'lent' ? x.who + ' owes you' : 'You owe ' + x.who), amt: (x.dir === 'lent' ? 1 : -1) * left(x), act: 'people', tag: 'Debt' }); });
  S.notes.filter(n => !n.done && n.due && n.due <= end).forEach(n => items.push({ d: n.due, icon: plain('bell'), title: n.t, act: 'notes', tag: 'Reminder' }));
  return items.sort((a, b) => a.d - b.d);
}
const agendaRow = x => '<button class="row" data-act="subOpen" data-a="' + x.act + '">' + x.icon + '<span class="rt"><b>' + esc(x.title) + '</b><small class="' + (x.d < day0(Date.now()) ? 'late' : '') + '">' + esc(when(x.d)) + ' · ' + x.tag + '</small></span>' + (x.amt != null ? '<em class="amt ' + (x.amt < 0 ? 'out' : 'in') + '">' + fmtS(x.amt) + '</em>' : '') + '</button>';

/* ================= HOME ================= */
export function home() {
  const a = K.allowance(), pd = K.periodDays(0), inc = totO('in', 0), out = totO('out', 0), b = bal();
  const lock = hasLock();
  const ratio = a.perDay > 0 ? a.spentToday / a.perDay : (a.spentToday > 0 ? 1 : 0);
  const leftTxt = a.pool <= 0 ? 'Nothing to spare' : a.left >= 0 ? fmt(a.left) : fmt(-a.left) + ' over';
  const cap = a.pool <= 0 ? 'After ' + fmt(a.pending) + ' of bills due this month, your balance is ' + fmt(a.pool) + '.'
    : fmt(a.perDay) + ' a day for ' + a.daysLeft + (a.daysLeft === 1 ? ' day' : ' days') + (a.pending > 0 ? ', after setting aside ' + fmt(a.pending) + ' for bills' : '') + '.';
  const ag = agenda(7), bud = S.budgets.map(x => ({ x, ...K.budgetStatus(x) })).sort((p, q) => q.ratio - p.ratio).slice(0, 3), recent = [...inO(0)].sort((p, q) => q.d - p.d).slice(0, 5);
  const fresh = !S.tx.length && !S.debts.length;
  return '<header class="pghead home"><button class="who" data-act="settingsOpen" aria-label="Open settings">' + avatar() + '<span><small>' + greet() + '</small><b>' + (S.name ? esc(S.name) : 'Welcome') + '</b></span></button><div class="hr">' +
      iconBtn('hideToggle', K.isMasked() ? 'eyeoff' : 'eye', K.isMasked() ? 'Show amounts' : 'Hide amounts') + (lock ? iconBtn('lockNow', 'lock', 'Lock the app now') : '') + '</div></header>' +
    '<section class="hero"><div class="art">' + Ch.waves() + Ch.rosette() + '</div><div class="hero-in"><div class="hero-top"><span>Available balance</span><span class="chip">' + esc(perLabel(0)) + '</span></div>' +
      '<div class="hero-amt" aria-label="Available balance">' + hero(b) + '</div>' +
      (S.split ? '<div class="hero-acc"><span>' + ic('bank') + 'Bank <b>' + fmt(r2(bank())) + '</b></span><span>' + ic('cash') + 'Cash <b>' + fmt(r2(cash())) + '</b></span></div>' : '') +
      '<div class="hero-foot"><div><span>Income</span><b>' + fmt(inc) + '</b></div><div><span>Spent</span><b>' + fmt(out) + '</b></div><div><span>' + (inc - out >= 0 ? 'Saved' : 'Overspent') + '</span><b>' + fmt(Math.abs(inc - out)) + '</b></div></div></div></section>' +
    '<section class="card today"><div class="today-top"><div class="rw' + (ratio > 1 || a.pool <= 0 ? ' over' : '') + '">' + Ch.ring(ratio, 72, 8) + '<span>' + ic(ratio > 1 || a.pool <= 0 ? 'warn' : 'wallet') + '</span></div><div class="tt"><span class="lbl">Left to spend today</span><b class="big' + (a.left < 0 || a.pool <= 0 ? ' neg' : '') + '">' + leftTxt + '</b><small>' + esc(cap) + '</small></div></div>' +
      Ch.strip(pd) + '<p class="cap" id="stripCap">Each bar is a day. The dashed line is the daily amount that spends this month\'s funds exactly.</p></section>' +
    (fresh ? '<section class="card welcome"><b>Start your ledger</b><p>Add what you spend or earn. It takes a few taps, and everything stays on this phone.</p><div class="row2"><button class="btn primary" data-act="addEntry" data-a="out">Add an expense</button><button class="btn" data-act="addEntry" data-a="in">Add income</button></div></section>' : '') +
    (ag.length ? sectionTitle('Coming up', seeAll('go', 'plan')) + '<div class="list">' + ag.slice(0, 4).map(agendaRow).join('') + '</div>' : '') +
    (bud.length ? sectionTitle('Budgets', seeAll('subOpen', 'budgets')) + '<div class="card flush">' + bud.map(budgetRow).join('') + '</div>' : '') +
    (recent.length ? sectionTitle('Latest', seeAll('go', 'activity')) + '<div class="list">' + recent.map(t => txRow(t, true)).join('') + '</div>' : '');
}
const budgetRow = ({ x, spent, ratio, remaining }) => '<button class="brow" data-act="budgetEdit" data-a="' + S.budgets.indexOf(x) + '">' + bubble(x.category, 'out') + '<span class="rt"><b>' + esc(x.category) + '</b><small>' + fmt(spent) + ' of ' + fmt(x.limit) + '</small>' + bar(ratio, ratio >= 1 ? 'bad' : ratio >= .8 ? 'warn' : '') + '</span><em class="st ' + (ratio >= 1 ? 'out' : ratio >= .8 ? 'warn' : 'in') + '">' + (remaining < 0 ? fmt(-remaining) + ' over' : fmt(remaining) + ' left') + '</em></button>';

/* ================= ACTIVITY ================= */
export function oldestPeriod() {
  let old = Date.now(); S.tx.forEach(t => { if (t.d < old) old = t.d; }); Object.keys(S.hist).forEach(k => { if (+k < old) old = +k; });
  let o = 0; while (perO(o)[0] > old && o < 240) o++; return o;
}
export function filtered() {
  const A = ui.act, q = A.q.trim().toLowerCase();
  const base = A.all ? S.tx : inO(A.o);
  return base.filter(t => (!A.type || (A.type === 'xf' ? t.type === 'xf' : t.type === A.type)) && (!A.cat || ck(t) === A.cat) && (!q || (t.note || '').toLowerCase().includes(q) || ck(t).toLowerCase().includes(q) || String(t.amt).includes(q))).sort((a, b) => b.d - a.d);
}
export function activity() {
  const A = ui.act, list = filtered(), maxO = oldestPeriod();
  const i = sum(list.filter(t => t.type === 'in'), t => t.amt), o = sum(list.filter(t => t.type === 'out'), t => t.amt);
  const act = A.find || A.q || A.type || A.cat;
  const cats = [...new Set([...K.catList('out'), ...K.catList('in'), ...S.tx.map(ck)])].sort();
  const types = [['', 'All'], ['out', 'Spent'], ['in', 'Income']].concat(S.split ? [['xf', 'Transfers']] : []);
  const histo = !A.all && A.o > 0 && !inO(A.o).length ? S.hist[perO(A.o)[0]] : null;
  return headMain('Activity', iconBtn('actFind', 'search', 'Search and filter', '', !!act) + iconBtn('addEntry', 'add', 'Add entry', 'out')) +
    (A.find || A.q || A.type || A.cat || A.all ? '<div class="finder"><label class="search">' + ic('search') + '<input id="actQ" type="search" placeholder="Search notes, categories, amounts" value="' + esc(A.q) + '" maxlength="40" autocomplete="off"></label>' +
      '<div class="seg small" role="group" aria-label="Type">' + types.map(([v, l]) => '<button class="' + (A.type === v ? 'on' : '') + '" data-act="actType" data-a="' + v + '">' + l + '</button>').join('') + '</div>' +
      '<div class="row2"><select id="actCat" aria-label="Category"><option value="">All categories</option>' + cats.map(c => '<option' + (A.cat === c ? ' selected' : '') + ' value="' + esc(c) + '">' + esc(c) + '</option>').join('') + '</select>' +
      '<button class="chipbtn' + (A.all ? ' on' : '') + '" data-act="actAll" aria-pressed="' + !!A.all + '">All time</button><button class="link" data-act="actClear">Clear</button></div></div>' : '') +
    (A.all ? '<div class="stepper"><span><b>All time</b><small>' + list.length + (list.length === 1 ? ' entry' : ' entries') + '</small></span></div>' :
      '<div class="stepper"><button class="ibtn" data-act="actPrev" aria-label="Earlier month"' + (A.o >= maxO ? ' disabled' : '') + '>' + ic('left') + '</button><span><b>' + esc(perName(A.o)) + '</b><small>' + esc(perLabel(A.o)) + '</small></span><button class="ibtn" data-act="actNext" aria-label="Later month"' + (A.o <= 0 ? ' disabled' : '') + '>' + ic('right') + '</button></div>') +
    '<div class="trio"><div><span>Income</span><b class="in">' + fmt(i) + '</b></div><div><span>Spent</span><b class="out">' + fmt(o) + '</b></div><div><span>Net</span><b>' + fmtS(i - o) + '</b></div></div>' +
    (list.length ? groupByDay(list).map(([k, l]) => { const so = sum(l.filter(t => t.type === 'out'), t => t.amt), si = sum(l.filter(t => t.type === 'in'), t => t.amt); return '<div class="dayh"><span>' + esc(dayHead(k)) + '</span><small>' + (so ? '−' + fmt(so) : si ? '+' + fmt(si) : '') + '</small></div><div class="list">' + l.map(t => txRow(t)).join('') + '</div>'; }).join('') :
      histo ? '<div class="card"><b>Older month, totals only</b><p class="mut">Detailed entries are kept for 12 months to keep the app fast. Income ' + fmt(histo.i) + ', spent ' + fmt(histo.o) + '.</p></div>' :
      act ? empty('search', 'Nothing matches', 'Try a different word, or clear the filters.', '<button class="btn" data-act="actClear">Clear filters</button>') :
      empty('receipt', 'No entries in this period', A.o === 0 ? 'Add your first expense or income to see it here.' : 'Nothing was recorded in this month.', A.o === 0 ? '<button class="btn primary" data-act="addEntry" data-a="out">Add an entry</button>' : ''));
}

/* ================= INSIGHTS ================= */
const delta = (a, b, goodUp) => { const p = K.pct(a, b); if (p == null) return ''; const up = p > 0; return '<span class="dl ' + (p === 0 ? '' : (up === goodUp ? 'good' : 'bad')) + '">' + (up ? '+' : '') + p + '%</span>'; };
export function insights() {
  const n = ui.ins.n, d = K.insightsData(n), rngs = [[1, '1M'], [3, '3M'], [6, '6M'], [12, '1Y']];
  const head = headMain('Insights', '') + '<div class="seg" role="group" aria-label="Range">' + rngs.map(([v, l]) => '<button class="' + (n === v ? 'on' : '') + '" data-act="insRange" data-a="' + v + '" aria-pressed="' + (n === v) + '">' + l + '</button>').join('') + '</div>';
  if (!d.hasData && !S.tx.length) return head + empty('insights', 'Insights appear as you add entries', 'Spending pace, categories, weekday habits and a forecast, all worked out on this phone.', '<button class="btn primary" data-act="addEntry" data-a="out">Add an expense</button>');
  const hl = K.highlights(d), months = K.monthly(n === 12 ? 12 : 6), nw = K.netWorth();
  let h = head;
  if (hl.length) h += '<section class="card hl">' + hl.map(x => '<p class="' + x.tone + '">' + ic(x.icon) + '<span>' + esc(x.text) + '</span></p>').join('') + '</section>';
  h += '<div class="kpis"><div class="card"><span class="lbl">Spent</span><b class="big out">' + fmt(d.spent) + '</b>' + delta(d.spent, d.pSpent, false) + '<small>' + fmt(d.avg) + ' a day</small></div>' +
    '<div class="card"><span class="lbl">Income</span><b class="big in">' + fmt(d.earned) + '</b>' + delta(d.earned, d.pEarned, true) + '<small>' + (d.rate != null ? Math.round(d.rate * 100) + '% kept' : 'No income yet') + '</small></div></div>';
  if (n === 1) {
    const total = Math.max(1, dayDiff(perO(0)[1], perO(0)[0]) + 1), todayI = Math.min(total - 1, dayDiff(Date.now(), perO(0)[0]));
    const daily = a => { const arr = Array(total).fill(0); a.forEach(t => { if (t.type === 'out') { const i = Math.min(total - 1, Math.max(0, dayDiff(t.d, perO(0)[0]))); arr[i] += t.amt; } }); return arr; };
    const cum = arr => { let c = 0; return arr.map(v => (c += v)); };
    const cu = cum(daily(inO(0))).slice(0, todayI + 1), pv = cum(daily(inO(1))).slice(0, total), funds = Math.max(K.carryO(0), 0) + totO('in', 0);
    h += '<section class="card"><div class="ch"><b>Spending pace</b><small>Cumulative, against last month</small></div>' + Ch.pace({ cur: cu, prev: pv, total, budget: funds, forecast: d.forecast, a: shortDate(perO(0)[0]), b: shortDate(perO(0)[1]) }) +
      '<div class="legend"><span><i class="lgd cu"></i>This month</span><span><i class="lgd pv"></i>Last month</span><span><i class="lgd fc"></i>Forecast</span>' + (funds > 0 ? '<span><i class="lgd bl"></i>Funds</span>' : '') + '</div></section>';
  }
  h += '<section class="card"><div class="ch"><b>Cash flow</b><small id="flowCap">Income and spending by month</small></div>' + Ch.flowBars(months) + '<div class="legend"><span><i class="lgd in"></i>Income</span><span><i class="lgd out"></i>Spent</span></div></section>';
  if (d.cats.length) {
    const rows = d.cats.map(c => ({ ...c, color: catMeta(c.name, 'out').color }));
    h += '<section class="card"><div class="ch"><b>Where it went</b><small>' + (n === 1 ? 'This month' : 'Last ' + n + ' months') + '</small></div><div class="dwrap"><div class="dn">' + Ch.donut(rows, d.spent) + '<div class="dc"><b>' + fmt(d.spent) + '</b><small>spent</small></div></div></div><div class="cats">' +
      rows.map(c => '<button class="crow" data-act="insCat" data-a="' + esc(c.name) + '">' + bubble(c.name, 'out') + '<span class="rt"><b>' + esc(c.name) + '</b><small>' + Math.round(c.share * 100) + '% of spending</small></span><span class="cv"><b>' + fmt(c.v) + '</b>' + (c.p ? delta(c.v, c.p, false) : '<span class="dl">new</span>') + '</span></button>').join('') + '</div></section>';
  }
  if (n === 1) { const pd = K.periodDays(0); h += '<section class="card"><div class="ch"><b>Spending calendar</b><small>Darker days cost more</small></div>' + Ch.heat(pd) + '<p class="cap" id="heatCap">Tap a day to see its total.</p></section>'; }
  else h += '<section class="card"><div class="ch"><b>Balance trend</b><small>Last ' + (n === 3 ? 90 : n === 6 ? 180 : 365) + ' days</small></div>' + Ch.spark(K.balanceSeries(n === 3 ? 90 : n === 6 ? 180 : 365)) + '</section>';
  if (d.cur.some(t => t.type === 'out')) h += '<section class="card"><div class="ch"><b>Weekday habits</b><small>Average spent per day</small></div>' + Ch.weekdayBars(d.weekday) + '</section>';
  if (d.topSpots.length) h += '<section class="card"><div class="ch"><b>Top places</b><small>By total spent</small></div>' + d.topSpots.map(s => '<div class="mini"><span><b>' + esc(s.name) + '</b><small>' + s.n + (s.n === 1 ? ' time' : ' times') + '</small></span><em>' + fmt(s.v) + '</em></div>').join('') + '</section>';
  if (d.biggest.length) h += sectionTitle('Biggest expenses') + '<div class="list">' + d.biggest.map(t => txRow(t, true)).join('') + '</div>';
  h += '<section class="card nw"><div class="ch"><b>Net worth</b><small>Balance plus what people owe you, minus what you owe</small></div><div class="nwv">' + fmt(nw) + '</div><div class="trio flat"><div><span>' + (S.split ? 'Bank + cash' : 'Balance') + '</span><b>' + fmt(bal()) + '</b></div><div><span>Owed to you</span><b class="in">' + fmt(K.owedToMe()) + '</b></div><div><span>You owe</span><b class="out">' + fmt(K.iOwe()) + '</b></div></div></section>';
  return h;
}

/* ================= PLAN ================= */
export const planStats = () => {
  const bs = S.budgets.map(x => K.budgetStatus(x)), gs = K.savingsGoals(), open = S.buys.filter(b => !b.done), due = S.notes.filter(n => !n.done && n.due && n.due <= day0(Date.now()) + D - 1).length;
  const next = K.scheduled(Date.now() + 40 * D)[0];
  return { bs, gs, open, due, next };
};
export function plan() {
  const { bs, gs, open, due, next } = planStats(), over = bs.filter(x => x.ratio >= 1).length;
  const tile = (sub, icon, title, line, badge = '') => '<button class="tile" data-act="subOpen" data-a="' + sub + '">' + plain(icon) + '<b>' + title + '</b><small>' + esc(line) + '</small>' + badge + '</button>';
  const gp = gs.length ? Math.round(sum(gs, g => Math.min(g.saved, g.target)) / sum(gs, g => g.target) * 100) : 0;
  const ag = agenda(30);
  return headMain('Plan') + '<div class="tiles">' +
    tile('budgets', 'target', 'Budgets', S.budgets.length ? S.budgets.length + (S.budgets.length === 1 ? ' limit' : ' limits') + (over ? ', ' + over + ' over' : ', on track') : 'Set monthly limits', over ? '<i class="pip"></i>' : '') +
    tile('bills', 'repeat', 'Bills', S.recurring.length ? (next ? 'Next: ' + (next.note || next.cat) + ', ' + when(next.d) : S.recurring.length + ' repeating') : 'Rent, salary, subscriptions') +
    tile('goals', 'pig', 'Goals', gs.length ? gs.length + (gs.length === 1 ? ' goal' : ' goals') + ', ' + gp + '% saved' : 'Save toward something') +
    tile('people', 'users', 'People', 'Owed ' + fmt(K.owedToMe()) + ', owe ' + fmt(K.iOwe())) +
    tile('wishlist', 'cart', 'Wishlist', open.length ? open.length + (open.length === 1 ? ' item' : ' items') + ', ' + fmt(sum(open, b => b.est)) : 'Things you plan to buy') +
    tile('notes', 'note', 'Notes', S.notes.filter(n => !n.done).length ? S.notes.filter(n => !n.done).length + ' open' + (due ? ', ' + due + ' due' : '') : 'Jot down reminders', due ? '<i class="pip"></i>' : '') + '</div>' +
    sectionTitle('Next 30 days') + (ag.length ? '<div class="list">' + ag.map(agendaRow).join('') + '</div>' : '<p class="mut pad">Bills, due debts and reminders will line up here.</p>');
}
export function budgets() {
  const rows = S.budgets.map(x => ({ x, ...K.budgetStatus(x) })).sort((a, b) => b.ratio - a.ratio);
  const L = sum(S.budgets, b => b.limit), Sp = sum(rows, r => r.spent), cats = K.catList('out').filter(c => !S.budgets.some(b => b.category === c));
  const sug = cats.map(c => ({ c, v: Math.max(K.spendFor(c, 1), K.spendFor(c, 0)) })).filter(s => s.v > 0).sort((a, b) => b.v - a.v).slice(0, 4);
  return headSub('Budgets', iconBtn('budgetNew', 'add', 'Add budget')) + (rows.length ? '<section class="card sumc"><div class="rw' + (Sp > L ? ' over' : '') + '">' + Ch.ring(L ? Sp / L : 0, 72, 8) + '<span>' + ic('target') + '</span></div><div class="tt"><span class="lbl">Used this month</span><b class="big">' + fmt(Sp) + '</b><small>of ' + fmt(L) + ' across ' + rows.length + (rows.length === 1 ? ' budget' : ' budgets') + '</small></div></section><div class="card flush">' + rows.map(budgetRow).join('') + '</div>' :
    empty('target', 'No budgets yet', 'A budget is a monthly limit for one category. You get a nudge when you get close.', '<button class="btn primary" data-act="budgetNew">Set a budget</button>')) +
    (sug.length ? sectionTitle('Suggested from your spending') + '<div class="chips">' + sug.map(s => '<button class="chipbtn" data-act="budgetNew" data-a="' + esc(s.c) + ':' + niceCeil(s.v) + '">' + esc(s.c) + ' ' + K.compact(niceCeil(s.v)) + '</button>').join('') + '</div>' : '');
}
export function bills() {
  const rs = [...S.recurring].sort((a, b) => a.next.localeCompare(b.next)), outM = sum(rs.filter(r => r.type === 'out'), r => r.amt * (r.frequency === 'weekly' ? 52 / 12 : 1)), inM = sum(rs.filter(r => r.type === 'in'), r => r.amt * (r.frequency === 'weekly' ? 52 / 12 : 1));
  return headSub('Bills and repeats', iconBtn('billNew', 'add', 'Add repeating entry')) + (rs.length ? '<div class="trio"><div><span>Out each month</span><b class="out">' + fmt(Math.round(outM)) + '</b></div><div><span>In each month</span><b class="in">' + fmt(Math.round(inM)) + '</b></div><div><span>Repeating</span><b>' + rs.length + '</b></div></div><div class="list">' +
    rs.map(r => '<button class="row" data-act="billOpen" data-a="' + S.recurring.indexOf(r) + '">' + bubble(r.cat, r.type) + '<span class="rt"><b>' + esc(r.note || r.cat) + '</b><small>' + (r.frequency === 'weekly' ? 'Every week' : 'Every month') + ' · Next: ' + esc(when(fromYmd(r.next))) + (r.acc === 'b' && S.split ? ' · Bank' : '') + '</small></span><em class="amt ' + r.type + '">' + fmtS((r.type === 'in' ? 1 : -1) * r.amt) + '</em></button>').join('') + '</div><p class="mut pad">Due entries are added automatically when you open the app. Money for the bills left this month is set aside in “Left to spend today”.</p>' :
    empty('repeat', 'Nothing repeats yet', 'Add rent, a salary or a subscription once. It is recorded for you every time it falls due.', '<button class="btn primary" data-act="billNew">Add a repeating entry</button>'));
}
export function goals() {
  const gs = K.savingsGoals();
  return headSub('Goals', iconBtn('goalNew', 'add', 'Add goal')) + (gs.length ? gs.map((g, i) => { const p = Math.min(1, g.saved / g.target), done = g.saved >= g.target; return '<section class="card goal' + (done ? ' done' : '') + '"><div class="gh"><div class="rw">' + Ch.ring(p, 60, 7) + '<span>' + (done ? ic('check') : '<em>' + Math.round(p * 100) + '</em>') + '</span></div><div class="tt"><b>' + esc(g.name) + '</b><small>' + fmt(g.saved) + ' of ' + fmt(g.target) + '</small><small>' + (done ? 'Goal reached' : fmt(g.target - g.saved) + ' to go') + '</small></div></div><div class="row2"><button class="btn" data-act="goalAdd" data-a="' + i + '">Add savings</button><button class="btn quiet" data-act="goalEdit" data-a="' + i + '">Edit</button></div></section>'; }).join('') :
    empty('pig', 'Save toward something', 'Name a goal, set a target and add to it as you save. Your goals stay private on this phone.', '<button class="btn primary" data-act="goalNew">Create a goal</button>'));
}
export function people() {
  const seg = ui.plan.seg, list = S.debts.filter(x => x.dir === seg), act = list.filter(x => left(x) > 0), done = list.filter(x => left(x) <= 0);
  const card = x => { const r = left(x), p = x.amt ? paid(x) / x.amt : 1, late = r > 0 && validDay(x.due) && x.due < ymd(Date.now()); return '<button class="card person" data-act="personOpen" data-a="' + x.id + '"><span class="av sm">' + esc((x.who || '?').trim().charAt(0).toUpperCase()) + '</span><span class="rt"><b>' + esc(x.who) + '</b><small>' + fmt(paid(x)) + ' of ' + fmt(x.amt) + ' · ' + dl(x.d) + (validDay(x.due) ? ' · ' + (late ? 'overdue' : 'due ' + shortDate(fromYmd(x.due))) : '') + '</small>' + bar(p, late ? 'bad' : '') + '</span><em class="amt ' + (seg === 'lent' ? 'in' : 'out') + '">' + (r ? fmt(r) : 'Settled') + '</em></button>'; };
  return headSub('People', iconBtn('personNew', 'add', 'Add person')) + '<div class="trio two"><div><span>Owed to you</span><b class="in">' + fmt(K.owedToMe()) + '</b></div><div><span>You owe</span><b class="out">' + fmt(K.iOwe()) + '</b></div></div>' +
    '<div class="seg" role="group"><button class="' + (seg === 'lent' ? 'on' : '') + '" data-act="peopleSeg" data-a="lent">I lent</button><button class="' + (seg === 'borrowed' ? 'on' : '') + '" data-act="peopleSeg" data-a="borrowed">I borrowed</button></div>' +
    (act.length ? act.map(card).join('') : list.length ? '' : empty('users', seg === 'lent' ? 'Nobody owes you' : 'You owe nobody', seg === 'lent' ? 'Lend money to a friend and track it here until it comes back.' : 'Borrowed something? Note it here so it is never forgotten.', '<button class="btn primary" data-act="personNew">' + (seg === 'lent' ? 'Record a loan' : 'Record a borrow') + '</button>')) +
    (done.length ? sectionTitle('Settled') + done.map(card).join('') : '');
}
export function wishlist() {
  const open = S.buys.filter(b => !b.done), done = S.buys.filter(b => b.done), pool = Math.max(0, bal() - K.allowance().pending), can = open.filter(b => b.est <= pool);
  const row = b => '<div class="row static">' + plain(b.done ? 'check' : 'cart') + '<button class="rt rtb" data-act="buyOpen" data-a="' + b.id + '"><b>' + esc(b.name) + '</b><small>' + (b.done ? 'Paid ' + fmt(b.cost) : (b.est <= pool ? 'You can afford this now' : 'Estimated ' + fmt(b.est))) + '</small></button>' + (b.done ? '' : '<button class="btn sm" data-act="buyBought" data-a="' + b.id + '">Bought</button>') + '</div>';
  return headSub('Wishlist', iconBtn('buyNew', 'add', 'Add item')) + (open.length ? '<div class="trio two"><div><span>Total wanted</span><b>' + fmt(sum(open, b => b.est)) + '</b></div><div><span>Affordable now</span><b class="in">' + can.length + ' of ' + open.length + '</b></div></div><div class="list">' + open.map(row).join('') + '</div>' :
    empty('cart', 'Your wishlist is clear', 'Add things you plan to buy and see which ones you can afford after your bills.', '<button class="btn primary" data-act="buyNew">Add an item</button>')) +
    (done.length ? sectionTitle('Bought') + '<div class="list dim">' + done.map(row).join('') + '</div>' : '');
}
export function notes() {
  const o = S.notes.filter(x => !x.done).sort((a, b) => (a.due || 9e15) - (b.due || 9e15) || b.c - a.c), dn = S.notes.filter(x => x.done).sort((a, b) => b.c - a.c).slice(0, 15);
  const row = x => '<div class="row static note' + (x.done ? ' dn' : '') + '"><button class="ck' + (x.done ? ' on' : '') + '" data-act="noteDone" data-a="' + x.id + '" aria-label="' + (x.done ? 'Mark as not done' : 'Mark as done') + '">' + ic('check') + '</button><button class="rt rtb" data-act="noteOpen" data-a="' + x.id + '"><b>' + esc(x.t) + '</b>' + (x.due && !x.done ? '<small class="' + (x.due <= day0(Date.now()) + D - 1 ? 'late' : '') + '">' + esc(when(x.due)) + '</small>' : '') + '</button></div>';
  return headSub('Notes', iconBtn('noteNew', 'add', 'Add note')) + (o.length ? '<div class="list">' + o.map(row).join('') + '</div>' : empty('note', 'No notes yet', 'Jot something down, or add a date to get a reminder here and on Home.', '<button class="btn primary" data-act="noteNew">Write a note</button>')) +
    (dn.length ? sectionTitle('Done', '<button class="link" data-act="notesClear">Clear</button>') + '<div class="list dim">' + dn.map(row).join('') + '</div>' : '');
}
export function categories() {
  const grp = (type, title) => { const base = (type === 'in' ? K.INCS : K.CATS).map(c => c[0]), cust = S.categories.filter(c => c.type === type); return sectionTitle(title, '<button class="link" data-act="catNew" data-a="' + type + '">Add</button>') + '<div class="list">' + base.map(n => '<div class="row static">' + bubble(n, type) + '<span class="rt"><b>' + esc(n) + '</b><small>Built in</small></span></div>').join('') + cust.map(c => '<button class="row" data-act="catEdit" data-a="' + type + ':' + esc(c.name) + '">' + bubble(c.name, type) + '<span class="rt"><b>' + esc(c.name) + '</b><small>Custom</small></span>' + ic('right', 'chev') + '</button>').join('') + '</div>'; };
  return headSub('Categories') + grp('out', 'Spending') + grp('in', 'Income');
}

/* ================= SETTINGS ================= */
const srow = (act, icon, label, value = '', a = '') => '<button class="srow" data-act="' + act + '"' + (a ? ' data-a="' + a + '"' : '') + '>' + plain(icon) + '<span class="rt"><b>' + esc(label) + '</b>' + (value ? '<small>' + value + '</small>' : '') + '</span>' + ic('right', 'chev') + '</button>';
const trow = (name, icon, label, hint, on) => '<label class="srow tg">' + plain(icon) + '<span class="rt"><b>' + esc(label) + '</b><small>' + esc(hint) + '</small></span><input type="checkbox" role="switch" data-chg="' + name + '"' + (on ? ' checked' : '') + '><i></i></label>';
export function settings() {
  const m = meta(), lock = hasLock(), mode = m.mode || 'auto', theme = m.theme || 'treasury';
  const bk = S.bk ? Math.floor((Date.now() - S.bk) / D) : -1, bkTxt = bk < 0 ? 'Never' : bk === 0 ? 'Today' : bk + (bk === 1 ? ' day ago' : ' days ago');
  const secs = { 0: 'Right away', 30: '30 seconds', 60: '1 minute', 300: '5 minutes', 900: '15 minutes' };
  return headSub('Settings') +
    '<button class="card prof" data-act="profileEdit">' + avatar('lg') + '<span class="rt"><b>' + (S.name ? esc(S.name) : 'Add your name') + '</b><small>Profile and photo, kept on this phone</small></span>' + ic('right', 'chev') + '</button>' +
    sectionTitle('Security') + '<div class="card flush">' + srow('lockOpen', lock ? 'lock' : 'unlock', 'App lock', lock ? 'On. Data is encrypted on this phone' : 'Off. Protect with a PIN or passphrase') +
      (lock ? srow('autolockSet', 'clock', 'Lock after leaving the app', esc(secs[S.autolock] || S.autolock + ' seconds')) : '') +
      trow('hideOpen', 'eyeoff', 'Hide amounts when opening', 'Tap the eye on Home to reveal', S.hideOpen) +
      trow('shield', 'shield', 'Hide app preview', 'Blank screen in the recent apps list', S.shield) + '</div>' +
    sectionTitle('Appearance') + '<div class="card"><div class="seg" role="group" aria-label="Mode">' + [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => '<button class="' + (mode === v ? 'on' : '') + '" data-act="modeSet" data-a="' + v + '" aria-pressed="' + (mode === v) + '">' + l + '</button>').join('') +
      '</div><div class="themes" role="group" aria-label="Theme">' + THEMES.map(([id, name]) => '<button class="sw' + (theme === id ? ' on' : '') + '" data-act="themeSet" data-a="' + id + '" data-theme-preview="' + id + '" aria-pressed="' + (theme === id) + '" aria-label="' + name + '"><i></i><span>' + name + '</span></button>').join('') + '</div></div>' +
    sectionTitle('Money') + '<div class="card flush">' + srow('curSet', 'coins', 'Currency', esc(S.cur)) + srow('startSet', 'cal', 'Month starts on day', String(S.start) + (S.start === 1 ? ' (calendar month)' : '')) +
      srow('acctSet', 'bank', 'Accounts', S.split ? 'Bank + cash' : 'One total') + srow('subOpen', 'palette', 'Categories', 'Add your own', 'categories') + '</div>' +
    sectionTitle('Your data') + '<div class="card flush">' + srow('backup', 'down2', 'Back up now', 'Last backup: ' + bkTxt) + srow('restore', 'up2', 'Restore from a backup') + srow('snapshots', 'hist', 'Recover earlier version', 'Saved automatically, last 5 days') +
      srow('exportCsv', 'doc', 'Export entries (CSV)') + srow('exportPrint', 'receipt', 'Print or save as PDF') + srow('bkdSet', 'bell', 'Backup reminder', { 0: 'Never', 3: 'Every 3 days', 7: 'Every week', 30: 'Every month' }[S.bkd] || 'Every week') + '<div class="srow static"><span class="ib">' + ic('db') + '</span><span class="rt"><b>Storage used</b><small id="usage">Checking…</small></span></div></div>' +
    '<div class="card flush">' + srow('resetOpen', 'trash', 'Reset data…', 'Each reset asks first and can be undone briefly') + '</div>' +
    sectionTitle('About') + '<div class="card flush">' + srow('whatsNew', 'spark', 'What’s new', 'Version ' + esc(self.APP_VER || '')) + '<a class="srow" href="privacy.html" target="_blank" rel="noopener">' + plain('shield') + '<span class="rt"><b>Privacy policy</b><small>Your data never leaves this phone</small></span>' + ic('right', 'chev') + '</a>' + srow('feedback', 'msg', 'Send feedback') + '</div><p class="foot">Pocket Ledger ' + esc(self.APP_VER || '') + '. No account, no ads, no tracking.</p>';
}

export const PAGES = { home, activity, insights, plan };
export const SUBS = { budgets, bills, goals, people, wishlist, notes, categories, settings };
export { fx };
