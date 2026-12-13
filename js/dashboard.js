// Navigation and period views. All amounts come from the existing ledger.
TT[8] = 'Plan';
const menu = [
  [0, 'Home', IC[0]],
  [1, 'Activity', 'M3 12h4l3-8 4 16 3-8h4'],
  [7, 'Insights', 'M4 19V9m6 10V4m6 15v-6m5 7H3'],
  [8, 'Plan', 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-12 5 3 3 5-5'],
];
const plus =
  '<button id="fab" aria-label="Add entry"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg><span>Add entry</span></button>';
$('#nav').innerHTML =
  '<strong>Pocket Ledger</strong>' +
  menu.slice(0, 2).map(navButton).join('') +
  plus +
  menu.slice(2).map(navButton).join('');
$('#nav').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'fab') return addNew();
  go(+b.dataset.t);
};
$('#hd').onclick = (e) => {
  if (e.target.closest('#gear,#av')) {
    S.prev = S.tab === 5 ? 0 : S.tab;
    go(4);
  } else if (e.target.closest('#per')) {
    S.prev = S.tab;
    go(5);
  } else if (e.target.closest('#back'))
    go([2, 3, 6].includes(S.tab) ? 8 : S.prev === S.tab ? 0 : S.prev);
};
function syncHeader() {
  const t = S.tab,
    sub = [2, 3, 6].includes(t);
  $('#ht').textContent = t === 0 && S.name ? greet() + ', ' + S.name : TT[t];
  $('#av').style.display = t === 0 ? '' : 'none';
  $('#av').textContent = S.name.trim().slice(0, 1).toUpperCase() || 'P';
  $('#back').style.display = sub || [4, 5].includes(t) ? '' : 'none';
  $('#gear').style.display = t === 4 ? 'none' : '';
  $('#per').style.display = [0, 4, 5].includes(t) ? 'none' : '';
  $('#per').textContent = 'History';
  const label = { 2: 'Add debt', 3: 'Add item', 6: 'Add note' }[t] || 'Add entry';
  $('#fab').setAttribute('aria-label', label);
  $('#fab span').textContent = label;
  for (const b of document.querySelectorAll('#nav [data-t]')) {
    const active = +b.dataset.t === (sub ? 8 : t);
    b.classList.toggle('on', active);
    if (active) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
}
function landscape() {
  const pines = Array.from({ length: 23 }, (_, i) => {
    const x = 243 + 7 * i,
      h = 15 + ((i * 13) % 24);
    return (
      '<path transform="translate(' +
      x +
      ' ' +
      (163 - (x - 243) * 0.28 - h) +
      ') scale(' +
      h / 32 +
      ')" d="M0 0l-6 14h3l-6 10h4l-7 10h24L5 24h4L3 14h3Z"/>'
    );
  }).join('');
  return `<svg class="vista" viewBox="0 0 400 180" aria-hidden="true" preserveAspectRatio="xMaxYMax slice">
 <defs><linearGradient id="sky" x1="0" y1=".3" x2="1" y2=".65"><stop stop-color="#112d50"/><stop offset=".65" stop-color="#256881"/><stop offset="1" stop-color="#93d4cb"/></linearGradient></defs>
 <path fill="url(#sky)" d="M0 0h400v180H0z"/>
 <circle cx="319" cy="70" r="27" fill="#ffe5aa"/>
 <path fill="#73acb5" d="M80 150L218 84l26 10 34-21 48 30 74-60v137H80"/>
 <path fill="#407f96" d="M130 140l87-42 24 8 69-23 28 14 62-38v121H130"/>
 <path fill="#245572" d="M50 180l134-68 89 17 64-23 63-24v98"/>
 <path fill="#a1d9d2" d="M169 126h185l-52 9-105 10z"/>
 <g fill="#143952">${pines}<path d="M0 104Q82 98 186 141T400 110v70H0"/></g>
 <path fill="#102b46" d="M0 130q90-8 184 40Q295 159 400 114v66H0"/>
 <path fill="none" stroke="#173952" stroke-width="1.6" d="M354 37l5 2 5-5m-24 12 4 2 4-4"/>
 </svg>`;
}
function periodStats(offset) {
  const entries = inO(offset);
  const income = sum(
    entries.filter((t) => t.type === 'in'),
    (t) => t.amt,
  );
  const spent = sum(
    entries.filter((t) => t.type === 'out'),
    (t) => t.amt,
  );
  const [, , start, end] = perO(offset);
  const grouped = new Map();
  for (const t of entries) {
    if (t.type !== 'out') continue;
    const key = ymd(t.d);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(t);
  }
  const days = [];
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const key = ymd(d);
    const items = grouped.get(key) || [];
    days.push({ key, date: d.getDate(), items, total: r2(sum(items, (t) => t.amt)) });
  }
  return { income, spent, days, entries };
}
function weekChart(days) {
  const week = days.filter((d) => d.key <= ymd(Date.now())).slice(-7);
  const peak = Math.max(...week.map((d) => d.total), 0.01);
  return (
    '<div class="bars">' +
    week
      .map(
        (d) =>
          `<button data-day="${d.key}" aria-label="${d.key}, ${f(d.total)}"><i style="height:${Math.max(4, (d.total / peak) * 75)}px"></i>${d.date}</button>`,
      )
      .join('') +
    '</div><div class="readout" aria-live="polite">Select a day to see expenses</div>'
  );
}
function home() {
  const q = S.mo,
    { income, spent, days, entries } = periodStats(q);
  const balance = q ? balAt(perO(q)[1]) : bal();
  const categories = new Map();
  for (const t of entries)
    if (t.type === 'out') categories.set(ck(t), (categories.get(ck(t)) || 0) + t.amt);
  const leaders = [...categories].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const week = days.filter((d) => d.key <= ymd(Date.now())).slice(-7);
  return `<div class="period"><select id="moS" aria-label="Overview period">${Array.from({ length: 12 }, (_, i) => '<option value="' + i + '" ' + (q === i ? 'selected' : '') + '>' + (i === 0 ? 'This month' : i === 1 ? 'Last month' : plO(i)) + '</option>').join('')}</select><button data-go="5">History ↗</button></div>
 <div class="dashboard">
 <section class="horizon">${landscape()}<div class="funds"><span>${q ? 'Closing' : 'Available'} balance</span><strong>${f(r2(balance))}</strong><small>${plO(q)}</small>${bcs(q, balance)}</div>
 <div class="flow"><div>↙ Income<b>${f(income)}</b></div><div>↗ Expenses<b>${f(spent)}</b></div><div>Net flow<b>${f(r2(income - spent))}</b></div></div></section>
 <section class="card pulse"><div class="line"><h2>Spending pulse</h2><small>Last ${week.length} day${week.length === 1 ? '' : 's'}</small></div><strong>${f(sum(week, (d) => d.total))}</strong>${weekChart(days)}</section>
 <section class="card"><div class="line"><h2>Top categories</h2><button data-go="7">Insights ↗</button></div>
 ${leaders.map(([name, amount]) => `<div class="category"><div class="line"><span>${sh(name)}</span><b>${f(amount)}</b></div><progress style="--category:${cc(name)}" value="${amount}" max="${spent}"></progress></div>`).join('') || '<p class="quiet">Record an expense to see how your spending breaks down.</p><button class="btn" data-create>Add entry</button>'}</section>
 <section class="card"><div class="line"><h2>Recent activity</h2><button data-go="${q ? 5 : 1}">View all ↗</button></div>
 ${
   recent(q)
     .map(
       (t) =>
         `<div class="row mini"><span class="dot ${tc(t)}"></span><div><b>${sh(t.note || t.cat || { in: 'Income', out: 'Expense', xf: 'Transfer', adj: 'Adjustment' }[t.type])}</b><small>${dl(t.d)}${ct(t)}</small></div><em class="${tc(t)}">${sg(t)}${f(Math.abs(t.amt))}</em></div>`,
     )
     .join('') ||
   '<p class="quiet">No entries for this period.</p><button class="btn ghost" data-go="8">Explore planning tools</button>'
 }</section>
 </div>${q ? '' : budgetPanel() + debtReminder()}`;
}
function planView() {
  return `<div class="shortcuts">${[
    [2, 'Debts', IC[2]],
    [3, 'To buy', IC[3]],
    [6, 'Notes', 'M5 3h14v18H5zM9 9h6m-6 5h4'],
  ]
    .map(
      ([tab, title, path]) =>
        `<button data-go="${tab}"><svg viewBox="0 0 24 24"><path d="${path}"/></svg>${title}</button>`,
    )
    .join('')}</div>${debtReminder()}${budgetPanel()}<div class="dashboard">${planningSettings()}</div>`;
}
const spendingInsights = insv;
insv = function () {
  const { income, spent, days } = periodStats(0);
  const peak = Math.max(0.01, ...days.map((d) => d.total));
  const today = ymd(Date.now());
  const elapsed = days.filter((d) => d.key <= today);
  const first = (per()[2].getDay() + 6) % 7;
  return `<div class="dashboard"><section class="card"><div class="line"><h2>Spending calendar</h2><small>${pl()}</small></div>
 <div class="calendar">${[...'MTWTFSS'].map((l) => '<small>' + l + '</small>').join('')}${days.map((d, i) => `<button data-day="${d.key}" aria-label="${d.key}, ${f(d.total)}" ${d.key > today ? 'disabled' : ''} style="${i ? '' : 'grid-column:' + (first + 1) + ';'}--heat:${d.total ? 12 + (36 * d.total) / peak : 0}%">${d.date}</button>`).join('')}</div>
 <div class="readout" aria-live="polite">Stronger colors show more spending. Select a date for details.</div></section>
 <section class="card metrics"><h2>Month so far</h2>${[
   ['Income less expenses', f(r2(income - spent))],
   ['Share of income left', income ? Math.round(((income - spent) / income) * 100) + '%' : 'No income'],
   ['Days with expenses', elapsed.filter((d) => d.total > 0).length + ' of ' + elapsed.length],
   ['Largest daily spend', f(Math.max(0, ...elapsed.map((d) => d.total)))],
 ]
   .map(([label, value]) => '<div class="line">' + label + '<b>' + value + '</b></div>')
   .join('')}</section></div>${netWorthPanel()}${spendingInsights()}`;
};
M.addEventListener('click', (event) => {
  if (event.target.closest('[data-create]')) return addNew();
  const button = event.target.closest('[data-day]');
  if (!button) return;
  const day = periodStats(S.tab === 0 ? S.mo : 0).days.find((d) => d.key === button.dataset.day);
  const section = button.closest('section');
  section
    .querySelectorAll('[data-day]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
  section.querySelector('.readout').innerHTML =
    '<b>' +
    day.key +
    ' · ' +
    f(day.total) +
    '</b>' +
    day.items
      .map((t) => '<div class="line"><span>' + sh(t.note || ck(t)) + '</span>' + f(t.amt) + '</div>')
      .join('');
});

function exp() {
  if (S.open.out === undefined) S.open.out = 1;
  return (
    '<div class="search"><input id="findEntry" type="search" placeholder="Search all entries by note or category" aria-label="Search all entries"></div><div id="matches">' +
    monthlyActivity() +
    '</div>'
  );
}
M.addEventListener('input', (event) => {
  if (event.target.id !== 'findEntry') return;
  const query = event.target.value.trim();
  const matches = query ? matchingEntries({ query }) : [];
  $('#matches').innerHTML = query
    ? '<p class="quiet">' +
      matches.length +
      ' matching entries · All periods</p>' +
      matches.map(txRow).join('')
    : monthlyActivity();
  if (!query)
    $('#matches')
      .querySelectorAll('[data-n]')
      .forEach((node) => cnt(node, +node.dataset.n, node.dataset.s));
});
M.addEventListener('click', (event) => {
  const button = event.target.closest('[data-options]');
  if (!button) return;
  const entry = S.tx.find((t) => t.id === Number(button.dataset.options));
  if (!entry) return;
  const sheet = $('#sheet');
  close();
  sheet.innerHTML = `<div class="plan-form"><h2>${sh(entry.note || entry.cat || 'Entry')}</h2><p>${ymd(entry.d)} · ${f(entry.amt)}</p>
 ${['in', 'out'].includes(entry.type) ? '<button class="btn" id="editEntry">Edit entry</button>' : ''}
 ${entry.type === 'out' ? action('split:' + entry.id, entry.split?.length ? 'View split' : 'Split bill') : ''}
 <button class="btn ghost" id="removeEntry">Delete entry</button><button class="btn ghost" data-plan="cancel">Cancel</button></div>`;
  $('#editEntry')?.addEventListener('click', () => edit('tx', entry.id));
  $('#removeEntry').onclick = () =>
    cfm(
      'Delete entry?',
      sh(entry.note || entry.cat || 'Entry') + ' · ' + f(entry.amt),
      () => del('tx', entry.id),
      'Delete',
    );
  sheet.classList.add('on');
  $('#dim').classList.add('on');
});
function syncDialog() {
  const sheet = $('#sheet'),
    active = sheet.classList.contains('on');
  sheet.inert = !active || $('#gate')?.classList.contains('on');
  for (const node of [M, $('#nav'), $('#hd')])
    node.inert = active || $('#gate')?.classList.contains('on');
}
new MutationObserver(syncDialog).observe($('#sheet'), { attributes: true, attributeFilter: ['class'] });
syncDialog();

// Use the physical keyboard without intercepting text and date fields.
document.addEventListener('keydown', (event) => {
  if (
    event.ctrlKey ||
    event.altKey ||
    event.metaKey ||
    event.target.closest('input,textarea,select,[contenteditable]')
  )
    return;
  const key = event.key === 'Backspace' ? '⌫' : event.key;
  const gateOpen = $('#gate').classList.contains('on');
  if (!/^[0-9.⌫]$/.test(key)) return;
  const selector = gateOpen ? '#gate [data-pk=' : '#sheet [data-key=';
  const button = $(selector + '"' + key + '"]');
  if (!button || (!gateOpen && (!C || !$('#sheet').classList.contains('on')))) return;
  event.preventDefault();
  button.click();
});
