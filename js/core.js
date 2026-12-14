/* Pocket Ledger core: state, money maths, periods, planning and insights.
   No DOM in here, so everything can be unit-tested in Node (see tests/core.test.mjs). */

export const D = 864e5;
export const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
export const r2 = n => Math.round(n * 100) / 100;
export const uid = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clip = (v, m) => String(v == null ? '' : v).trim().slice(0, m);

/* ---------- state ---------- */
export const defaults = () => ({
  cur: 'Rs.', name: '', start: 1, tx: [], debts: [], buys: [], notes: [], base: 0, sb: 0, split: 0,
  hist: {}, closed: [], categories: [], budgets: [], recurring: [], goals: null,
  la: 'Cash', lc: 'Food', pic: '', legacy: undefined,
  onb: 0, pol: 0, seen: '', bk: 0, bkd: 7, bkz: 0, snap: 0,
  hide: 0, hideOpen: 0, autolock: 30, shield: 1, byday: 1, tips: {}
});
export let S = defaults();
export function setState(o) { S = Object.assign(defaults(), o || {}); return S; }
export const getState = () => S;

/* ---------- formatting ---------- */
let masked = false;
export const setMasked = v => { masked = !!v; };
export const isMasked = () => masked;
export const cleanCur = v => String(v || '').replace(/[<>&"'`\s]/g, '').slice(0, 5) || 'Rs.';
const nf = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
const nf2 = new Intl.NumberFormat('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const num = (n, fixed) => { const v = r2(+n || 0); return (fixed || !Number.isInteger(v) ? nf2 : nf).format(v); };
export const cur = () => S.cur + (S.cur.length > 1 ? '\u00a0' : '');
export const fmt = n => masked ? cur() + '••••' : (n < 0 && r2(n) !== 0 ? '−' : '') + cur() + num(Math.abs(n));
export const fmtS = n => (n < 0 ? '−' : '+') + fmt(Math.abs(n));
export function compact(n) {
  const a = Math.abs(n), s = n < 0 ? '−' : '';
  if (a >= 1e9) return s + +(a / 1e9).toFixed(1) + 'B';
  if (a >= 1e6) return s + +(a / 1e6).toFixed(1) + 'M';
  if (a >= 1e4) return s + Math.round(a / 1e3) + 'k';
  if (a >= 1e3) return s + +(a / 1e3).toFixed(1) + 'k';
  return s + Math.round(a);
}

/* ---------- dates ---------- */
export const ymd = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
export const day0 = t => new Date(t).setHours(0, 0, 0, 0);
export const validDay = v => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + 'T12:00:00'); return Number.isFinite(+d) && ymd(d) === v;
};
export const fromYmd = (v, h = 12) => { const p = v.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2], h).getTime(); };
export const dayDiff = (a, b) => Math.round((day0(a) - day0(b)) / D);
export function dl(d) {
  const n = dayDiff(Date.now(), d);
  return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : new Date(d).toLocaleDateString('en', { day: 'numeric', month: 'short' });
}
export const dayHead = d => { const l = dl(d); return l === 'Today' || l === 'Yesterday' ? l : new Date(d).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'short' }); };
export const shortDate = d => new Date(d).toLocaleDateString('en', { day: 'numeric', month: 'short' });

/* A "period" is the person's own month, starting on day S.start. Returns [startMs, endMs, startDate, lastDayDate]. */
export function per(t = new Date()) {
  const y = t.getFullYear(), sd = m => new Date(y, m, Math.min(S.start, new Date(y, m + 1, 0).getDate()));
  let m = t.getMonth(), s = sd(m);
  if (s > t) { m--; s = sd(m); }
  const n = sd(m + 1);
  return [s.getTime(), n.getTime() - 1, s, new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1)];
}
export const perO = o => { let t = new Date(); for (let i = 0; i < o; i++) t = new Date(per(t)[0] - 1); return per(t); };
export const perLabel = o => { const [, , a, b] = perO(o), x = { day: 'numeric', month: 'short' }; return a.toLocaleDateString('en', x) + ' – ' + b.toLocaleDateString('en', x); };
export const perName = o => { const [, , a] = perO(o); return o === 0 ? 'This month' : o === 1 ? 'Last month' : a.toLocaleDateString('en', { month: 'long', year: 'numeric' }); };
export const inO = o => { const [a, b] = perO(o); return S.tx.filter(t => t.d >= a && t.d <= b); };
export const inWin = (a, b) => S.tx.filter(t => t.d >= a && t.d <= b);
export const totO = (ty, o) => sum(inO(o).filter(t => t.type === ty), t => t.amt);
export const periodOf = d => per(new Date(d))[0];

/* ---------- balances ---------- */
export const txv = t => t.type === 'xf' ? 0 : t.type === 'out' ? -t.amt : t.amt;
export const flows = () => {
  const a = [];
  S.debts.forEach(x => {
    if (x.legacy) return;
    const l = x.dir === 'lent';
    a.push({ d: x.d, v: l ? -x.amt : x.amt, a: x.acc });
    (x.paid || []).forEach(p => a.push({ d: p.d, v: l ? p.amt : -p.amt, a: p.acc }));
  });
  return a;
};
export const bal = () => S.base + sum(S.tx, txv) + sum(flows(), q => q.v);
export const balAt = e => S.base + sum(S.tx.filter(t => t.d <= e), txv) + sum(flows().filter(q => q.d <= e), q => q.v);
export const carryO = o => { const st = perO(o)[0]; return S.base + sum(S.tx.filter(t => t.d < st), txv) + sum(flows().filter(q => q.d < st), q => q.v); };
export const xfv = t => t.to === 'b' ? t.amt : -t.amt;
export const bk1 = t => t.type === 'xf' ? xfv(t) : (t.acc === 'b' ? txv(t) : 0);
export const bankAt = e => S.sb + sum(S.tx.filter(t => t.d <= e), bk1) + sum(flows().filter(q => q.d <= e && q.a === 'b'), q => q.v);
export const bank = () => bankAt(Infinity);
export const cash = () => bal() - bank();
export const paid = x => sum(x.paid || [], p => p.amt);
export const left = x => r2(x.amt - paid(x));
export const owedToMe = () => sum(S.debts.filter(x => x.dir === 'lent'), left);
export const iOwe = () => sum(S.debts.filter(x => x.dir === 'borrowed'), left);
export const netWorth = () => bal() + owedToMe() - iOwe();
export const tc = t => t.type === 'adj' ? (t.amt < 0 ? 'out' : 'in') : t.type;

/* ---------- categories ---------- */
export const CATS = [['Food', '#E8913A', 'food'], ['Rent', '#2F9E8F', 'rent'], ['Transport', '#4C7FD6', 'bus'], ['Bills', '#8C70DB', 'bolt'],
  ['Shopping', '#DB5D93', 'bag'], ['Health', '#DB5C57', 'health'], ['Fun', '#D9AE2C', 'fun'], ['Other', '#7F8C8D', 'more']];
export const INCS = [['Salary', '#2FA37A', 'work'], ['Freelance', '#4C9BD6', 'laptop'], ['Business', '#B58A3E', 'store'],
  ['Interest', '#7E6BD6', 'pct'], ['Gift', '#DB5D93', 'gift'], ['Other', '#7F8C8D', 'more']];
export const CL = [['Rs.', 'Sri Lankan Rupee'], ['USD', 'US Dollar'], ['EUR', 'Euro'], ['GBP', 'British Pound'], ['INR', 'Indian Rupee'], ['AUD', 'Australian Dollar'], ['CAD', 'Canadian Dollar'], ['SGD', 'Singapore Dollar'], ['AED', 'UAE Dirham'], ['JPY', 'Japanese Yen']];
export const EXTRA = ['#5BA8D6', '#B5A04A', '#C06C84', '#6C9A5E', '#A78BFA', '#F08A5D', '#4FB3B3', '#9AA0D6'];
export const PICK_ICONS = ['pig', 'gift', 'heart', 'cart', 'coins', 'phone', 'wallet', 'target', 'bulb', 'flag', 'users', 'laptop'];
const hash = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
export function catMeta(name, type = 'out') {
  const base = type === 'in' ? INCS : CATS;
  const b = base.find(c => c[0] === name);
  const x = S.categories.find(c => c.name === name && c.type === type);
  if (x) return { name, color: x.color || EXTRA[hash(name) % EXTRA.length], icon: x.icon || 'more' };
  if (b) return { name, color: b[1], icon: b[2] };
  return { name, color: EXTRA[hash(name) % EXTRA.length], icon: 'more' };
}
export const ck = t => t.cat || 'Other';
export const catList = type => [...new Set([...(type === 'in' ? INCS : CATS).map(c => c[0]), ...S.categories.filter(x => x.type === type).map(x => x.name)])];

/* ---------- validation ---------- */
export const validReceipt = v => typeof v === 'string' && v.length <= 180000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v);
export const okPic = p => typeof p === 'string' && p.length < 2e5 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p);
export const toAmt = v => Math.round(Number(v) * 100) / 100;
export const validAmount = v => Number.isFinite(v) && v > 0 && v <= 999999999;
export const nameOf = v => typeof v === 'string' ? v.trim().slice(0, 40) : '';

/* ---------- recurring bills ---------- */
export function advanceRecurring(rule) {
  const date = new Date(rule.next + 'T12:00:00');
  if (rule.frequency === 'weekly') { date.setDate(date.getDate() + 7); return ymd(date); }
  date.setDate(1); date.setMonth(date.getMonth() + 1);
  date.setDate(Math.min(rule.day, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()));
  return ymd(date);
}
export function postRecurring(today = ymd(Date.now())) {
  let posted = 0;
  for (const rule of S.recurring) {
    while (validDay(rule.next) && rule.next <= today) {
      const d = rule.next === today ? Date.now() : +new Date(rule.next + 'T12:00:00');
      S.tx.unshift({ id: uid(), d, type: rule.type, amt: rule.amt, note: rule.note, cat: rule.cat, acc: rule.acc, rec: 1 });
      rule.next = advanceRecurring(rule); posted++;
    }
  }
  return posted;
}
/* Future occurrences of recurring entries up to `endMs` (used to reserve money for bills). */
export function scheduled(endMs, startYmd = ymd(Date.now())) {
  const out = [], end = ymd(endMs);
  for (const r of S.recurring) {
    let n = r.next, guard = 0;
    while (validDay(n) && n <= end && guard++ < 70) { if (n >= startYmd) out.push({ rule: r, ymd: n, d: fromYmd(n), type: r.type, amt: r.amt, note: r.note, cat: r.cat }); n = advanceRecurring({ ...r, next: n }); }
  }
  return out.sort((a, b) => a.d - b.d);
}

/* ---------- budgets, goals ---------- */
export const spendFor = (cat, o = 0) => sum(inO(o).filter(t => t.type === 'out' && ck(t) === cat), t => t.amt);
export function budgetStatus(b, o = 0) {
  const spent = spendFor(b.category, o);
  return { spent, ratio: b.limit ? spent / b.limit : 0, remaining: r2(b.limit - spent) };
}
export function budgetAlert(entry) {
  if (entry.type !== 'out' || !inO(0).includes(entry)) return '';
  const b = S.budgets.find(x => x.category === ck(entry));
  if (!b) return '';
  const { ratio, remaining } = budgetStatus(b);
  if (ratio >= 1) return b.category + ' budget: ' + (remaining < 0 ? fmt(-remaining) + ' over limit' : 'limit reached');
  if (ratio >= .8) return b.category + ' budget: ' + fmt(remaining) + ' left';
  return '';
}
export function savingsGoals() {
  if (Array.isArray(S.goals)) return S.goals;
  const raw = S.legacy?.savings;
  const legacy = Array.isArray(raw) ? raw : Array.isArray(raw?.goals) ? raw.goals : [];
  S.goals = cleanPlanning({ goals: legacy.map(x => ({ name: x?.name || x?.title, target: Number(x?.target ?? x?.targetAmount ?? x?.goalAmount), saved: Number(x?.saved ?? x?.savedAmount ?? x?.currentAmount ?? x?.amount) })) }).goals;
  return S.goals;
}
export const planningState = () => ({ categories: S.categories, budgets: S.budgets, recurring: S.recurring, goals: S.goals });
export function cleanPlanning(data) {
  const records = (key, max) => Array.isArray(data[key]) ? data[key].slice(0, max).filter(x => x && typeof x === 'object') : [];
  const categories = records('categories', 200).filter(x => ['in', 'out'].includes(x.type) && nameOf(x.name))
    .map(x => { const c = { name: nameOf(x.name), type: x.type }; if (PICK_ICONS.includes(x.icon)) c.icon = x.icon; if (/^#[0-9a-fA-F]{6}$/.test(x.color || '')) c.color = x.color; return c; });
  const budgets = records('budgets', 200).filter(x => nameOf(x.category) && validAmount(+x.limit)).map(x => ({ category: nameOf(x.category), limit: toAmt(x.limit) }));
  const recurring = records('recurring', 200).filter(x => validDay(x.next) && validAmount(+x.amt) && ['in', 'out'].includes(x.type))
    .map(x => ({ id: Number(x.id) || uid(), type: x.type, amt: toAmt(x.amt), note: nameOf(x.note), cat: nameOf(x.cat) || 'Other', acc: x.acc === 'b' ? 'b' : 'c',
      frequency: x.frequency === 'weekly' ? 'weekly' : 'monthly', day: Math.min(31, Math.max(1, Math.trunc(+x.day) || Number(x.next.slice(-2)))), next: x.next }));
  const goals = records('goals', 200).filter(x => nameOf(x.name) && validAmount(+x.target))
    .map(x => ({ id: Number(x.id) || uid(), name: nameOf(x.name), target: toAmt(x.target), saved: Math.max(0, Math.min(999999999, toAmt(x.saved) || 0)) }));
  return { categories, budgets, recurring, goals: Array.isArray(data.goals) ? goals : null };
}

/* ---------- searching, exporting, splitting ---------- */
export function matching(f = {}) {
  const q = (f.query || '').trim().toLowerCase();
  return S.tx.filter(t => {
    const day = ymd(t.d), cat = ck(t), v = Math.abs(t.amt);
    return (!q || (t.note || '').toLowerCase().includes(q) || cat.toLowerCase().includes(q)) &&
      (!f.type || (f.type === 'out' ? t.type === 'out' : f.type === 'in' ? (t.type === 'in') : t.type === f.type)) &&
      (!f.category || cat === f.category) && (!f.from || day >= f.from) && (!f.to || day <= f.to) &&
      (!f.min || v >= Number(f.min)) && (!f.max || v <= Number(f.max));
  }).sort((a, b) => b.d - a.d);
}
export function entriesCSV(entries, currency) {
  const quote = (value, protect = false) => {
    let text = String(value ?? '');
    if (protect && /^[\s\uFEFF]*[=+\-@\t\r\n]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const rows = entries.map(t => [quote(ymd(t.d)), quote(t.type), quote(t.cat, true), quote(t.note, true), quote(t.amt), quote(currency, true), quote(t.acc === 'b' ? 'Bank' : t.acc === 'c' ? 'Cash' : '')]);
  return '\uFEFFDate,Type,Category,Note,Amount,Currency,Account\r\n' + rows.map(r => r.join(',')).join('\r\n');
}
export function billShares(total, people) {
  const cents = Math.round(total * 100), base = Math.floor(cents / people.length), rem = cents % people.length;
  return people.map((name, i) => ({ name, amount: (base + (i < rem ? 1 : 0)) / 100 }));
}
export const splitNames = v => Array.isArray(v) ? v.slice(0, 99).map(nameOf).filter(Boolean) : [];

/* ---------- housekeeping: archive old detail, month-end check ---------- */
export function detailFloor() { let c = per()[0]; for (let i = 0; i < 11; i++) c = per(new Date(c - 1))[0]; return c; }
export function compactOld() {
  const c = detailFloor(), arch = t => t.d < c && !t.receipt && !t.split?.length;
  const old = S.tx.filter(arch);
  if (!old.length) return 0;
  old.forEach(t => {
    const k = per(new Date(t.d))[0], h = S.hist[k] = S.hist[k] || { i: 0, o: 0 };
    if (t.type === 'in') h.i += t.amt; else if (t.type === 'out') h.o += t.amt;
    S.base += txv(t); S.sb += bk1(t);
  });
  S.tx = S.tx.filter(t => !arch(t));
  return old.length;
}
export function pendingClose() {
  const c = per()[0], p = per(new Date(c - 1))[0];
  return (!S.closed.includes(p) && S.tx.some(t => t.d < c)) ? p : null;
}

/* ---------- home: safe to spend + period strip ---------- */
export function allowance() {
  const [, b] = per(), now = Date.now();
  const daysLeft = Math.max(1, dayDiff(b, now) + 1);
  const pending = sum(scheduled(b).filter(x => x.type === 'out'), x => x.amt);
  const spentToday = sum(S.tx.filter(t => t.type === 'out' && dayDiff(now, t.d) === 0), t => t.amt);
  const pool = bal() - pending + spentToday;
  const perDay = Math.max(0, pool / daysLeft);
  return { perDay, left: perDay - spentToday, spentToday, daysLeft, pending, pool };
}
export function periodDays(o = 0) {
  const [a, b] = perO(o), total = Math.max(1, dayDiff(b, a) + 1), today = day0(Date.now());
  const days = Array.from({ length: total }, (_, i) => { const d = a + i * D, dd = new Date(d); return { i, d: day0(dd), out: 0, inc: 0, future: day0(dd) > today, today: day0(dd) === today }; });
  inO(o).forEach(t => {
    if (t.type !== 'out' && t.type !== 'in') return;
    const i = Math.min(total - 1, Math.max(0, dayDiff(t.d, a)));
    if (t.type === 'out') days[i].out += t.amt; else days[i].inc += t.amt;
  });
  const open = Math.max(carryO(o), 0), income = totO('in', o);
  return { days, total, plan: (open + income) / total, open, income };
}

/* ---------- insights ---------- */
const catMap = l => { const m = Object.create(null); l.forEach(t => { const k = ck(t); m[k] = (m[k] || 0) + t.amt; }); return m; };
export const pct = (a, b) => b ? Math.round((a - b) / b * 100) : null;
export function monthly(n) {
  return Array.from({ length: n }, (_, k) => n - 1 - k).map(o => ({ o, label: perO(o)[2].toLocaleDateString('en', { month: 'short' }), start: perO(o)[0], inc: totO('in', o), out: totO('out', o) }));
}
export function balanceSeries(days) {
  const today = day0(Date.now()), pts = [];
  for (let i = days - 1; i >= 0; i--) { const d = today - i * D; pts.push({ d, v: balAt(d + D - 1) }); }
  return pts;
}
export function insightsData(n) {
  const now = Date.now(), curStart = perO(n - 1)[0], len = now - curStart;
  const prevStart = perO(2 * n - 1)[0], prevEnd = Math.min(prevStart + len, perO(n)[1]);
  const cur = inWin(curStart, now), prv = inWin(prevStart, prevEnd);
  const out = l => l.filter(t => t.type === 'out'), inc = l => l.filter(t => t.type === 'in');
  const spent = sum(out(cur), t => t.amt), earned = sum(inc(cur), t => t.amt);
  const pSpent = sum(out(prv), t => t.amt), pEarned = sum(inc(prv), t => t.amt);
  const days = Math.max(1, dayDiff(now, curStart) + 1);
  const C0 = catMap(out(cur)), C1 = catMap(out(prv));
  const cats = Object.keys(C0).map(k => ({ name: k, v: C0[k], p: C1[k] || 0, share: spent ? C0[k] / spent : 0 })).sort((a, b) => b.v - a.v);
  const wd = Array(7).fill(0), wn = Array(7).fill(0);
  for (let t = day0(curStart); t <= day0(now); t += D) wn[new Date(t).getDay()]++;
  out(cur).forEach(t => { wd[new Date(t.d).getDay()] += t.amt; });
  const weekday = [1, 2, 3, 4, 5, 6, 0].map(i => ({ i, label: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][i], avg: wn[i] ? wd[i] / wn[i] : 0 }));
  const spots = Object.create(null);
  out(cur).forEach(t => { const k = (t.note || '').trim().toLowerCase(); if (!k) return; const s = spots[k] = spots[k] || { name: t.note.trim(), n: 0, v: 0 }; s.n++; s.v += t.amt; });
  const topSpots = Object.values(spots).sort((a, b) => b.v - a.v).slice(0, 5);
  const biggest = [...out(cur)].sort((a, b) => b.amt - a.amt).slice(0, 5);
  const perDays = periodDays(0);
  const noSpend = perDays.days.filter(x => !x.future && !x.today && x.out === 0).length;
  const avg = spent / days;
  const periodEnd = perO(0)[1], total = Math.max(1, dayDiff(periodEnd, perO(0)[0]) + 1);
  const spentNow = totO('out', 0), daysNow = Math.max(1, dayDiff(now, perO(0)[0]) + 1);
  return { n, cur, prv, spent, earned, pSpent, pEarned, net: earned - spent, rate: earned ? (earned - spent) / earned : null, days, avg, cats, weekday, topSpots, biggest, noSpend,
    forecast: n === 1 ? spentNow / daysNow * total : null, hasData: cur.length + prv.length > 0 };
}
export function highlights(d) {
  const out = [];
  if (d.n === 1 && d.days >= 4 && d.spent > 0) {
    const proj = d.forecast, funds = Math.max(carryO(0), 0) + totO('in', 0);
    out.push({ icon: 'target', tone: funds && proj > funds ? 'bad' : '', text: 'At this pace you will spend about ' + fmt(Math.round(proj)) + ' by the end of the month' + (funds && proj > funds ? ', ' + fmt(Math.round(proj - funds)) + ' more than you have.' : '.') });
  }
  const g = d.cats.filter(c => c.p > 0 && c.v - c.p > 0).map(c => ({ ...c, up: (c.v - c.p) / c.p })).filter(c => c.up >= .25 && c.v - c.p >= 1).sort((a, b) => (b.v - b.p) - (a.v - a.p))[0];
  if (g) out.push({ icon: 'up3', tone: 'bad', text: g.name + ' is up ' + Math.round(g.up * 100) + '% on the same point last time (' + fmt(g.v) + ' vs ' + fmt(g.p) + ').' });
  const dn = d.cats.filter(c => c.p > 0 && c.p - c.v > 0).map(c => ({ ...c, dn: (c.p - c.v) / c.p })).filter(c => c.dn >= .25).sort((a, b) => b.dn - a.dn)[0];
  if (dn) out.push({ icon: 'dn3', tone: 'good', text: dn.name + ' is down ' + Math.round(dn.dn * 100) + '% from last time. Nice.' });
  const wk = d.weekday.filter(x => x.i === 0 || x.i === 6), wd = d.weekday.filter(x => x.i !== 0 && x.i !== 6);
  const wa = sum(wk, x => x.avg) / 2, da = sum(wd, x => x.avg) / 5;
  if (da > 0 && wa / da >= 1.5 && d.cur.length >= 10) out.push({ icon: 'cal', tone: '', text: 'Weekends cost you about ' + (wa / da).toFixed(1).replace(/\.0$/, '') + '× more per day than weekdays.' });
  if (d.rate != null) out.push(d.rate >= .1 ? { icon: 'pig', tone: 'good', text: 'You kept ' + Math.round(d.rate * 100) + '% of what you earned.' } : d.rate < 0 ? { icon: 'warn', tone: 'bad', text: 'You spent ' + fmt(-d.net) + ' more than you earned in this range.' } : { icon: 'scale', tone: '', text: 'You kept ' + Math.round(d.rate * 100) + '% of what you earned. A common target is 10–20%.' });
  if (d.n === 1 && d.noSpend >= 2) out.push({ icon: 'flag', tone: 'good', text: d.noSpend + ' no-spend days so far this month.' });
  return out.slice(0, 4);
}

/* ---------- backup validation: rebuild from known fields only, never trust the file ---------- */
export function cleanBackup(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.tx)) throw new Error('shape');
  const n = (v, d) => Number.isFinite(+v) && v !== null && v !== '' ? +v : (d || 0);
  const s = (v, m) => String(v == null ? '' : v).slice(0, m);
  const A = (a, m) => Array.isArray(a) ? a.slice(0, m) : [];
  const tx = A(o.tx, 5e4).map(t => {
    if (!t || typeof t !== 'object' || !['in', 'out', 'adj', 'xf'].includes(t.type)) return null;
    const r = { id: n(t.id, uid()), type: t.type, amt: n(t.amt), note: s(t.note, 60), d: n(t.d, Date.now()) };
    if ((t.type === 'out' || t.type === 'in') && typeof t.cat === 'string') r.cat = s(t.cat, 40);
    if (validReceipt(t.receipt)) r.receipt = t.receipt;
    if (t.type === 'out' && Array.isArray(t.split)) r.split = splitNames(t.split);
    if (t.acc === 'b' || t.acc === 'c') r.acc = t.acc;
    if (t.type === 'xf') r.to = t.to === 'b' ? 'b' : 'c';
    if (t.rec) r.rec = 1;
    return r;
  }).filter(Boolean);
  const debts = A(o.debts, 5e3).map(x => {
    if (!x || typeof x !== 'object') return null;
    const r = { id: n(x.id, uid()), dir: x.dir === 'borrowed' ? 'borrowed' : 'lent', who: s(x.who, 40), amt: n(x.amt), d: n(x.d, Date.now()),
      paid: A(x.paid, 1e3).map(p => { const q = { amt: n(p && p.amt), d: n(p && p.d, Date.now()) }; if (p && (p.acc === 'b' || p.acc === 'c')) q.acc = p.acc; return q; }) };
    if (x.acc === 'b' || x.acc === 'c') r.acc = x.acc;
    if (x.legacy) r.legacy = 1;
    if (validDay(x.due)) r.due = x.due;
    return r;
  }).filter(Boolean);
  const buys = A(o.buys, 5e3).map(b => b && typeof b === 'object' ? ({ id: n(b.id, uid()), name: s(b.name, 40), est: n(b.est), done: b.done ? 1 : 0, cost: n(b.cost), exp: b.exp ? 1 : 0 }) : null).filter(Boolean);
  const hist = {};
  if (o.hist && typeof o.hist === 'object') Object.keys(o.hist).slice(0, 600).forEach(k => { if (/^\d{1,16}$/.test(k) && o.hist[k] && typeof o.hist[k] === 'object') hist[k] = { i: n(o.hist[k].i), o: n(o.hist[k].o) }; });
  const st = Math.round(n(o.start, 1));
  const out = { tx, debts, buys, hist, closed: A(o.closed, 600).map(v => n(v)), base: n(o.base), sb: n(o.sb), split: o.split ? 1 : 0,
    cur: cleanCur(o.cur), name: s(o.name, 20), start: st >= 1 && st <= 31 ? st : 1, legacy: o.legacy && typeof o.legacy === 'object' ? o.legacy : undefined };
  if (okPic(o.pic)) out.pic = o.pic;
  out.notes = Array.isArray(o.notes) ? A(o.notes, 2e3).map(x => x && typeof x === 'object' ? { id: n(x.id, uid()), t: s(x.t, 200), due: n(x.due), done: x.done ? 1 : 0, c: n(x.c, Date.now()) } : null).filter(x => x && x.t) : [];
  return { ...out, ...cleanPlanning(o) };
}
export const backupObject = (version, withPic = true) => ({
  app: 'pocket-ledger', v: version, tx: S.tx, debts: S.debts, buys: S.buys, cur: S.cur, name: S.name, start: S.start, base: S.base, hist: S.hist,
  closed: S.closed, legacy: S.legacy, pic: withPic ? S.pic : '', sb: S.sb, split: S.split, notes: S.notes, ...planningState()
});
/* What is saved on the device (backup fields + preferences). */
export const PERSIST_KEYS = ['tx', 'debts', 'buys', 'notes', 'cur', 'name', 'start', 'base', 'sb', 'split', 'hist', 'closed', 'categories', 'budgets', 'recurring', 'goals', 'la', 'lc', 'pic', 'legacy',
  'onb', 'pol', 'seen', 'bk', 'bkd', 'bkz', 'snap', 'hide', 'hideOpen', 'autolock', 'shield', 'byday', 'tips'];
export const snapshot = () => JSON.stringify(Object.fromEntries(PERSIST_KEYS.map(k => [k, S[k]])));
