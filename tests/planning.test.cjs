const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = (...parts) => fs.readFileSync(path.join(root, ...parts), 'utf8');

function ledger(seed = {}) {
  const state = {tx: [], categories: [], budgets: [], recurring: [], goals: null, ...seed};
  const element = {addEventListener() {}};
  let saves = 0;
  let nextId = 1;
  const context = vm.createContext({
    S: state, M: element, document: element, $: () => element,
    draw() {}, settings() {}, exp() {}, insv() {},
    id: () => nextId++, persist: () => saves++,
    ymd: value => {
      const date = new Date(value);
      return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
    },
    CATS: [['Food'], ['Other']], ck: tx => tx.cat || 'Other',
    inO: () => state.tx, sum: (items, getValue) => items.reduce((total, item) => total + getValue(item), 0),
    f: amount => String(amount)
  });
  vm.runInContext(read('js', 'planning.js'), context);
  return {state, saves: () => saves, run: expression => vm.runInContext(expression, context)};
}

test('monthly schedules retain their original day and catch up once', () => {
  const {state, run, saves} = ledger({
    recurring: [{next: '2024-01-31', day: 31, frequency: 'monthly', type: 'in', amt: 1200, note: 'Salary', cat: 'Salary'}]
  });
  assert.equal(run("postRecurring('2024-03-01')"), 2);
  assert.equal(state.recurring[0].next, '2024-03-31');
  assert.equal(run("postRecurring('2024-03-01')"), 0);
  assert.equal(saves(), 1);
  assert.deepEqual(state.tx.map(tx => new Date(tx.d).getDate()), [29, 31]);
});

test('weekly schedules keep their weekday across month boundaries', () => {
  const {run} = ledger();
  assert.equal(run("advanceRecurring({next:'2024-02-27',frequency:'weekly'})"), '2024-03-05');
});

test('search combines category, date, text and inclusive amount bounds', () => {
  const entry = (id, day, amt, cat) => ({id, d: +new Date(day + 'T12:00:00'), note: 'Market', type: 'out', amt, cat});
  const {run} = ledger({tx: [
    entry(1, '2024-02-12', 20, 'Food'), entry(2, '2024-02-12', 25, 'Food'),
    entry(3, '2024-02-12', 20, 'Other'), entry(4, '2024-02-13', 20, 'Food')
  ]});
  assert.deepEqual(Array.from(run("matchingEntries({category:'Food',query:'MARKET',from:'2024-02-12',to:'2024-02-12',min:'20',max:'20'}).map(t=>t.id)")), [1]);
});

test('budget alerts distinguish reaching and exceeding the limit', () => {
  const tx = {type: 'out', cat: 'Food', amt: 80};
  const {run} = ledger({tx: [tx], budgets: [{category: 'Food', limit: 100}]});
  assert.equal(run('budgetAlert(S.tx[0])'), 'Food budget: 20 left');
  tx.amt = 100;
  assert.match(run('budgetAlert(S.tx[0])'), /limit reached/);
  tx.amt = 120;
  assert.match(run('budgetAlert(S.tx[0])'), /20 over limit/);
});

test('legacy savings goals migrate and planning backup validates amounts and dates', () => {
  const {run} = ledger({legacy: {savings: [{title: 'Bike', targetAmount: 100, savedAmount: 22}]}});
  assert.equal(run('savingsGoals()[0].name'), 'Bike');
  assert.equal(run('savingsGoals()[0].saved'), 22);
  assert.equal(run("cleanPlanning({recurring:[{next:'2025-02-29',amt:1,type:'in'}],budgets:[{category:'Food',limit:-1}]}).recurring.length"), 0);
  assert.equal(run("cleanPlanning({budgets:[{category:'Food',limit:-1}]}).budgets.length"), 0);
});

test('all browser scripts parse and the planning module is loaded and cached', () => {
  for (const file of fs.readdirSync(path.join(root, 'js'))) new vm.Script(read('js', file), {filename: file});
  new vm.Script(read('sw.js'), {filename: 'sw.js'});
  const html = read('index.html');
  assert.match(html, /js\/planning\.js.*js\/safe\.js/s);
  assert.match(read('sw.js'), /js\/planning\.js/);
  assert.equal(JSON.parse(read('manifest.json')).shortcuts[0].url, './?quick=add');
});


test('bill splitting fairly distributes the final cent', () => {
  const {run} = ledger();
  const shares = Array.from(run("billShares(10,['You','Sam','Maya'])"), share => share.amount);
  assert.deepEqual(shares, [3.34, 3.33, 3.33]);
});

test('CSV safely exports formulas, quotes and negative adjustments', () => {
  const {run} = ledger({tx: [{d: +new Date('2024-01-01T12:00:00'), type: 'adj', amt: -5, note: '=SUM("1")'}]});
  const csv = run("entriesCSV(S.tx,'Rs.')");
  assert.match(csv, /Date,Type,Category,Note,Amount,Currency,Account/);
  assert.ok(csv.includes(`"'=SUM(""1"")","-5","Rs."`));
});
