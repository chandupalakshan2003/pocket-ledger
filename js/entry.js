/* The entry sheet: add or edit an expense, income or transfer. */
import * as K from './core.js';
import { S, fmt, r2, esc, uid, ymd, validDay, fromYmd, ck } from './core.js';
import { ACT, $, $$, ic, openSheet, closeSheet, toast, render, fx, ui, isSheetOpen, confirmBox, formSheet } from './ui.js';
import { save } from './store.js';

let E = null;
const TYPES = { out: 'Expense', in: 'Income', xf: 'Transfer' };

export function dateFrom(v, old) {
  if (!validDay(v)) return old || Date.now();
  if (old && ymd(old) === v) return old;
  if (v === ymd(Date.now())) return Date.now();
  return Math.max(Math.min(fromYmd(v), Date.now()), K.detailFloor());
}
const dateText = v => { const t = fromYmd(v), n = K.dayDiff(Date.now(), t); return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : new Date(t).toLocaleDateString('en', { day: 'numeric', month: 'short' }); };
const hints = type => { const seen = new Map(); for (const t of S.tx) { if (t.type === type && t.note) { const k = t.note.trim().toLowerCase(); if (!seen.has(k)) seen.set(k, t); } if (seen.size >= 40) break; } return [...seen.values()]; };

export function openEntry(type = 'out', edit = null) {
  const hasSplit = !!S.split;
  E = edit ? { mode: 'edit', x: edit, type: edit.type === 'in' ? 'in' : 'out', a: String(edit.amt), cat: edit.cat || 'Other', note: edit.note || '', acc: edit.acc === 'b' ? 'b' : 'c', dv: ymd(edit.d), rep: '', receipt: edit.receipt || '', touched: true }
    : { mode: 'new', type, a: '', cat: type === 'in' ? 'Salary' : (S.lc && K.catList('out').includes(S.lc) ? S.lc : 'Food'), note: '', acc: S.la === 'Bank' && hasSplit ? 'b' : 'c', dv: ymd(Date.now()), rep: '', receipt: '', xv: 'bc', touched: false };
  draw();
}
function sync() { const n = $('#eNote'); if (n && E) E.note = n.value; const d = $('#eDate'); if (d && d.value) E.dv = d.value; const r = $('#eRep'); if (r && E) E.rep = r.value; }
function draw() {
  const o = E, isX = o.type === 'xf', cats = K.catList(o.type === 'in' ? 'in' : 'out'), noteHints = isX ? [] : hints(o.type);
  if (!cats.includes(o.cat)) cats.push(o.cat);
  const types = o.mode === 'edit' ? ['out', 'in'] : S.split ? ['out', 'in', 'xf'] : ['out', 'in'];
  openSheet('<div class="entry"><div class="seg etabs" role="tablist" aria-label="Entry type">' + types.map(t => '<button role="tab" aria-selected="' + (o.type === t) + '" class="' + (o.type === t ? 'on ' + t : '') + '" data-act="eType" data-a="' + t + '">' + TYPES[t] + '</button>').join('') + '</div>' +
    '<div class="eamt ' + o.type + '" aria-live="polite"><span>' + esc(S.cur) + '</span><b id="eAmt">' + esc(showAmt(o.a)) + '</b></div><p class="err" id="eErr" role="alert"></p>' +
    (isX ? '<div class="seg"><button class="' + (o.xv === 'bc' ? 'on' : '') + '" data-act="eXv" data-a="bc">Bank to cash</button><button class="' + (o.xv === 'cb' ? 'on' : '') + '" data-act="eXv" data-a="cb">Cash to bank</button></div>' :
      '<div class="cc-row" role="group" aria-label="Category">' + cats.map(c => { const m = K.catMeta(c, o.type === 'in' ? 'in' : 'out'); return '<button type="button" class="cc' + (o.cat === c ? ' on' : '') + '" data-act="eCat" data-a="' + esc(c) + '" data-bg="' + m.color + '" aria-pressed="' + (o.cat === c) + '"><span class="ib">' + ic(m.icon) + '</span>' + esc(c) + '</button>'; }).join('') + '<button type="button" class="cc add" data-act="eCatNew"><span class="ib">' + ic('add') + '</span>New</button></div>' +
      '<div class="nrow"><label class="note"><input id="eNote" type="text" maxlength="40" placeholder="What for? (optional)" autocomplete="off" list="noteHints" value="' + esc(o.note) + '"></label><button type="button" class="ibtn' + (o.receipt ? ' on' : '') + '" data-act="eReceipt" aria-label="' + (o.receipt ? 'Change receipt photo' : 'Attach receipt photo') + '">' + ic('camera') + '</button><input type="file" id="eFile" accept="image/*" hidden></div>' +
      '<datalist id="noteHints">' + noteHints.map(t => '<option value="' + esc(t.note) + '"></option>').join('') + '</datalist>' +
      (o.receipt ? '<div class="rcp"><img alt="Attached receipt" src="' + o.receipt + '"><button type="button" class="link" data-act="eReceiptDel">Remove photo</button></div>' : '') +
      '<div class="echips"><label class="chipbtn dt">' + ic('cal') + '<span id="eDateTxt">' + esc(dateText(o.dv)) + '</span><input type="date" id="eDate" value="' + esc(o.dv) + '" min="' + ymd(K.detailFloor()) + '" max="' + ymd(Date.now()) + '" aria-label="Date"></label>' +
      (S.split ? '<div class="seg small" role="group" aria-label="Account"><button class="' + (o.acc === 'b' ? 'on' : '') + '" data-act="eAcc" data-a="b">' + ic('bank') + 'Bank</button><button class="' + (o.acc === 'c' ? 'on' : '') + '" data-act="eAcc" data-a="c">' + ic('cash') + 'Cash</button></div>' : '') +
      (o.mode === 'new' ? '<label class="chipbtn rp' + (o.rep ? ' on' : '') + '">' + ic('repeat') + '<span id="eRepTxt">' + (o.rep === 'weekly' ? 'Weekly' : o.rep === 'monthly' ? 'Monthly' : 'Repeat') + '</span><select id="eRep" aria-label="Repeat"><option value="">Doesn\'t repeat</option><option value="weekly"' + (o.rep === 'weekly' ? ' selected' : '') + '>Every week</option><option value="monthly"' + (o.rep === 'monthly' ? ' selected' : '') + '>Every month</option></select></label>' : '') + '</div>') +
    '<div class="pad" role="group" aria-label="Amount keypad">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, '.', 0, '⌫'].map(k => '<button type="button" data-act="eKey" data-a="' + k + '" aria-label="' + (k === '⌫' ? 'Delete' : k === '.' ? 'Decimal point' : k) + '">' + (k === '⌫' ? ic('back') : k) + '</button>').join('') + '</div>' +
    '<div class="actions"><button class="btn quiet" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="eSave" id="eOk">' + (o.mode === 'edit' ? 'Save changes' : isX ? 'Move money' : 'Add ' + TYPES[o.type].toLowerCase()) + '</button></div></div>', { cls: 'entry-sheet', label: (o.mode === 'edit' ? 'Edit entry' : 'New entry'), onClose: () => { E = null; } });
  fx($('#sheet'));
}
const showAmt = a => { if (!a) return '0'; const [i, f] = a.split('.'); return Number(i || 0).toLocaleString('en') + (f !== undefined ? '.' + f : ''); };
const err = m => { const e = $('#eErr'); if (!e) return; e.textContent = m; e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake'); };
function key(k) {
  let a = E.a;
  if (k === '⌫') a = a.slice(0, -1);
  else if (k === '.') { if (!a.includes('.')) a = (a || '0') + '.'; }
  else if (a === '0') a = String(k);
  else if (a.replace('.', '').length < 9) a += k;
  if (/\.\d{3}/.test(a)) return;
  E.a = a; $('#eAmt').textContent = showAmt(a); $('#eErr').textContent = '';
}
function setCat(c) { E.cat = c; $$('.cc-row .cc[data-a]').forEach(b => { const on = b.dataset.a === c; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }

ACT.addEntry = type => openEntry(type === 'in' ? 'in' : 'out');
ACT.eType = t => { sync(); if (E.type === t) return; E.type = t; E.cat = t === 'in' ? 'Salary' : (S.lc || 'Food'); E.touched = false; draw(); };
ACT.eXv = v => { E.xv = v; draw(); };
ACT.eAcc = v => { sync(); E.acc = v; draw(); };
ACT.eCat = c => { E.touched = true; setCat(c); };
ACT.eKey = k => key(k);
ACT.eReceipt = () => { sync(); $('#eFile').click(); };
ACT.eReceiptDel = () => { sync(); E.receipt = ''; draw(); };
ACT.eCatNew = () => {
  sync(); const snap = E;
  const type = E.type === 'in' ? 'in' : 'out';
  formSheet({ title: 'New category', fields: [{ name: 'name', label: 'Name', type: 'text', max: 24, ph: 'e.g. Pets' }, { name: 'icon', label: 'Icon', type: 'chips', value: 'more', options: K.PICK_ICONS.map(i => [i, '@' + i]) }], cta: 'Add category',
    submit: d => {
      const name = K.nameOf(d.name); if (!name) return 'Enter a name.';
      if (K.catList(type).some(x => x.toLowerCase() === name.toLowerCase())) return 'That category already exists.';
      S.categories.push({ name, type, icon: d.icon && d.icon !== 'more' ? d.icon : undefined }); snap.cat = name; snap.touched = true; save();
      setTimeout(() => { E = snap; draw(); }, 40);
    } });
};
document.addEventListener('input', e => {
  if (!E || e.target.id !== 'eNote') return;
  if (E.touched || E.mode === 'edit') return;
  const v = e.target.value.trim().toLowerCase(); if (!v) return;
  const m = S.tx.find(t => t.type === E.type && t.note && t.note.trim().toLowerCase() === v && t.cat);
  if (m && K.catList(E.type === 'in' ? 'in' : 'out').includes(m.cat)) setCat(m.cat);
});
document.addEventListener('change', async e => {
  if (!E) return;
  if (e.target.id === 'eDate') { E.dv = e.target.value; const t = $('#eDateTxt'); if (t && validDay(E.dv)) t.textContent = dateText(E.dv); }
  else if (e.target.id === 'eRep') { E.rep = e.target.value; e.target.closest('.chipbtn').classList.toggle('on', !!E.rep); $('#eRepTxt').textContent = E.rep === 'weekly' ? 'Weekly' : E.rep === 'monthly' ? 'Monthly' : 'Repeat'; }
  else if (e.target.id === 'eFile' && e.target.files[0]) {
    sync(); const entry = E, file = e.target.files[0], url = URL.createObjectURL(file); entry.loading = true;
    try {
      const im = new Image(); im.src = url; await im.decode();
      const c = document.createElement('canvas'), ratio = Math.min(1, 900 / Math.max(im.width, im.height));
      c.width = Math.max(1, Math.round(im.width * ratio)); c.height = Math.max(1, Math.round(im.height * ratio));
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      let d = c.toDataURL('image/jpeg', .68); if (!K.validReceipt(d)) d = c.toDataURL('image/jpeg', .45);
      if (!K.validReceipt(d)) throw new Error('size');
      if (E === entry) { entry.receipt = d; draw(); }
    } catch (x) { if (E === entry) err('Could not attach that photo. Try a smaller one.'); }
    finally { entry.loading = false; URL.revokeObjectURL(url); }
  }
});
document.addEventListener('keydown', e => {
  if (!E || !isSheetOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
  const inField = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName) && document.activeElement.id !== 'eAmt';
  if (e.key === 'Enter') { if (document.activeElement.tagName !== 'BUTTON') { e.preventDefault(); ACT.eSave(); } return; }
  if (inField) return;
  if (/^[0-9]$/.test(e.key)) key(e.key); else if (e.key === '.' || e.key === ',') key('.'); else if (e.key === 'Backspace') key('⌫');
});

ACT.eSave = () => {
  if (!E) return; sync();
  const o = E, a = r2(+o.a);
  if (o.loading) return err('Wait for the photo to finish loading.');
  if (!K.validAmount(a)) return err(o.a ? 'That amount is too large.' : 'Enter an amount above zero.');
  const note = K.clip(o.note, 40);
  if (o.type === 'xf') {
    const wd = o.xv === 'bc';
    if (wd && a > K.bank() + .004) return err('Only ' + fmt(r2(K.bank())) + ' in your bank.');
    if (!wd && a > K.cash() + .004) return err('Only ' + fmt(r2(K.cash())) + ' in cash.');
    const t = { id: uid(), type: 'xf', amt: a, to: wd ? 'c' : 'b', note, d: Date.now() };
    S.tx.unshift(t); closeSheet(); ui.act.o = 0; save(); render();
    return toast('Moved ' + fmt(a) + (wd ? ' from bank to cash' : ' from cash to bank'), () => { S.tx = S.tx.filter(x => x !== t); save(); render(); });
  }
  const acc = S.split ? o.acc : undefined;
  if (o.mode === 'edit') {
    const x = o.x, before = { ...x };
    x.amt = a; x.note = note; x.type = o.type; x.cat = o.cat; x.d = dateFrom(o.dv, x.d);
    if (o.receipt) x.receipt = o.receipt; else delete x.receipt;
    if (acc) x.acc = acc;
    if (x.type === 'in') delete x.split;
    closeSheet(); save(); render();
    return toast(K.budgetAlert(x) || 'Entry updated', () => { Object.keys(x).forEach(k => delete x[k]); Object.assign(x, before); save(); render(); });
  }
  const t = { id: uid(), type: o.type, amt: a, note, d: dateFrom(o.dv), cat: o.cat };
  if (acc) { t.acc = acc; S.la = acc === 'b' ? 'Bank' : 'Cash'; }
  if (o.receipt) t.receipt = o.receipt;
  if (o.type === 'out') S.lc = o.cat;
  S.tx.unshift(t);
  if (o.rep) {
    const day = +ymd(t.d).slice(-2), rule = { id: uid(), type: o.type, amt: a, note, cat: o.cat, acc: acc === 'b' ? 'b' : 'c', frequency: o.rep, day, next: ymd(t.d) };
    rule.next = K.advanceRecurring(rule); S.recurring.push(rule);
  }
  closeSheet(); ui.act.o = 0; save(); render();
  const alert = K.budgetAlert(t);
  toast((alert ? alert : (o.type === 'in' ? 'Income added' : 'Expense added')) + (o.rep ? ' and set to repeat' : ''), () => { S.tx = S.tx.filter(x => x !== t); if (o.rep) S.recurring.pop(); save(); render(); });
};
