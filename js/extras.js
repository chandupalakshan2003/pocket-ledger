/* Pocket Ledger v1.4 – Notes & reminders, Insights. Loaded after money.js, before ui.js. */
TT.push('Notes', 'Insights');

/* =================== NOTES =================== */
const eod = () => new Date().setHours(23, 59, 59, 999);
const dueN = () => S.notes.filter((x) => !x.done && x.due && x.due <= eod());
L.note = () => S.notes;
function dueText(x) {
  const t0 = new Date().setHours(0, 0, 0, 0),
    d0 = new Date(x.due).setHours(0, 0, 0, 0),
    n = Math.round((d0 - t0) / D);
  if (n < 0)
    return {
      t: 'Overdue · ' + new Date(x.due).toLocaleDateString('en', { day: 'numeric', month: 'short' }),
      late: 1,
    };
  if (n == 0) return { t: 'Due today', late: 1 };
  if (n == 1) return { t: 'Tomorrow' };
  return {
    t: new Date(x.due).toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short' }),
  };
}
const noteRow = (x) => {
  const d = x.due && !x.done ? dueText(x) : null;
  return (
    '<div class="sw" data-k="note" data-id="' +
    x.id +
    '"><div class="bg"><i>Edit</i><i>Delete</i></div><div class="row nt' +
    (x.done ? ' dn' : '') +
    '">' +
    '<button class="ck' +
    (x.done ? ' on' : '') +
    '" data-nd="' +
    x.id +
    '" aria-label="' +
    (x.done ? 'Mark as not done' : 'Mark as done') +
    '"></button>' +
    '<div><b>' +
    sh(x.t) +
    '</b>' +
    (d ? '<small class="' + (d.late ? 'clay' : '') + '">' + d.t + '</small>' : '') +
    '</div></div></div>'
  );
};
function notesv() {
  const o = S.notes
      .filter((x) => !x.done)
      .sort((a, b) => (a.due || 9e15) - (b.due || 9e15) || b.c - a.c),
    dn = S.notes
      .filter((x) => x.done)
      .sort((a, b) => b.c - a.c)
      .slice(0, 15);
  return (
    hint() +
    '<div class="grid"><div class="card"><span class="lbl">Open notes</span><div class="big">' +
    o.length +
    '</div></div><div class="card"><span class="lbl">Due now</span><div class="big ' +
    (dueN().length ? 'clay' : '') +
    '">' +
    dueN().length +
    '</div></div></div>' +
    (o.length
      ? o.map(noteRow).join('')
      : '<p class="empty">No notes yet. Tap + to jot something down or set a reminder.</p>') +
    (dn.length
      ? '<h2>Done</h2>' +
        dn.map(noteRow).join('') +
        '<button class="btn ghost" id="ncl" style="margin-top:8px">Clear done notes</button>'
      : '')
  );
}
function openNote(x) {
  $('#sheet').innerHTML =
    '<div class="grab" id="grab"><i></i></div><h1 style="font-size:22px;text-align:center">' +
    (x ? 'Edit note' : 'New note') +
    '</h1>' +
    '<textarea id="ntT" maxlength="200" rows="3" placeholder="e.g. Pay the electricity bill">' +
    sh(x ? x.t : '') +
    '</textarea>' +
    '<div class="sl">Remind me on (optional)</div><input type="date" id="ntD" value="' +
    (x && x.due ? ymd(x.due) : '') +
    '" min="' +
    ymd(Date.now()) +
    '">' +
    '<div class="err" id="err" style="min-height:18px"></div><button class="btn" id="ntS">Save</button>' +
    (x && x.due
      ? '<button class="btn ghost" id="ntC" style="margin-top:8px">Remove reminder</button>'
      : '');
  $('#sheet').dataset.nid = x ? x.id : '';
  $('#sheet').classList.add('on');
  $('#dim').classList.add('on');
}
$('#sheet').addEventListener('click', (e) => {
  const sid = $('#sheet').dataset.nid;
  if (e.target.id == 'ntS') {
    const t = $('#ntT').value.trim(),
      v = $('#ntD').value;
    if (!t) {
      $('#err').textContent = 'Write something first';
      return;
    }
    const p = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split('-').map(Number) : null,
      due = p ? new Date(p[0], p[1] - 1, p[2], 9).getTime() : 0;
    if (sid) {
      const x = S.notes.find((z) => z.id == sid);
      if (x) {
        x.t = t;
        x.due = due;
      }
    } else S.notes.unshift({ id: id(), t: t, due: due, done: 0, c: Date.now() });
    close();
    $('#sheet').dataset.nid = '';
    render();
    toast(sid ? 'Note updated' : 'Note saved');
  } else if (e.target.id == 'ntC') {
    const x = S.notes.find((z) => z.id == sid);
    if (x) x.due = 0;
    close();
    $('#sheet').dataset.nid = '';
    render();
    toast('Reminder removed');
  }
});
const _edit = edit;
edit = function (k, i) {
  if (k == 'note') {
    const x = S.notes.find((z) => z.id == i);
    if (x) openNote(x);
    return;
  }
  _edit(k, i);
};
const _add = addNew;
addNew = function () {
  if (S.tab == 6) return openNote();
  _add();
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.nd) {
    const x = S.notes.find((z) => z.id == b.dataset.nd);
    if (x) {
      x.done = x.done ? 0 : 1;
      persist();
      render();
    }
  } else if (b.id == 'ncl') {
    S.notes = S.notes.filter((x) => !x.done);
    persist();
    render();
  }
});

/* =================== INSIGHTS =================== */
const WD = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
const pc = (a, b) => (b ? Math.round(((a - b) / b) * 100) : 0);
function catMap(l) {
  const m = Object.create(null);
  l.forEach((t) => {
    const k = ck(t);
    m[k] = (m[k] || 0) + t.amt;
  });
  return m;
}
function insv() {
  const [a, b] = per(),
    now = Date.now(),
    days = 1 + Math.round((new Date(now).setHours(0, 0, 0, 0) - a) / D),
    tot = Math.round((b + 1 - a) / D);
  const cur = inO(0).filter((t) => t.type == 'out'),
    prv = inO(1).filter((t) => t.type == 'out'),
    lastA = perO(1)[0];
  const card = (t, s, h) =>
    '<div class="card ic"><div class="ovh"><b>' +
    t +
    '</b><small class="lbl">' +
    s +
    '</small></div>' +
    h +
    '</div>';
  if (!cur.length && !prv.length)
    return '<div class="card"><b>No insights yet</b><p class="lbl" style="margin-top:6px">Add a few expenses and this page will show your spending pace, trends and habits. Everything is calculated on your phone.</p></div>';
  const sp = sum(cur, (t) => t.amt),
    prvSame = prv.filter((t) => t.d < new Date(lastA).setDate(new Date(lastA).getDate() + days)),
    sameP = sum(prvSame, (t) => t.amt);
  const avg = sp / days,
    proj = avg * tot;
  const C0 = catMap(cur),
    C1 = catMap(prvSame),
    keys = Object.keys(C0).sort((x, y) => C0[y] - C0[x]);
  /* headline */
  const dv = sameP ? pc(sp, sameP) : null;
  let h =
    '<div class="card ihd"><span class="lbl">Spent this month</span><div class="big clay">' +
    f(sp) +
    '</div>' +
    '<div class="ihs"><span><i>Daily average</i><b>' +
    f(r2(avg)) +
    '</b></span><span><i>Forecast</i><b>' +
    f(r2(proj)) +
    '</b></span>' +
    '<span><i>vs last month</i><b class="' +
    (dv == null ? '' : dv > 0 ? 'clay' : 'sage') +
    '">' +
    (dv == null ? 'n/a' : (dv > 0 ? '+' : '') + dv + '%') +
    '</b></span></div></div>';
  /* daily chart */
  const bd = Array(tot).fill(0);
  cur.forEach((t) => {
    bd[Math.min(tot - 1, Math.max(0, Math.round((new Date(t.d).setHours(0, 0, 0, 0) - a) / D)))] +=
      t.amt;
  });
  const mx = Math.max(...bd, avg, 1),
    W = 300,
    H = 96,
    bw = W / tot,
    ty = Math.min(days - 1, tot - 1);
  let sv = '<svg viewBox="0 0 300 118" class="isv" role="img" aria-label="Daily spending">';
  bd.forEach((v, i) => {
    const hh = (v / mx) * H;
    if (v > 0)
      sv +=
        '<rect class="' +
        (i == ty ? 'ibt' : 'ib') +
        '" x="' +
        (i * bw + 1).toFixed(1) +
        '" y="' +
        (H - hh).toFixed(1) +
        '" width="' +
        Math.max(bw - 2, 1).toFixed(1) +
        '" height="' +
        hh.toFixed(1) +
        '" rx="2"/>';
  });
  sv +=
    '<line class="ial" x1="0" x2="300" y1="' +
    (H - (avg / mx) * H).toFixed(1) +
    '" y2="' +
    (H - (avg / mx) * H).toFixed(1) +
    '"/><line class="iax" x1="0" x2="300" y1="' +
    H +
    '" y2="' +
    H +
    '"/>' +
    '<text class="itx" x="0" y="112">' +
    new Date(a).getDate() +
    ' ' +
    new Date(a).toLocaleDateString('en', { month: 'short' }) +
    '</text><text class="itx" x="300" y="112" text-anchor="end">' +
    new Date(b).getDate() +
    ' ' +
    new Date(b).toLocaleDateString('en', { month: 'short' }) +
    '</text></svg>';
  let trends = card('Daily spending', 'Dashed line shows the average', sv);
  /* categories vs last month */
  const mxc = Math.max(...keys.map((k) => Math.max(C0[k], C1[k] || 0)), 1);
  if (keys.length)
    h += card(
      'Categories',
      'vs same point last month',
      '<div class="icl">' +
        keys
          .map(
            (k) =>
              '<div class="icr"><div class="icn"><span><i style="background:' +
              cc(k) +
              '"></i>' +
              sh(k) +
              '</span><b>' +
              f(C0[k]) +
              '</b></div><div class="ibr"><i style="width:' +
              ((C0[k] / mxc) * 100).toFixed(1) +
              '%;background:' +
              cc(k) +
              '"></i></div><div class="ibr p"><i style="width:' +
              (((C1[k] || 0) / mxc) * 100).toFixed(1) +
              '%"></i></div></div>',
          )
          .join('') +
        '</div><p class="lbl" style="margin-top:8px">Thick bar: this month. Thin bar: last month.</p>',
    );
  /* 6 months */
  const ms = [5, 4, 3, 2, 1, 0].map((o) => ({
    l: perO(o)[2].toLocaleDateString('en', { month: 'short' }),
    i: totO('in', o),
    o: totO('out', o),
  }));
  const mm = Math.max(...ms.map((m) => Math.max(m.i, m.o)), 1);
  let tv = '<svg viewBox="0 0 300 130" class="isv" role="img" aria-label="Last six months">';
  ms.forEach((m, k) => {
    const x = k * 50 + 6,
      h1 = (m.i / mm) * 96,
      h2 = (m.o / mm) * 96;
    tv +=
      '<rect class="ig" x="' +
      x +
      '" y="' +
      (100 - h1).toFixed(1) +
      '" width="18" height="' +
      h1.toFixed(1) +
      '" rx="3"/><rect class="ic2" x="' +
      (x + 20) +
      '" y="' +
      (100 - h2).toFixed(1) +
      '" width="18" height="' +
      h2.toFixed(1) +
      '" rx="3"/><text class="itx" x="' +
      (x + 19) +
      '" y="118" text-anchor="middle">' +
      m.l +
      '</text>';
  });
  tv +=
    '<line class="iax" x1="0" x2="300" y1="100" y2="100"/></svg><div class="ilg"><span><i class="g"></i>Income</span><span><i class="c"></i>Spent</span></div>';
  trends += card('Last 6 months', 'Income and spending', tv);
  /* weekdays */
  const wl = [...cur, ...prv, ...inO(2).filter((t) => t.type == 'out')];
  const wd = Array(7).fill(0);
  wl.forEach((t) => {
    wd[new Date(t.d).getDay()] += t.amt;
  });
  const weeks = wl.length
    ? Math.max(1, Math.round((now - wl.reduce((first, t) => Math.min(first, t.d), now)) / D / 7))
    : 1;
  const wavg = wd.map((amount) => amount / weeks);
  if (wl.length >= 10) {
    const wm = Math.max(...wavg, 1);
    trends += card(
      'Weekday pattern',
      'Average spending per day',
      '<div class="iwd">' +
        [1, 2, 3, 4, 5, 6, 0]
          .map(
            (i) =>
              '<div><i style="height:' +
              Math.max(4, (wavg[i] / wm) * 70).toFixed(0) +
              'px"></i><span>' +
              WD[i].slice(0, 3) +
              '</span></div>',
          )
          .join('') +
        '</div>',
    );
  }
  /* bank vs cash */
  if (S.split && sp > 0) {
    const bsp = sum(
        cur.filter((t) => t.acc == 'b'),
        (t) => t.amt,
      ),
      bp = Math.round((bsp / sp) * 100);
    trends += card(
      'Paid from',
      'This month',
      '<div class="ibr" style="height:12px"><i style="width:' +
        bp +
        '%;background:var(--brass)"></i></div><div class="icn" style="margin-top:8px"><span>Bank ' +
        bp +
        '%</span><b>Cash ' +
        (100 - bp) +
        '%</b></div>',
    );
  }
  return (
    h +
    '<details class="card insight-details"><summary>Spending trends</summary>' +
    trends +
    '</details>'
  );
}
