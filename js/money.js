/* Pocket Ledger v1.3 – Bank + Cash accounts, transfers, entry dates, spending grouped by day.
   Loaded after app.js, before ui.js / safe.js. */

/* ---------- dates ---------- */
const ymd = (t) => {
  const d = new Date(t);
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  );
};
function minD() {
  let c = per()[0];
  for (let i = 0; i < 11; i++) c = per(new Date(c - 1))[0];
  return c;
} // oldest day we keep in detail
function dateFrom(v, old) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v || '')) return old || Date.now();
  if (old && ymd(old) == v) return old; // date untouched → keep exact time
  if (v == ymd(Date.now())) return Date.now();
  const p = v.split('-').map(Number),
    t = new Date(p[0], p[1] - 1, p[2], 12).getTime();
  return Math.max(Math.min(t, Date.now()), minD());
}
const dayLabel = (k) => {
  const l = dl(k);
  return l == 'Today' || l == 'Yesterday'
    ? l
    : new Date(k).toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short' });
};

/* ---------- accounts ---------- */
// Cash is never stored: it is "everything minus bank". Only the bank side is tracked.
const xfv = (t) => (t.to == 'b' ? t.amt : -t.amt); // transfer effect on bank
const bk1 = (t) => (t.type == 'xf' ? xfv(t) : t.acc == 'b' ? txv(t) : 0); // one entry's effect on bank
const bankAt = (e) =>
  S.sb +
  sum(
    S.tx.filter((t) => t.d <= e),
    bk1,
  ) +
  sum(
    flows().filter((q) => q.d <= e && q.a == 'b'),
    (q) => q.v,
  );
const bank = () => bankAt(Infinity);
const r2 = (n) => Math.round(n * 100) / 100;
const accOf = () => {
  if (S.split && C && C.av) {
    S.la = C.av;
    return C.av == 'Bank' ? 'b' : 'c';
  }
};
const atg = (t) => (S.split && t.acc && t.type != 'xf' ? ' · ' + (t.acc == 'b' ? 'Bank' : 'Cash') : '');
function bcs(q, total) {
  if (!S.split) return '';
  const b = q ? bankAt(perO(q)[1]) : bank();
  return (
    '<div class="bcs"><span><i>Bank</i><b>' +
    f(r2(b)) +
    '</b></span><span><i>Cash</i><b>' +
    f(r2(total - b)) +
    '</b></span></div>'
  );
}

/* ---------- spending grouped by day ---------- */
function spentView(list) {
  const vw =
    '<div class="seg" style="margin:4px 0 10px"><button data-vw="1" class="' +
    (S.byday ? 'on' : '') +
    '">By day</button><button data-vw="0" class="' +
    (S.byday ? '' : 'on') +
    '">All together</button></div>';
  if (!list.length) return vw + '<p class="empty">No spending yet this month.</p>';
  if (!S.byday) return vw + list.map(txRow).join('');
  const m = new Map();
  list.forEach((t) => {
    const k = new Date(t.d).setHours(0, 0, 0, 0);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(t);
  });
  return (
    vw +
    [...m.keys()]
      .sort((a, b) => b - a)
      .map((k) => {
        const l = m.get(k),
          key = 'd' + k;
        if (S.open[key] === undefined) S.open[key] = dl(k) == 'Today' ? 1 : 0;
        return acc(
          key,
          dayLabel(k),
          l.length + (l.length == 1 ? ' entry · ' : ' entries · ') + f(sum(l, (t) => t.amt)),
          l.map(txRow).join(''),
        );
      })
      .join('')
  );
}

/* ---------- entry sheet extras: account chooser + date ---------- */
const alab = (o) =>
  o.al ||
  { Expense: 'Paid from', Income: 'Received in', 'I lent': 'Paid from', 'I borrowed': 'Received in' }[
    o.sv
  ] ||
  'Account';
const _draw = draw;
draw = function () {
  _draw();
  const o = C,
    p = document.querySelector('#sheet .pad');
  if (!o || !p) return;
  let h = '';
  if (S.split && o.acc) {
    if (o.sv == 'Transfer') {
      if (!o.xv) o.xv = 'bc';
      h +=
        '<div class="sl">Move money</div><div class="seg"><button data-xv="bc" class="' +
        (o.xv == 'bc' ? 'on' : '') +
        '">Bank → Cash</button><button data-xv="cb" class="' +
        (o.xv == 'cb' ? 'on' : '') +
        '">Cash → Bank</button></div>';
    } else {
      if (!o.av) o.av = S.la || 'Cash';
      h +=
        '<div class="sl">' +
        sh(alab(o)) +
        '</div><div class="seg"><button data-av="Bank" class="' +
        (o.av == 'Bank' ? 'on' : '') +
        '">Bank</button><button data-av="Cash" class="' +
        (o.av == 'Cash' ? 'on' : '') +
        '">Cash</button></div>';
    }
  }
  if (o.dt && o.sv != 'Transfer') {
    if (!o.dv) o.dv = ymd(Date.now());
    h +=
      '<input type="date" id="dtI" aria-label="Entry date" value="' +
      sh(o.dv) +
      '" min="' +
      ymd(minD()) +
      '" max="' +
      ymd(Date.now()) +
      '">';
  }
  if (h) p.insertAdjacentHTML('beforebegin', '<div class="xtra">' + h + '</div>');
};
$('#sheet').addEventListener('click', (e) => {
  const a = e.target.closest('[data-av],[data-xv]');
  if (!a || !C) return;
  if ($('#txt')) C.text = $('#txt').value;
  if (a.dataset.av) C.av = a.dataset.av;
  else C.xv = a.dataset.xv;
  draw();
});
$('#sheet').addEventListener('change', (e) => {
  if (e.target.id == 'dtI' && C) C.dv = e.target.value;
});

/* ---------- adding / editing entries ---------- */
const ENTRY_SEG = () => (S.split ? ['Expense', 'Income', 'Transfer'] : ['Expense', 'Income']);
function newEntry(a, t, s, cv) {
  S.mo = 0;
  if (s == 'Transfer') {
    const wd = (C.xv || 'bc') == 'bc';
    if (wd && a > bank() + 0.004) return 'Only ' + f(r2(bank())) + ' in your bank';
    if (!wd && a > bal() - bank() + 0.004) return 'Only ' + f(r2(bal() - bank())) + ' in cash';
    S.tx.unshift({
      id: id(),
      type: 'xf',
      amt: a,
      to: wd ? 'c' : 'b',
      note: t || (wd ? 'Bank → Cash' : 'Cash → Bank'),
      d: Date.now(),
    });
    toast('Transfer saved');
    return;
  }
  const e = { id: id(), type: s == 'Income' ? 'in' : 'out', amt: a, note: t, d: dateFrom(C.dv) };
  e.cat = cv;
  if (s != 'Income') S.lc = cv;
  if (C.receiptData) e.receipt = C.receiptData;
  const ac = accOf();
  if (ac) {
    e.acc = ac;
    S.la = C.av;
  }
  S.tx.unshift(e);
  toast(budgetAlert(e) || s + ' added');
}
function editEntry(x) {
  open({
    title: 'Edit entry',
    seg: ['Expense', 'Income'],
    sv: x.type == 'in' ? 'Income' : 'Expense',
    amt: x.amt,
    text: x.note,
    ph: 'What for? (optional)',
    cats: 1,
    cv: x.cat || 'Other',
    cta: 'Save changes',
    dt: 1,
    dv: ymd(x.d),
    receipt: 1,
    receiptData: x.receipt,
    acc: 1,
    av: x.acc == 'b' ? 'Bank' : 'Cash',
    ok: (a, t, s, tv, cv) => {
      x.amt = a;
      x.note = t;
      x.type = s == 'Income' ? 'in' : 'out';
      x.cat = cv;
      if (C.receiptData) x.receipt = C.receiptData;
      else delete x.receipt;
      x.d = dateFrom(C.dv, x.d);
      const ac = accOf();
      if (ac) x.acc = ac;
      toast(budgetAlert(x) || 'Entry updated');
    },
  });
}

/* ---------- switching between All in one and Bank + Cash ---------- */
function askBank() {
  const t = bal();
  open({
    title:
      'You have ' +
      f(r2(t)) +
      ' in total. How much of it is in your bank account? The rest counts as cash.',
    amt: '',
    cta: 'Start',
    z: 1,
    ok: (a) => {
      if (C.a === '') return 'Enter your bank amount (0 if none)';
      if (a > Math.max(t, 0) + 0.004) return 'That’s more than your total of ' + f(r2(t));
      S.sb = r2(
        a -
          sum(S.tx, bk1) -
          sum(
            flows().filter((q) => q.a == 'b'),
            (q) => q.v,
          ),
      );
      S.split = 1;
      toast('Bank ' + f(r2(a)) + ' · Cash ' + f(r2(t - a)));
    },
  });
}
function xm() {
  const o = (on, t, d, i) =>
    '<button class="opt' +
    (on ? ' on' : '') +
    '" id="' +
    i +
    '"><b>' +
    t +
    '</b><small>' +
    d +
    '</small></button>';
  return (
    '<div class="card" style="margin-top:12px"><span class="lbl">Money accounts</span><div class="opts">' +
    o(!S.split, 'All in one', 'One total for all your money. Simple.', 'acM') +
    o(
      S.split,
      'Bank + Cash',
      'Track what’s in the bank and what’s in your hand. You pick one for each entry.',
      'acS',
    ) +
    '</div>' +
    (S.split
      ? '<p class="lbl" style="margin-top:8px">Bank ' +
        f(r2(bank())) +
        ' · Cash ' +
        f(r2(bal() - bank())) +
        '</p>'
      : '') +
    '</div>'
  );
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.id == 'acM' && S.split) {
    S.split = 0;
    persist();
    toast('Merged. Your total is unchanged');
    render();
  } else if (t.id == 'acS' && !S.split) askBank();
  else if (t.dataset.vw !== undefined) {
    S.byday = +t.dataset.vw;
    persist();
    render();
  }
});

/* ---------- month-end check, per account ---------- */
const _chk = chk;
chk = function () {
  if (!S.split) return _chk();
  const c = per()[0],
    p = per(new Date(c - 1))[0];
  if (S.closed.includes(p) || !S.tx.some((t) => t.d < c)) return;
  const eb = r2(bankAt(c - 1)),
    ec = r2(balAt(c - 1) - eb);
  open({
    title: 'Last month ended. Bank recorded: ' + f(eb) + '. What was the closing bank balance?',
    amt: eb > 0 ? eb : '',
    cta: 'Next',
    z: 1,
    ok: (a) => {
      if (C.a === '') return 'Enter your bank amount (0 if none)';
      const d = r2(a - eb);
      setTimeout(
        () =>
          open({
            title: 'Cash recorded: ' + f(ec) + '. What was the closing cash balance?',
            amt: ec > 0 ? ec : '',
            cta: 'Confirm',
            z: 1,
            ok: (a2) => {
              if (C.a === '') return 'Enter your cash amount (0 if none)';
              const d2 = r2(a2 - ec);
              if (d)
                S.tx.unshift({
                  id: id(),
                  type: 'adj',
                  amt: d,
                  note: 'Bank adjustment',
                  acc: 'b',
                  d: per()[0] - 1,
                });
              if (d2)
                S.tx.unshift({
                  id: id(),
                  type: 'adj',
                  amt: d2,
                  note: 'Cash adjustment',
                  acc: 'c',
                  d: per()[0] - 1,
                });
              S.closed.push(p);
              toast('Balances updated');
            },
          }),
        380,
      );
    },
  });
};
