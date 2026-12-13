const KEY = 'pocket_ledger_v2';
let CORRUPT = 0,
  saveOK = true;
const HAD = (() => {
  try {
    return !!(localStorage.getItem(KEY) || localStorage.getItem('pocket_ledger_v1'));
  } catch (e) {
    return false;
  }
})();
function migrate() {
  try {
    const o = JSON.parse(localStorage.getItem('pocket_ledger_v1') || 'null');
    if (!o) return {};
    let n = 0;
    const ts = (s) => new Date((s || '') + 'T12:00:00').getTime() || Date.now(),
      nid = () => Date.now() * 1000 + n++;
    const tx = [];
    (o.expenses || []).forEach((e) =>
      tx.push({
        id: nid(),
        type: 'out',
        amt: +e.amount || 0,
        note: e.note || e.category || '',
        d: ts(e.date),
      }),
    );
    (o.incomes || []).forEach((e) =>
      tx.push({
        id: nid(),
        type: 'in',
        amt: +e.amount || 0,
        note: e.note || e.source || '',
        d: ts(e.date),
      }),
    );
    const debts = (o.debts || []).map((x) => {
      let p =
        x.payments && x.payments.length
          ? x.payments
          : x.settled
            ? [{ amount: x.amount, date: x.date }]
            : +x.paidAmount
              ? [{ amount: x.paidAmount, date: x.date }]
              : [];
      return {
        id: nid(),
        dir: x.type,
        who: x.person || '?',
        amt: +x.amount || 0,
        paid: p.map((q) => ({ amt: +q.amount || 0, d: ts(q.date || x.date) })),
        d: ts(x.date),
        legacy: 1,
      };
    });
    const buys = (o.wishlist || []).map((w) => ({
      id: nid(),
      name: w.name,
      est: +w.cost || 0,
      done: w.bought ? 1 : 0,
      cost: +w.cost || 0,
    }));
    return {
      tx,
      debts,
      buys,
      base: +o.startingBalance || 0,
      cur: 'Rs.',
      legacy: { savings: o.savings, upcoming: o.upcoming, settings: o.settings },
    };
  } catch (e) {
    return {};
  }
}
function loadSaved() {
  try {
    const r = localStorage.getItem(KEY);
    if (r) return JSON.parse(r);
  } catch (e) {
    CORRUPT = 1;
    try {
      localStorage.setItem('pocket_ledger_corrupt', localStorage.getItem(KEY));
    } catch (x) {}
  }
  return migrate();
}
function persist() {
  if (window.__wipe) return;
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        tx: S.tx,
        debts: S.debts,
        buys: S.buys,
        cur: S.cur,
        name: S.name,
        start: S.start,
        base: S.base,
        hist: S.hist,
        closed: S.closed,
        hint: S.hint,
        legacy: S.legacy,
        onb: S.onb,
        pol: S.pol,
        seen: S.seen,
        lock: S.lock,
        bk: S.bk,
        bkd: S.bkd,
        bkz: S.bkz,
        theme: S.theme,
        mode: S.mode,
        pic: S.pic,
        sb: S.sb,
        split: S.split,
        byday: S.byday,
        la: S.la,
        notes: S.notes,
        hand: S.hand,
        ...planningState(),
      }),
    );
    if (!saveOK) {
      saveOK = true;
      if (window.saveFail) saveFail(0);
    }
  } catch (e) {
    if (saveOK && window.saveFail) saveFail(1);
    saveOK = false;
  }
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
