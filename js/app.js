const $ = (s) => document.querySelector(s),
  D = 864e5,
  sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
let lastId = 0;
const id = () => (lastId = Math.max(lastId + 1, Date.now() * 1000 + Math.floor(Math.random() * 1000)));
const ago = (n) => Date.now() - Math.min(n, new Date().getDate() - 1) * D;
const cl = (v) =>
  String(v || '')
    .replace(/[<>&"'`\s]/g, '')
    .slice(0, 5) || 'Rs.';
const S = Object.assign(
  {
    cur: 'Rs.',
    name: '',
    mo: 0,
    start: 1,
    tab: 0,
    seg: 'lent',
    alt: 0,
    open: {},
    hint: 1,
    prev: 0,
    tx: [],
    debts: [],
    buys: [],
    base: 0,
    hist: {},
    closed: [],
    onb: 0,
    pol: 0,
    seen: '',
    lock: null,
    bk: 0,
    bkd: 7,
    bkz: 0,
    theme: 'classic',
    mode: 'dark',
    pic: '',
    sb: 0,
    split: 0,
    byday: 1,
    la: 'Cash',
    notes: [],
    hand: 'r',
    categories: [],
    budgets: [],
    recurring: [],
    goals: null,
  },
  loadSaved(),
);
if (S.cur == 'LKR') S.cur = 'Rs.';
S.cur = cl(S.cur);
const f = (n) =>
  S.cur + (S.cur.length > 1 ? ' ' : '') + (+n).toLocaleString('en', { maximumFractionDigits: 2 });
const dl = (d) => {
  const n = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / D);
  return n == 0
    ? 'Today'
    : n == 1
      ? 'Yesterday'
      : new Date(d).toLocaleDateString('en', { day: 'numeric', month: 'short' });
};
const sh = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function per(t = new Date()) {
  const y = t.getFullYear(),
    sd = (m) => new Date(y, m, Math.min(S.start, new Date(y, m + 1, 0).getDate()));
  let m = t.getMonth(),
    s = sd(m);
  if (s > t) {
    m--;
    s = sd(m);
  }
  const n = sd(m + 1);
  return [s.getTime(), n.getTime() - 1, s, new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1)];
}
const pl = () => {
  const [, , a, b] = per(),
    o = { day: 'numeric', month: 'short' };
  return a.toLocaleDateString('en', o) + ' – ' + b.toLocaleDateString('en', o);
};
const inP = () => {
  const [a, b] = per();
  return S.tx.filter((t) => t.d >= a && t.d <= b);
};
const tot = (ty) =>
  sum(
    inP().filter((t) => t.type == ty),
    (t) => t.amt,
  );
const spentToday = () =>
  sum(
    S.tx.filter((t) => t.type == 'out' && dl(t.d) == 'Today'),
    (t) => t.amt,
  );
const paid = (x) => r2(sum(x.paid, (p) => p.amt)),
  left = (x) => r2(x.amt - paid(x));
const flows = () => {
  const a = [];
  S.debts.forEach((x) => {
    if (x.legacy) return;
    const l = x.dir == 'lent';
    a.push({ d: x.d, v: l ? -x.amt : x.amt, a: x.acc });
    (x.paid || []).forEach((p) => a.push({ d: p.d, v: l ? p.amt : -p.amt, a: p.acc }));
  });
  return a;
};
const txv = (t) => (t.type == 'xf' ? 0 : t.type == 'out' ? -t.amt : t.amt);
const bal = () => S.base + sum(S.tx, txv) + sum(flows(), (q) => q.v);
const carry = () => {
  const st = per()[0];
  return (
    S.base +
    sum(
      S.tx.filter((t) => t.d < st),
      txv,
    ) +
    sum(
      flows().filter((q) => q.d < st),
      (q) => q.v,
    )
  );
};
const tc = (t) => (t.type == 'adj' ? (t.amt < 0 ? 'out' : 'in') : t.type),
  sg = (t) => (t.type == 'xf' ? '' : t.type == 'out' || t.amt < 0 ? '−' : '+');
const CATS = [
  ['Food', '#cfae6f'],
  ['Rent', '#8fc4a2'],
  ['Transport', '#e0866f'],
  ['Bills', '#7fb0c4'],
  ['Shopping', '#a99ad0'],
  ['Health', '#d48fa6'],
  ['Fun', '#e6d3a3'],
  ['Other', '#8e9a92'],
];
const cc = (n) => (CATS.find((c) => c[0] == n) || CATS[7])[1],
  ck = (t) => t.cat || 'Other',
  ct = (t) => (t.cat ? ' · ' + sh(t.cat) : '') + atg(t);
const greet = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good Morning' : h < 17 ? 'Good Afternoon' : 'Good Evening';
};
const perO = (o) => {
  let t = new Date();
  for (let i = 0; i < o; i++) t = new Date(per(t)[0] - 1);
  return per(t);
};
const inO = (o) => {
  const [a, b] = perO(o);
  return S.tx.filter((t) => t.d >= a && t.d <= b);
};
const totO = (ty, o) =>
  sum(
    inO(o).filter((t) => t.type == ty),
    (t) => t.amt,
  );
const balAt = (e) =>
  S.base +
  sum(
    S.tx.filter((t) => t.d <= e),
    txv,
  ) +
  sum(
    flows().filter((q) => q.d <= e),
    (q) => q.v,
  );
const carryO = (o) => {
  const st = perO(o)[0];
  return (
    S.base +
    sum(
      S.tx.filter((t) => t.d < st),
      txv,
    ) +
    sum(
      flows().filter((q) => q.d < st),
      (q) => q.v,
    )
  );
};
const plO = (o) => {
  const [, , a, b] = perO(o),
    x = { day: 'numeric', month: 'short' };
  return a.toLocaleDateString('en', x) + ' – ' + b.toLocaleDateString('en', x);
};
const TT = ['Overview', 'Activity', 'Debts', 'To buy', 'Settings', 'History'];
const acc = (k, t, s, b) =>
  `<button class="acc ${S.open[k] ? 'on' : ''}" data-acc="${k}"><span>${t}</span><small>${s}</small><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button><div class="accb ${S.open[k] ? 'on' : ''}"><div>${b}</div></div>`;
const hint = () =>
  S.hint
    ? `<div class="hint"><span>Swipe a row <b>right to edit</b> or <b>left to delete</b>.</span><button data-hint>Got it</button></div>`
    : '';
const CL = [
  ['Rs.', 'Sri Lankan Rupee'],
  ['USD', 'US Dollar'],
  ['EUR', 'Euro'],
  ['GBP', 'British Pound'],
  ['INR', 'Indian Rupee'],
  ['AUD', 'Australian Dollar'],
  ['CAD', 'Canadian Dollar'],
  ['SGD', 'Singapore Dollar'],
  ['AED', 'UAE Dirham'],
  ['JPY', 'Japanese Yen'],
];
const pvt = () =>
  'Current month: ' + pl() + (S.start > 28 ? '. In shorter months it starts on the last day.' : '');
const snap = () =>
  JSON.stringify({
    tx: S.tx,
    debts: S.debts,
    buys: S.buys,
    base: S.base,
    hist: S.hist,
    closed: S.closed,
    legacy: S.legacy,
    sb: S.sb,
    split: S.split,
    notes: S.notes,
    ...planningState(),
  });
const RS = {
  out: [
    'Spending entries',
    'Removes every expense. Income, debts and balance adjustments stay.',
    () => {
      S.tx = S.tx.filter((t) => t.type != 'out');
    },
  ],
  in: [
    'Income entries',
    'Removes every income entry.',
    () => {
      S.tx = S.tx.filter((t) => t.type != 'in');
    },
  ],
  debts: [
    'Debts',
    'Removes everyone you lent to or borrowed from.',
    () => {
      S.debts = [];
    },
  ],
  buys: [
    'To-buy list',
    'Clears bought and waiting items.',
    () => {
      S.buys = [];
    },
  ],
  base: [
    'Starting balance and adjustments',
    'Clears the hidden starting balance, month-end adjustments and old monthly totals. Use this if the carried-over amount looks wrong.',
    () => {
      S.base = 0;
      S.sb = 0;
      S.hist = {};
      S.closed = [];
      S.tx = S.tx.filter((t) => t.type != 'adj');
    },
  ],
  all: [
    'Everything',
    '',
    () => {
      S.tx = [];
      S.debts = [];
      S.buys = [];
      S.base = 0;
      S.sb = 0;
      S.split = 0;
      S.notes = [];
      Object.assign(S, { categories: [], budgets: [], recurring: [], goals: [] });
      S.hist = {};
      S.closed = [];
      S.legacy = undefined;
      try {
        localStorage.removeItem('pocket_ledger_v1');
      } catch (e) {}
    },
  ],
};
function cfm(title, msg, yes, cta) {
  $('#sheet').innerHTML =
    `<div class="grab" id="grab"><i></i></div><h1 style="font-size:22px;text-align:center">${title}</h1><p class="lbl" style="text-align:center;margin:10px 0 18px">${msg}</p><button class="btn" id="cfy" style="background:var(--clay);color:#1b0c07">${cta}</button><button class="btn ghost" id="cfn" style="margin-top:8px">Cancel</button>`;
  $('#cfy').onclick = () => {
    close();
    yes();
  };
  $('#cfn').onclick = close;
  $('#sheet').classList.add('on');
  $('#dim').classList.add('on');
}
function doReset(k) {
  const b = snap();
  RS[k][2]();
  toast('Reset done', () => {
    Object.assign(S, JSON.parse(b));
  });
  render();
}
function settings() {
  const k = CL.some((c) => c[0] == S.cur);
  return `<div class="card" style="margin-bottom:12px"><span class="lbl">Your name</span><input type="text" id="nmI" placeholder="e.g. Ravindu" maxlength="20" value="${sh(S.name || '')}"></div><div class="card" style="margin-bottom:12px"><span class="lbl">Currency</span><select id="curS">${CL.map((c) => `<option value="${c[0]}" ${c[0] == S.cur ? 'selected' : ''}>${c[0]} · ${c[1]}</option>`).join('')}<option value="__c" ${k ? '' : 'selected'}>Other…</option></select><input type="text" id="curC" placeholder="Type yours, e.g. NPR or Rs." maxlength="5" value="${k ? '' : sh(S.cur)}" style="${k ? 'display:none' : ''}"></div><div class="card"><span class="lbl">My month starts on day</span><select id="stS">${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${i + 1 == S.start ? 'selected' : ''}>${i + 1}${i ? '' : ' (calendar month)'}</option>`).join('')}</select><p class="lbl" id="pv" style="margin-top:10px">${pvt()}</p></div>${xm()}<div class="card" style="margin-top:12px"><span class="lbl">Backup</span><div style="display:flex;gap:8px;margin-top:10px"><button class="btn" id="bk">Save backup</button><button class="btn ghost" id="rs">Restore</button></div><input type="file" id="rf" accept=".json" style="display:none"></div>${xs()}<div class="card" style="margin-top:12px"><span class="lbl">Reset data</span><p class="lbl" style="margin:6px 0 4px">Each reset asks you to confirm, and can be undone for a few seconds. Saving a backup first is a good idea.</p>${Object.keys(
    RS,
  )
    .filter((k) => k !== 'all')
    .map(
      (k) =>
        `<button class="rsb" data-rs="${k}"><span><b>${RS[k][0]}</b><small>${RS[k][1]}</small></span></button>`,
    )
    .join(
      '',
    )}<button class="rsb all" data-rs="all"><span><b>Reset everything</b><small>Deletes all data. Currency and month start day stay.</small></span></button></div>`;
}
const IC = [
  'M3 11l9-7 9 7v9H3zM9 20v-6h6v6',
  'M4 7h16v12H4zM4 7l2-3h12l2 3M15 13h2',
  'M7 7h12l-3-3M17 17H5l3 3',
  'M5 8h14l-1 12H6zM9 8a3 3 0 016 0',
];
const navButton = ([tab, label, path]) =>
  `<button type="button" data-t="${tab}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg><span>${label}</span></button>`;

const txRow = (t) =>
  `<div class="sw" data-k="tx" data-id="${t.id}"><div class="bg"><i>Edit</i><i>Delete</i></div><div class="row"><span class="dot ${tc(t)}"></span><div><b>${sh(t.note || (t.type == 'in' ? 'Income' : t.type == 'xf' ? 'Transfer' : 'Expense'))}</b><small>${dl(t.d)}${ct(t)}</small></div><em class="${tc(t)}">${sg(t)}${f(Math.abs(t.amt))}</em><button class="more-entry" aria-label="Entry options" data-options="${t.id}">•••</button></div></div>`;
const recent = (o) => [...inO(o)].sort((a, b) => b.d - a.d).slice(0, 3);
function monthlyActivity() {
  const l = inP().sort((a, b) => b.d - a.d),
    g = (ty) => l.filter((t) => t.type == ty),
    e = (a, m) => (a.length ? a.map(txRow).join('') : `<p class="empty">${m}</p>`);
  return (
    `<div class="grid"><div class="card"><span class="lbl">Balance now</span><div class="big" data-n="${bal()}" data-s="cur">0</div></div><div class="card"><span class="lbl">Spent this month</span><div class="big clay" data-n="${tot('out')}" data-s="cur">0</div></div></div>
${bcs(0, bal())}<div class="strip"><span class="lbl">Income this month</span><b class="serif sage" style="font-size:20px">${f(tot('in'))}</b></div>
<div class="strip"><span class="lbl">Spent today</span><b class="serif clay" style="font-size:20px">${f(spentToday())}</b></div>` +
    acc(
      'out',
      'Spent',
      g('out').length + (g('out').length == 1 ? ' entry' : ' entries'),
      spentView(g('out')),
    ) +
    acc(
      'in',
      'Income',
      g('in').length + (g('in').length == 1 ? ' entry' : ' entries'),
      e(g('in'), 'No income yet. Tap + to add.'),
    ) +
    (S.split
      ? acc(
          'xf',
          'Transfers',
          g('xf').length + (g('xf').length == 1 ? ' entry' : ' entries'),
          e(g('xf'), 'No transfers yet. Tap + and choose Transfer.'),
        )
      : '')
  );
}
function debts() {
  const g = (d) => S.debts.filter((x) => x.dir == d),
    ow = sum(g('lent'), left),
    oi = sum(g('borrowed'), left),
    ls = (d) =>
      g(d).length ? g(d).map(dc).join('') : '<p class="empty">No one here yet. Tap + to add.</p>',
    n = (d) => g(d).length + (g(d).length == 1 ? ' person' : ' people');
  return (
    hint() +
    `<div class="grid"><div class="card"><span class="lbl">Owed to me</span><div class="big sage" data-n="${ow}" data-s="cur">0</div></div><div class="card"><span class="lbl">I owe</span><div class="big clay" data-n="${oi}" data-s="cur">0</div></div></div>
${acc('lent', 'I lent', n('lent'), ls('lent'))}${acc('borrowed', 'I borrowed', n('borrowed'), ls('borrowed'))}`
  );
}
const dc = (x) => {
  const r = left(x),
    pc = Math.round((paid(x) / x.amt) * 100);
  return `<div class="sw" data-k="debt" data-id="${x.id}"><div class="bg"><i>Edit</i><i>Delete</i></div><div class="row dc"><div class="t"><b>${sh(x.who)}</b><em class="${x.dir == 'lent' ? 'sage' : 'clay'}">${r ? f(r) + ' left' : 'Settled'}</em></div><div class="bar"><i style="width:${pc}%"></i></div><div style="display:flex;justify-content:space-between;align-items:center"><small>${f(paid(x))} of ${f(x.amt)} · ${dl(x.d)}${validDay(x.due) ? ' / Due ' + x.due : ''}</small>${r ? `<button class="btn ghost" data-pay="${x.id}">${x.dir == 'lent' ? 'Got payment' : 'Pay'}</button>` : ''}</div><div class="hist">${x.paid.length ? x.paid.map((p) => `<p><span>${dl(p.d)}</span><span>${f(p.amt)}</span></p>`).join('') : '<p>No payments yet</p>'}</div></div></div>`;
};
function buy() {
  const o = S.buys.filter((b) => !b.done),
    d = S.buys.filter((b) => b.done);
  const r = (b) =>
    `<div class="sw" data-k="buy" data-id="${b.id}"><div class="bg"><i>Edit</i><i>Delete</i></div><div class="row" style="${b.done ? 'opacity:.6' : ''}"><div><b>${sh(b.name)}${b.exp ? '<span class="tag">In expenses</span>' : ''}</b><small>${b.done ? 'Paid ' + f(b.cost) : 'Estimated ' + f(b.est)}</small></div>${b.done ? '' : `<button class="btn" data-got="${b.id}">Bought</button>`}</div></div>`;
  return (
    hint() +
    `<div class="card" style="margin-bottom:14px"><span class="lbl">Estimated total</span><div class="big brass" data-n="${sum(o, (b) => b.est)}" data-s="cur">0</div><small class="lbl">${o.length} item${o.length == 1 ? '' : 's'} waiting</small></div>${o.length ? o.map(r).join('') : '<p class="empty">Your list is clear. Tap + to add something.</p>'}${d.length ? '<h2>Bought</h2>' + d.map(r).join('') : ''}`
  );
}
function render() {
  persist();
  const m = $('#main');
  m.dataset.tab = S.tab;
  m.innerHTML = [home, exp, debts, buy, settings, histv, notesv, insv, planView][S.tab]();
  syncHeader();
  requestAnimationFrame(() => {
    m.querySelectorAll('[data-n]').forEach((e) => cnt(e, +e.dataset.n, e.dataset.s));
  });
}
function cnt(e, to, s) {
  const fm = (n) => (s == '%' ? Math.round(n) + '%' : f(Math.round(n * 100) / 100));
  e.textContent = fm(to);
  if (e.dataset.fit) {
    e.style.fontSize = '';
    const bx =
      e.closest('.gauge,.dwrap').querySelector('svg').getBoundingClientRect().width * e.dataset.fit;
    let z = parseFloat(getComputedStyle(e).fontSize);
    while (e.offsetWidth > bx && z > 9) {
      z -= 0.5;
      e.style.fontSize = z + 'px';
    }
  } else if (e.clientWidth) {
    let z = parseFloat(getComputedStyle(e).fontSize);
    while (e.scrollWidth > e.clientWidth && z > 10) {
      z -= 0.5;
      e.style.fontSize = z + 'px';
    }
  }
}
function go(t) {
  S.tab = t;
  render();
  M.scrollTop = 0;
}
let tm, undo;
function toast(t, u) {
  $('#tt').textContent = t;
  $('#tu').style.display = u ? '' : 'none';
  undo = u;
  $('#toast').classList.add('on');
  clearTimeout(tm);
  tm = setTimeout(() => $('#toast').classList.remove('on'), u ? 5000 : 2000);
}
$('#tu').onclick = () => {
  if (undo) undo();
  undo = null;
  $('#toast').classList.remove('on');
  render();
};
const L = { tx: () => S.tx, debt: () => S.debts, buy: () => S.buys };
function del(k, i) {
  const a = L[k](),
    ix = a.findIndex((x) => x.id == i);
  if (ix < 0) return;
  const it = a.splice(ix, 1)[0];
  render();
  toast('Deleted', () => a.splice(ix, 0, it));
}
let C = null;
function open(o) {
  C = { ...o, a: o.amt ? String(o.amt) : '', tv: o.tv, sv: o.sv || (o.seg && o.seg[0]) };
  $('#sheet').classList.toggle('entry', !!o.dt);
  draw();
  $('#sheet').scrollTop = 0;
  $('#sheet').classList.add('on');
  $('#dim').classList.add('on');
}
function close() {
  for (const field of document.querySelectorAll('#sheet input[type=password]')) field.value = '';
  $('#sheet').classList.remove('on', 'entry');
  $('#dim').classList.remove('on');
  $('#sheet').style.transform = '';
  C = null;
}
function draw() {
  const o = C;
  if (o.cats && !o.cv) o.cv = o.sv == 'Income' ? 'Salary' : S.lc || 'Food';
  $('#sheet').innerHTML =
    `<div class="grab" id="grab"><i></i></div><h1 style="font-size:22px;text-align:center">${sh(o.title)}</h1>${o.seg ? `<div class="seg" style="margin-top:12px">${o.seg.map((s) => `<button data-sv="${s}" class="${o.sv == s ? 'on' : ''}">${s}</button>`).join('')}</div>` : ''}<div class="amt" id="amt" aria-live="polite">${f0(o.a)}</div><div class="err" id="err"></div>${o.ph ? `<input type="text" id="txt" placeholder="${o.ph}" value="${sh(o.text || '')}" maxlength="40">` : ''}${o.cats && o.sv != 'Transfer' ? `<select id="catS" aria-label="Category">${categoryOptions(o.sv == 'Income' ? 'in' : 'out', o.cv)}</select>` : ''}${o.tg ? `<div class="tg"><span>${o.tg}</span><div class="sx ${o.tv ? 'on' : ''}" id="sx"></div></div>` : ''}<div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '.', 0, '⌫'].map((k) => `<button data-key="${k}">${k}</button>`).join('')}</div><div class="sheet-actions"><button class="btn ghost" id="cancelSheet">Cancel</button><button class="btn" id="ok">${o.cta || 'Save'}</button></div>`;
}
const f0 = (a) => S.cur + (S.cur.length > 1 ? ' ' : '') + (a || '0');
function err(m) {
  $('#err').textContent = m;
  const e = $('#amt');
  e.classList.remove('shake');
  void e.offsetWidth;
  e.classList.add('shake');
}
function save() {
  if (C.z && C.a === '') return err('Enter a balance');
  const a = +C.a,
    t = $('#txt') ? $('#txt').value.trim() : '';
  if (!Number.isFinite(a) || a < 0 || Math.abs(a * 100 - Math.round(a * 100)) > 0.00001)
    return err('Use up to two decimal places');
  if (C.receiptLoading) return err('Wait for the receipt to finish loading');
  if (!(a > 0) && !C.z) return err('Enter an amount above zero');
  if (C.req && !t) return err(C.req);
  const r = C.ok(a, t, C.sv, C.tv, C.cv);
  if (typeof r == 'string') return err(r);
  close();
  render();
}
$('#sheet').addEventListener('click', (e) => {
  const k = e.target.closest('[data-key]'),
    s = e.target.closest('[data-sv]');
  if (k) {
    const v = k.dataset.key;
    let a = C.a;
    if (v == '⌫') a = a.slice(0, -1);
    else if (v == '.') {
      if (!a.includes('.')) a = (a || '0') + '.';
    } else if ((a.split('.')[1] || '').length < 2 && a.length < 9 && !(a == '0')) a += v;
    else if (a == '0') a = v;
    if (/\.\d{3}/.test(a)) return;
    C.a = a;
    $('#amt').textContent = f0(a);
    $('#err').textContent = '';
  } else if (s) {
    if ($('#txt')) C.text = $('#txt').value;
    if (C.sv !== s.dataset.sv) C.cv = '';
    C.sv = s.dataset.sv;
    draw();
  } else if (e.target.id == 'sx') {
    C.tv = !C.tv;
    e.target.classList.toggle('on', C.tv);
  } else if (e.target.id == 'cancelSheet') close();
  else if (e.target.id == 'ok') save();
});
$('#dim').onclick = close;
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('#sheet').classList.contains('on')) close();
});
$('#sheet').addEventListener('change', (e) => {
  if (e.target.id == 'catS') C.cv = e.target.value;
});
let gy = null;
$('#sheet').addEventListener('pointerdown', (e) => {
  if (e.target.closest('#grab')) {
    gy = e.clientY;
    $('#sheet').style.transition = 'none';
    e.target.setPointerCapture(e.pointerId);
  }
});
$('#sheet').addEventListener('pointermove', (e) => {
  if (gy != null) $('#sheet').style.transform = `translateY(${Math.max(0, e.clientY - gy)}px)`;
});
$('#sheet').addEventListener('pointerup', (e) => {
  if (gy == null) return;
  const d = e.clientY - gy;
  gy = null;
  $('#sheet').style.transition = '';
  if (d > 90) close();
  else $('#sheet').style.transform = '';
});
function edit(k, i) {
  const x = L[k]().find((z) => z.id == i);
  if (!x) return;
  if (x.type == 'adj' || x.type == 'xf')
    return toast(x.type == 'xf' ? 'Transfers can only be deleted' : 'Adjustments can only be deleted');
  if (k == 'tx') editEntry(x);
  if (k == 'debt')
    open({
      title: 'Edit ' + x.who,
      amt: x.amt,
      text: x.who,
      ph: 'Who?',
      req: 'Add a name',
      due: 1,
      dueDate: x.due,
      cta: 'Save changes',
      ok: (a, t) => {
        if (a < paid(x)) return 'Can’t be less than the ' + f(paid(x)) + ' already paid';
        x.amt = a;
        x.who = t;
        x.due = C.dueDate;
        toast('Updated');
      },
    });
  if (k == 'buy')
    open({
      title: 'Edit item',
      amt: x.done ? x.cost : x.est,
      text: x.name,
      ph: 'Item name',
      req: 'Add a name',
      cta: 'Save changes',
      ok: (a, t) => {
        x.name = t;
        x.done ? (x.cost = a) : (x.est = a);
        toast('Updated');
      },
    });
}
function addNew() {
  if (S.tab != 2 && S.tab != 3)
    open({
      title: 'New entry',
      seg: ENTRY_SEG(),
      ph: 'What for? (optional)',
      cats: 1,
      dt: 1,
      receipt: 1,
      acc: 1,
      ok: (a, t, s, tv, cv) => newEntry(a, t, s, cv),
    });
  if (S.tab == 2)
    open({
      title: 'New debt',
      seg: ['I lent', 'I borrowed'],
      ph: 'Who?',
      req: 'Add a name',
      due: 1,
      acc: 1,
      ok: (a, t, s) => {
        const l = s == 'I lent',
          k = l ? 'lent' : 'borrowed';
        S.debts.unshift({
          id: id(),
          dir: k,
          who: t,
          amt: a,
          paid: [],
          d: Date.now(),
          due: C.dueDate,
          acc: accOf(),
        });
        S.open[k] = 1;
        toast(l ? 'Balance reduced by ' + f(a) : 'Balance increased by ' + f(a));
      },
    });
  if (S.tab == 3)
    open({
      title: 'Add to buy list',
      ph: 'What do you want to buy?',
      req: 'Add an item name',
      cta: 'Add item',
      ok: (a, t) => {
        S.buys.push({ id: id(), name: t, est: a, done: 0 });
        toast('Added to list');
      },
    });
}
$('#main').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (e.target.closest('[data-acc]')) {
    const a = e.target.closest('[data-acc]');
    S.open[a.dataset.acc] ^= 1;
    a.classList.toggle('on');
    a.nextElementSibling.classList.toggle('on');
  } else if (b && b.dataset.hint !== undefined) {
    S.hint = 0;
    render();
  } else if (b && b.dataset.seg) {
    S.seg = b.dataset.seg;
    render();
  } else if (b && b.dataset.pay) {
    const x = S.debts.find((z) => z.id == b.dataset.pay),
      l = x.dir == 'lent';
    open({
      title: l ? x.who + ' paid you' : 'Pay ' + x.who,
      ph: 'Note (optional)',
      cta: 'Record payment',
      acc: 1,
      al: l ? 'Received in' : 'Paid from',
      ok: (a) => {
        if (a > left(x)) return 'Only ' + f(left(x)) + ' left to settle';
        x.paid.push({ amt: a, d: Date.now(), acc: accOf() });
        toast(l ? 'Balance up ' + f(a) : 'Balance down ' + f(a));
      },
    });
  } else if (b && b.dataset.got) {
    const x = S.buys.find((z) => z.id == b.dataset.got);
    open({
      title: 'How much did it cost?',
      amt: x.est,
      tg: 'Also add to expenses',
      tv: true,
      cta: 'Mark as bought',
      acc: 1,
      al: 'Paid from',
      ok: (a, t, s, tv) => {
        x.done = 1;
        x.cost = a;
        if (tv) {
          x.exp = 1;
          S.tx.unshift({ id: id(), type: 'out', amt: a, note: x.name, d: Date.now(), acc: accOf() });
        }
        toast(tv ? 'Bought and added to expenses' : 'Marked as bought');
      },
    });
  }
});
let w = null;
const M = $('#main');
M.addEventListener('pointerdown', (e) => {
  const r = e.target.closest('.row');
  if (!r || r.classList.contains('mini') || e.target.closest('button')) return;
  w = { r, x: e.clientX, dx: 0 };
  r.style.transition = 'none';
});
M.addEventListener('pointermove', (e) => {
  if (!w) return;
  w.dx = e.clientX - w.x;
  if (Math.abs(w.dx) > 8) {
    w.r.setPointerCapture(e.pointerId);
    w.r.style.transform = `translateX(${w.dx}px)`;
    w.r.parentNode.dataset.d = w.dx > 0 ? 'r' : 'l';
  }
});
function endw(c) {
  if (!w) return;
  const { r, dx } = w,
    p = r.parentNode;
  w = null;
  r.style.transition = '';
  r.style.transform = '';
  setTimeout(() => delete p.dataset.d, 250);
  if (c) return;
  if (Math.abs(dx) < 8) {
    if (p.dataset.k == 'debt') p.classList.toggle('open');
  } else if (dx > 90) edit(p.dataset.k, p.dataset.id);
  else if (dx < -90) del(p.dataset.k, p.dataset.id);
}
M.addEventListener('pointerup', () => endw());
M.addEventListener('pointercancel', () => endw(1));
M.addEventListener('change', (e) => {
  if (e.target.id == 'moS') {
    S.mo = +e.target.value;
    render();
    return;
  }
  if (e.target.id == 'curS') {
    const v = e.target.value,
      c = $('#curC');
    if (v == '__c') {
      c.style.display = '';
      c.focus();
    } else {
      c.style.display = 'none';
      S.cur = v;
      persist();
      toast('Currency set to ' + v);
    }
  }
  if (e.target.id == 'stS') {
    S.start = +e.target.value;
    persist();
    $('#pv').textContent = pvt();
    toast('Your month starts on day ' + S.start);
  }
});
M.addEventListener('input', (e) => {
  if (e.target.id == 'nmI') {
    S.name = e.target.value.trim();
    persist();
  }
  if (e.target.id == 'curC') {
    const v = e.target.value.trim();
    if (v) S.cur = cl(v);
  }
});
M.addEventListener('scroll', () => $('#hd').classList.toggle('sm', M.scrollTop > 24));
function compact() {
  let c = per()[0];
  for (let i = 0; i < 11; i++) c = per(new Date(c - 1))[0];
  const archived = (t) => t.d < c && !t.receipt && !t.split?.length;
  const old = S.tx.filter(archived);
  if (!old.length) return;
  old.forEach((t) => {
    const k = per(new Date(t.d))[0],
      h = (S.hist[k] = S.hist[k] || { i: 0, o: 0 });
    if (t.type == 'in') h.i += t.amt;
    else if (t.type == 'out') h.o += t.amt;
    S.base += txv(t);
    S.sb += bk1(t);
  });
  S.tx = S.tx.filter((t) => !archived(t));
}
function chk() {
  const c = per()[0],
    p = per(new Date(c - 1))[0];
  if (S.closed.includes(p) || !S.tx.some((t) => t.d < c)) return;
  const e = r2(balAt(c - 1));
  open({
    title: 'Last month ended. Recorded balance: ' + f(e) + '. What was your closing balance?',
    amt: e > 0 ? e : '',
    z: true,
    cta: 'Confirm',
    ok: (a) => {
      const d = Math.round((a - e) * 100) / 100;
      if (d)
        S.tx.unshift({ id: id(), type: 'adj', amt: d, note: 'Balance adjustment', d: per()[0] - 1 });
      S.closed.push(p);
      toast(
        d
          ? d > 0
            ? 'You have ' + f(d) + ' more than recorded'
            : 'You have ' + f(-d) + ' less than recorded'
          : 'Matches your records',
      );
    },
  });
}
function histv() {
  const cs = per()[0],
    m = {};
  S.tx.forEach((t) => {
    const k = per(new Date(t.d))[0];
    if (k < cs) (m[k] = m[k] || { l: [] }).l.push(t);
  });
  Object.keys(S.hist).forEach((k) => {
    if (+k < cs) m[k] = m[k] || { l: [] };
  });
  const o = { day: 'numeric', month: 'short' };
  const ks = Object.keys(m)
    .map(Number)
    .sort((a, b) => b - a);
  return ks.length
    ? ks
        .map((k) => {
          const x = m[k],
            h = S.hist[k] || { i: 0, o: 0 },
            i =
              sum(
                x.l.filter((t) => t.type == 'in'),
                (t) => t.amt,
              ) + h.i,
            u =
              sum(
                x.l.filter((t) => t.type == 'out'),
                (t) => t.amt,
              ) + h.o,
            r = per(new Date(k));
          return acc(
            'h' + k,
            r[2].toLocaleDateString('en', o) +
              ' – ' +
              r[3].toLocaleDateString('en', { ...o, year: 'numeric' }),
            '+' + f(i) + ' · −' + f(u),
            `<div class="card" style="margin-bottom:8px"><span class="lbl">Left over</span><div class="serif" style="font-size:22px">${f(i - u)}</div></div>` +
              (x.l.length
                ? x.l
                    .sort((a, b) => b.d - a.d)
                    .map(txRow)
                    .join('')
                : '<p class="empty">Older than 12 months: totals only.</p>'),
          );
        })
        .join('')
    : '<p class="empty">Past months will show here.</p>';
}
M.addEventListener('click', (e) => {
  const rb = e.target.closest('[data-rs]');
  if (rb) {
    const k = rb.dataset.rs;
    cfm(
      k == 'all' ? 'Reset everything?' : 'Reset ' + RS[k][0].toLowerCase() + '?',
      k == 'all'
        ? 'All spending, income, debts, your to-buy list and balances will be deleted.'
        : RS[k][1],
      () => doReset(k),
      k == 'all' ? 'Delete everything' : 'Reset',
    );
  }
  if (e.target.id == 'bk') saveBackup();
  if (e.target.id == 'rs') $('#rf').click();
});

S.tx.forEach((t) => {
  if (t.type == 'adj' && t.d >= per()[0]) t.d = per()[0] - 1;
});
