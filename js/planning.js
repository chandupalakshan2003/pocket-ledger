/* Local planning, reporting and transaction tools. */
const incomeCategories = ['Salary', 'Freelance', 'Business', 'Interest', 'Gift', 'Other'];
const validDay = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T12:00:00');
  return Number.isFinite(+date) && ymd(date) === value;
};
const validReceipt = (value) =>
  typeof value === 'string' &&
  value.length <= 180000 &&
  /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value);
const amount = (value) => Math.round(Number(value) * 100) / 100;
const validAmount = (value) => Number.isFinite(value) && value > 0 && value <= 999999999;
const categoryName = (value) => (typeof value === 'string' ? value.trim().slice(0, 40) : '');
const categoryList = (type) => [
  ...new Set([
    ...(type === 'in' ? incomeCategories : CATS.map(([name]) => name)),
    ...S.categories.filter((x) => x.type === type).map((x) => x.name),
  ]),
];
function categoryOptions(type, selected) {
  const names = categoryList(type);
  if (selected && !names.includes(selected)) names.push(selected);
  return names
    .map(
      (name) =>
        '<option value="' +
        sh(name) +
        '"' +
        (selected === name ? ' selected' : '') +
        '>' +
        sh(name) +
        '</option>',
    )
    .join('');
}
const planningState = () => ({
  categories: S.categories,
  budgets: S.budgets,
  recurring: S.recurring,
  goals: S.goals,
});
function cleanPlanning(data) {
  const records = (key, max) =>
    Array.isArray(data[key]) ? data[key].slice(0, max).filter((x) => x && typeof x === 'object') : [];
  const categories = records('categories', 200)
    .filter((x) => ['in', 'out'].includes(x.type) && categoryName(x.name))
    .map((x) => ({ name: categoryName(x.name), type: x.type }));
  const budgets = records('budgets', 200)
    .filter((x) => categoryName(x.category) && validAmount(x.limit))
    .map((x) => ({ category: categoryName(x.category), limit: amount(x.limit) }));
  const recurring = records('recurring', 200)
    .filter((x) => validDay(x.next) && validAmount(x.amt) && ['in', 'out'].includes(x.type))
    .map((x) => ({
      id: Number(x.id) || id(),
      type: x.type,
      amt: amount(x.amt),
      note: categoryName(x.note),
      cat: categoryName(x.cat) || 'Other',
      acc: x.acc === 'b' ? 'b' : 'c',
      frequency: x.frequency === 'weekly' ? 'weekly' : 'monthly',
      day: Math.min(31, Math.max(1, Math.trunc(+x.day) || Number(x.next.slice(-2)))),
      next: x.next,
    }));
  const goals = records('goals', 200)
    .filter((x) => categoryName(x.name) && validAmount(x.target))
    .map((x) => ({
      id: Number(x.id) || id(),
      name: categoryName(x.name),
      target: amount(x.target),
      saved: Math.max(0, Math.min(999999999, amount(x.saved) || 0)),
    }));
  return { categories, budgets, recurring, goals: Array.isArray(data.goals) ? goals : null };
}
function savingsGoals() {
  if (Array.isArray(S.goals)) return S.goals;
  const raw = S.legacy?.savings;
  const legacy = Array.isArray(raw) ? raw : Array.isArray(raw?.goals) ? raw.goals : [];
  S.goals = cleanPlanning({
    goals: legacy.map((x) => ({
      name: x?.name || x?.title,
      target: Number(x?.target ?? x?.targetAmount ?? x?.goalAmount),
      saved: Number(x?.saved ?? x?.savedAmount ?? x?.currentAmount ?? x?.amount),
    })),
  }).goals;
  return S.goals;
}
function advanceRecurring(rule) {
  const date = new Date(rule.next + 'T12:00:00');
  if (rule.frequency === 'weekly') {
    date.setDate(date.getDate() + 7);
    return ymd(date);
  }
  date.setDate(1);
  date.setMonth(date.getMonth() + 1);
  date.setDate(Math.min(rule.day, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()));
  return ymd(date);
}
function postRecurring(today = ymd(Date.now())) {
  let posted = 0;
  for (const rule of S.recurring) {
    while (validDay(rule.next) && rule.next <= today) {
      const d = rule.next === today ? Date.now() : +new Date(rule.next + 'T12:00:00');
      S.tx.unshift({
        id: id(),
        d,
        type: rule.type,
        amt: rule.amt,
        note: rule.note,
        cat: rule.cat,
        acc: rule.acc,
      });
      rule.next = advanceRecurring(rule);
      posted++;
    }
  }
  if (posted) persist();
  return posted;
}
const panel = (title, content) =>
  '<section class="card plan"><h2>' + title + '</h2>' + content + '</section>';
const action = (name, label) =>
  '<button class="btn ghost" type="button" data-plan="' + name + '">' + label + '</button>';
const numberField = (name, label, value = '', min = '.01') =>
  '<label>' +
  label +
  '<input name="' +
  name +
  '" type="number" min="' +
  min +
  '" max="999999999" step=".01" value="' +
  value +
  '" required></label>';
const textField = (name, label, value = '') =>
  '<label>' +
  label +
  '<input name="' +
  name +
  '" type="text" maxlength="40" value="' +
  sh(value) +
  '" required></label>';
const typeField =
  '<label>Entry type<select name="type"><option value="out">Expense</option><option value="in">Income</option></select></label>';
function planningDialog(title, fields, submit, change) {
  const sheet = $('#sheet');
  close();
  sheet.innerHTML =
    '<div class="grab" id="grab"><i></i></div><form class="plan-form"><h1>' +
    sh(title) +
    '</h1>' +
    fields +
    '<p class="err" role="alert"></p><button class="btn" type="submit">Save</button><button class="btn ghost" type="button" data-plan="cancel">Cancel</button></form>';
  const form = sheet.querySelector('form');
  form.onchange = change || null;
  form.onsubmit = (event) => {
    event.preventDefault();
    const error = submit(Object.fromEntries(new FormData(form)));
    if (error) {
      form.querySelector('.err').textContent = error;
      return;
    }
    close();
    render();
  };
  sheet.classList.add('on');
  $('#dim').classList.add('on');
}
const spendFor = (category) =>
  sum(
    inO(0).filter((t) => t.type === 'out' && ck(t) === category),
    (t) => t.amt,
  );
function budgetStatus(budget) {
  const spent = spendFor(budget.category);
  return {
    spent,
    ratio: spent / budget.limit,
    remaining: Math.round((budget.limit - spent) * 100) / 100,
  };
}
function planningSettings() {
  const budgets = S.budgets
    .map(
      (b, i) =>
        '<div class="plan-row"><span>' +
        sh(b.category) +
        ' <small>' +
        f(b.limit) +
        '</small></span>' +
        action('budget:' + i, 'Edit') +
        action('remove-budget:' + i, 'Remove') +
        '</div>',
    )
    .join('');
  const rules = S.recurring
    .map(
      (r, i) =>
        '<div class="plan-row"><span>' +
        sh(r.note) +
        '<small>' +
        f(r.amt) +
        ' / ' +
        r.frequency +
        ' · ' +
        r.next +
        '</small></span>' +
        action('recurring:' + i, 'Edit') +
        action('remove-recurring:' + i, 'Stop') +
        '</div>',
    )
    .join('');
  const goals = savingsGoals()
    .map(
      (g, i) =>
        '<div class="plan-row"><span>' +
        sh(g.name) +
        '<small>' +
        f(g.saved) +
        ' of ' +
        f(g.target) +
        '</small>' +
        '<progress max="' +
        g.target +
        '" value="' +
        Math.min(g.target, g.saved) +
        '"></progress></span>' +
        action('goal:' + i, 'Edit') +
        action('remove-goal:' + i, 'Remove') +
        '</div>',
    )
    .join('');
  return (
    panel('Budgets', budgets + action('budget', 'Set monthly limit')) +
    panel(
      'Recurring entries',
      rules +
        action('recurring', 'Add recurring entry') +
        '<p class="lbl">Due entries post when you open or return to Pocket Ledger.</p>',
    ) +
    panel(
      'Savings goals',
      goals +
        action('goal', 'Add goal') +
        '<p class="lbl">Track savings progress without moving money between accounts.</p>',
    ) +
    panel(
      'Categories',
      S.categories
        .map(
          (c) =>
            '<div class="plan-row">' +
            sh(c.name) +
            ' <small>' +
            (c.type === 'in' ? 'Income' : 'Expense') +
            '</small></div>',
        )
        .join('') + action('category', 'Add category'),
    ) +
    panel(
      'Export entries',
      action('csv', 'Download CSV') +
        ' ' +
        action('pdf', 'Print or save PDF') +
        '<p class="lbl">Exports include detailed entries still on this device.</p>',
    )
  );
}
function budgetAlert(entry) {
  if (entry.type !== 'out' || !inO(0).includes(entry)) return '';
  const budget = S.budgets.find((b) => b.category === ck(entry));
  if (!budget) return '';
  const { ratio, remaining } = budgetStatus(budget);
  if (ratio >= 1)
    return (
      budget.category + ' budget: ' + (remaining < 0 ? f(-remaining) + ' over limit' : 'limit reached')
    );
  if (ratio >= 0.8) return budget.category + ' budget: ' + f(remaining) + ' left';
  return '';
}
function budgetPanel() {
  if (!S.budgets.length) return '';
  return panel(
    'Monthly budgets',
    S.budgets
      .map((b) => {
        const { spent, ratio, remaining } = budgetStatus(b);
        const status =
          remaining < 0
            ? f(-remaining) + ' over budget'
            : remaining === 0
              ? 'Limit reached'
              : ratio >= 0.8
                ? f(remaining) + ' left · nearing limit'
                : f(remaining) + ' left';
        return (
          '<div class="plan-row"><span>' +
          sh(b.category) +
          '<small>' +
          f(spent) +
          ' of ' +
          f(b.limit) +
          '</small>' +
          '<progress max="1" value="' +
          Math.min(1, ratio) +
          '"></progress></span><b class="' +
          (ratio >= 0.8 ? 'clay' : 'sage') +
          '">' +
          status +
          '</b></div>'
        );
      })
      .join(''),
  );
}
function debtReminder() {
  const today = ymd(Date.now()),
    soon = new Date();
  soon.setDate(soon.getDate() + 7);
  const debts = S.debts.filter((x) => left(x) > 0 && validDay(x.due) && x.due <= ymd(soon));
  return debts.length
    ? panel(
        'Debt reminders',
        debts
          .sort((a, b) => a.due.localeCompare(b.due))
          .map(
            (x) =>
              '<p>' +
              sh(x.who) +
              ' · ' +
              f(left(x)) +
              ' · <span class="' +
              (x.due < today ? 'clay' : '') +
              '">' +
              (x.due < today ? 'Overdue since ' : 'Due ') +
              x.due +
              '</span></p>',
          )
          .join('') + '<button class="btn ghost" data-go="2">Open debts</button>',
      )
    : '';
}
function netWorthPanel() {
  const funds = bal(),
    receivable = sum(
      S.debts.filter((x) => x.dir === 'lent'),
      left,
    ),
    payable = sum(
      S.debts.filter((x) => x.dir === 'borrowed'),
      left,
    );
  return (
    '<details class="card insight-details"><summary>Net worth <strong>' +
    f(funds + receivable - payable) +
    '</strong></summary>' +
    '<div class="lbl">' +
    (S.split
      ? '<p>Bank ' + f(bank()) + ' · Cash ' + f(funds - bank()) + '</p>'
      : '<p>Available balance ' + f(funds) + '</p>') +
    '<p>Owed to you ' +
    f(receivable) +
    ' · You owe ' +
    f(payable) +
    '</p></div></details>'
  );
}
function matchingEntries(filters) {
  const query = (filters.query || '').trim().toLowerCase();
  return S.tx
    .filter((t) => {
      const day = ymd(t.d),
        category = ck(t),
        value = Math.abs(t.amt);
      return (
        (!query ||
          (t.note || '').toLowerCase().includes(query) ||
          category.toLowerCase().includes(query)) &&
        (!filters.category || category === filters.category) &&
        (!filters.from || day >= filters.from) &&
        (!filters.to || day <= filters.to) &&
        (!filters.min || value >= Number(filters.min)) &&
        (!filters.max || value <= Number(filters.max))
      );
    })
    .sort((a, b) => b.d - a.d);
}
function entriesCSV(entries, currency) {
  const quote = (value, protect = false) => {
    let text = String(value ?? '');
    if (protect && /^[\s\uFEFF]*[=+\-@\t\r\n]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const rows = entries.map((t) => [
    quote(ymd(t.d)),
    quote(t.type),
    quote(t.cat, true),
    quote(t.note, true),
    quote(t.amt),
    quote(currency, true),
    quote(t.acc === 'b' ? 'Bank' : t.acc === 'c' ? 'Cash' : ''),
  ]);
  return (
    '\uFEFFDate,Type,Category,Note,Amount,Currency,Account\r\n' +
    rows.map((row) => row.join(',')).join('\r\n')
  );
}
function exportCSV() {
  const url = URL.createObjectURL(
    new Blob([entriesCSV(matchingEntries({}), S.cur)], { type: 'text/csv;charset=utf-8' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = 'pocket-ledger-' + ymd(Date.now()) + '.csv';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function printEntries() {
  const report = document.createElement('section');
  report.id = 'printEntries';
  report.innerHTML =
    '<h1>Pocket Ledger entries</h1><table><thead><tr><th>Date</th><th>Type</th><th>Category</th><th>Note</th><th>Amount</th></tr></thead><tbody>' +
    matchingEntries({})
      .map(
        (t) =>
          '<tr><td>' +
          ymd(t.d) +
          '</td><td>' +
          sh(t.type) +
          '</td><td>' +
          sh(t.cat || '') +
          '</td><td>' +
          sh(t.note || '') +
          '</td><td>' +
          f(t.amt) +
          '</td></tr>',
      )
      .join('') +
    '</tbody></table>';
  document.body.append(report);
  try {
    window.print();
  } finally {
    report.remove();
  }
}
function openQuickAdd() {
  const url = new URL(location.href);
  if (url.searchParams.get('quick') !== 'add') return false;
  url.searchParams.delete('quick');
  history.replaceState(null, '', url);
  S.tab = 0;
  render();
  addNew();
  return true;
}

function openBudget(index) {
  const previous = S.budgets[index];
  planningDialog(
    'Monthly budget',
    '<label>Expense category<select name="category">' +
      categoryOptions('out', previous?.category) +
      '</select></label>' +
      numberField('limit', 'Monthly limit', previous?.limit ?? ''),
    (data) => {
      const limit = amount(data.limit);
      if (!validAmount(limit)) return 'Enter a positive monthly limit.';
      if (S.budgets.some((b, i) => i !== index && b.category === data.category))
        return 'This category already has a budget.';
      S.budgets[index ?? S.budgets.length] = { category: data.category, limit };
    },
  );
}
function openRecurring(index) {
  const previous = S.recurring[index];
  planningDialog(
    previous ? 'Edit recurring entry' : 'Recurring entry',
    typeField +
      textField('note', 'Description', previous?.note) +
      numberField('amt', 'Amount', previous?.amt ?? '') +
      '<label>Category<select name="cat">' +
      categoryOptions(previous?.type || 'out', previous?.cat) +
      '</select></label>' +
      '<label>Frequency<select name="frequency"><option value="monthly">Monthly</option><option value="weekly"' +
      (previous?.frequency === 'weekly' ? ' selected' : '') +
      '>Weekly</option></select></label>' +
      '<label>Next entry date<input name="next" type="date" min="' +
      ymd(Date.now()) +
      '" value="' +
      (previous?.next || ymd(Date.now())) +
      '" required></label>' +
      (S.split
        ? '<label>Account<select name="acc"><option value="c">Cash</option><option value="b"' +
          (previous?.acc === 'b' ? ' selected' : '') +
          '>Bank</option></select></label>'
        : ''),
    (data) => {
      const amt = amount(data.amt),
        note = categoryName(data.note);
      if (!note || !validAmount(amt) || !validDay(data.next) || data.next < ymd(Date.now()))
        return 'Check the description, amount and next date.';
      const day = previous?.next === data.next ? previous.day : Number(data.next.slice(-2));
      S.recurring[index ?? S.recurring.length] = {
        id: previous?.id ?? id(),
        amt,
        note,
        type: data.type,
        cat: data.cat,
        frequency: data.frequency,
        next: data.next,
        day,
        acc: data.acc,
      };
      postRecurring();
    },
    (event) => {
      if (event.target.name === 'type')
        event.currentTarget.elements.cat.innerHTML = categoryOptions(event.target.value);
    },
  );
  if (previous) $('#sheet form').elements.type.value = previous.type;
}
function openGoal(index) {
  const goals = savingsGoals(),
    previous = goals[index];
  planningDialog(
    'Savings goal',
    textField('name', 'Goal name', previous?.name) +
      numberField('target', 'Target', previous?.target ?? '') +
      numberField('saved', 'Saved so far', previous?.saved ?? 0, '0'),
    (data) => {
      const name = categoryName(data.name),
        target = amount(data.target),
        saved = amount(data.saved);
      if (!name || !validAmount(target) || !Number.isFinite(saved) || saved < 0)
        return 'Check the name, target and saved amount.';
      goals[index ?? goals.length] = { id: previous?.id ?? id(), name, target, saved };
    },
  );
}
function openCategory() {
  planningDialog('Custom category', typeField + textField('name', 'Category name'), (data) => {
    const name = categoryName(data.name);
    if (!name) return 'Enter a category name.';
    if (categoryList(data.type).some((x) => x.toLowerCase() === name.toLowerCase()))
      return 'This category already exists.';
    S.categories.push({ name, type: data.type });
  });
}
const shareText = async (text) => {
  try {
    if (navigator.share) await navigator.share({ title: 'Pocket Ledger bill split', text });
    else if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      toast('Split copied');
    } else toast('Select the split text to copy it');
  } catch (error) {
    if (error.name !== 'AbortError') toast('Select the split text to copy it');
  }
};
const splitNames = (value) =>
  Array.isArray(value) ? value.slice(0, 99).map(categoryName).filter(Boolean) : [];
function billShares(total, people) {
  const cents = Math.round(total * 100),
    base = Math.floor(cents / people.length),
    remainder = cents % people.length;
  return people.map((name, index) => ({ name, amount: (base + (index < remainder ? 1 : 0)) / 100 }));
}
function openBillSplit(entry) {
  close();
  $('#sheet').innerHTML =
    '<div class="grab" id="grab"><i></i></div><form class="plan-form" id="billSplit">' +
    '<h1>Split this expense</h1><label>Friends, one name per line<textarea name="friends" rows="3" required maxlength="1500">' +
    sh(splitNames(entry.split).join('\n')) +
    '</textarea></label>' +
    '<p class="lbl">You are included in the equal split.</p><textarea readonly aria-label="Split breakdown"></textarea>' +
    '<button class="btn" type="submit">Save and share</button><button class="btn ghost" type="button" data-plan="cancel">Close</button></form>';
  const form = $('#billSplit'),
    breakdown = form.querySelector('textarea[readonly]');
  const update = () => {
    const names = splitNames(form.elements.friends.value.split(/\r?\n/));
    breakdown.value = names.length
      ? (entry.note || 'Expense') +
        ' | ' +
        f(entry.amt) +
        ' total\n' +
        billShares(entry.amt, ['You', ...names])
          .map((share) => share.name + ': ' + f(share.amount))
          .join('\n')
      : '';
    return names;
  };
  form.oninput = update;
  form.onsubmit = (event) => {
    event.preventDefault();
    const names = update();
    if (!names.length) {
      toast('Add at least one friend');
      return;
    }
    entry.split = names;
    persist();
    shareText(breakdown.value);
  };
  update();
  $('#sheet').classList.add('on');
  $('#dim').classList.add('on');
}
const planningBaseDraw = draw;
draw = function () {
  planningBaseDraw();
  const entry = C,
    pad = $('#sheet .pad');
  if (!entry || !pad) return;
  let fields = '';
  if (entry.due)
    fields +=
      '<label>Due date (optional)<input type="date" id="debtDue" value="' +
      (validDay(entry.dueDate) ? entry.dueDate : '') +
      '"></label>';
  if (entry.receipt && entry.sv !== 'Transfer') {
    fields +=
      '<label class="receipt-picker">' +
      (validReceipt(entry.receiptData) ? 'Replace receipt' : 'Attach receipt') +
      '<input type="file" id="receiptPhoto" accept="image/*"></label>' +
      (validReceipt(entry.receiptData)
        ? '<img class="receipt-preview" alt="Attached receipt" src="' +
          entry.receiptData +
          '">' +
          action('remove-receipt', 'Remove photo')
        : '');
  }
  if (fields) pad.insertAdjacentHTML('beforebegin', '<div class="plan-form">' + fields + '</div>');
  if (!entry.dt) return;
  pad.insertAdjacentHTML('beforebegin', '<div class="entry-details"></div>');
  const details = $('.entry-details');
  ['#catS', '#dtI', '.xtra', '#txt', '.plan-form'].forEach((selector) => {
    const field = $('#sheet ' + selector);
    if (field && (selector !== '.xtra' || field.childElementCount)) details.append(field);
  });
};
$('#sheet').addEventListener('change', async (event) => {
  if (!C) return;
  if (event.target.id === 'debtDue') {
    C.dueDate = event.target.value;
    return;
  }
  if (event.target.id !== 'receiptPhoto' || !event.target.files[0]) return;
  const entry = C,
    file = event.target.files[0],
    url = URL.createObjectURL(file);
  entry.receiptLoading = true;
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas'),
      ratio = Math.min(1, 900 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * ratio));
    canvas.height = Math.max(1, Math.round(image.height * ratio));
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', 0.68);
    if (!validReceipt(data)) throw Error('size');
    if (C === entry) {
      entry.receiptData = data;
      entry.text = $('#txt')?.value || '';
      draw();
    }
  } catch (error) {
    if (C === entry) err('Could not attach this photo. Try a smaller image.');
  } finally {
    entry.receiptLoading = false;
    URL.revokeObjectURL(url);
  }
});
document.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-plan]');
  if (!button) return;
  const [key, raw] = button.dataset.plan.split(':'),
    index = raw === undefined ? undefined : Number(raw);
  if (key === 'cancel') {
    close();
    return;
  }
  if (key === 'budget') openBudget(index);
  if (key === 'recurring') openRecurring(index);
  if (key === 'goal') openGoal(index);
  if (key === 'category') openCategory();
  if (key === 'csv') exportCSV();
  if (key === 'pdf') printEntries();
  if (key === 'remove-receipt' && C) {
    C.text = $('#txt')?.value || '';
    C.receiptData = '';
    draw();
  }
  if (key === 'split') {
    const entry = S.tx.find((t) => t.id === index && t.type === 'out');
    if (entry) openBillSplit(entry);
  }
  const lists = { 'remove-budget': S.budgets, 'remove-recurring': S.recurring, 'remove-goal': S.goals };
  const list = lists[key];
  if (Array.isArray(list) && list[index]) {
    if (key === 'remove-recurring') {
      cfm(
        'Stop recurring entry?',
        'Previously recorded entries will stay.',
        () => {
          list.splice(index, 1);
          render();
        },
        'Stop',
      );
      return;
    }
    const [record] = list.splice(index, 1);
    render();
    toast('Removed', () => list.splice(index, 0, record));
  }
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !S.lock && postRecurring()) render();
});
