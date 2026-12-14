/* Sheets and actions behind the data-act hooks. */
import * as K from './core.js';
import { S, fmt, r2, esc, uid, ymd, validDay, fromYmd, ck, left, paid, sum } from './core.js';
import { ACT, $, $$, ic, openSheet, closeSheet, toast, render, ui, push, pop, confirmBox, formSheet, money, fx, sheetBody } from './ui.js';
import * as St from './store.js';
import { save } from './store.js';
import { openEntry, dateFrom } from './entry.js';
import { txTitle, accTag } from './views.js';
import { lockMenu, setupLock } from './gates.js';

const commit = () => { save(); render(); };
const cur0 = () => ymd(Date.now());
const accField = (v = 'c', label = 'Account') => S.split ? [{ name: 'acc', label, type: 'chips', value: v, options: [['b', 'Bank'], ['c', 'Cash']] }] : [];
const del = (arr, item, label) => { const i = arr.indexOf(item); if (i < 0) return; arr.splice(i, 1); commit(); toast(label, () => { arr.splice(Math.min(i, arr.length), 0, item); commit(); }); };

/* ---------- theme ---------- */
export function applyTheme() {
  const m = St.meta(), h = document.documentElement, th = St.THEMES.some(t => t[0] === m.theme) ? m.theme : 'treasury', mode = m.mode || 'auto';
  h.dataset.theme = th; h.dataset.mode = mode === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : mode;
  const bg = getComputedStyle(h).getPropertyValue('--bg').trim(), t = $('meta[name=theme-color]'); if (t && bg) t.content = bg;
}
matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => { if ((St.meta().mode || 'auto') === 'auto') applyTheme(); });
ACT.themeSet = v => { St.setMeta({ theme: v }); applyTheme(); render(true); };
ACT.modeSet = v => { St.setMeta({ mode: v }); applyTheme(); render(true); };

/* ---------- transactions ---------- */
ACT.txOpen = id => {
  const t = S.tx.find(x => x.id == id); if (!t) return;
  const m = t.type === 'xf' || t.type === 'adj' ? null : K.catMeta(ck(t), t.type), plainT = t.type === 'xf' || t.type === 'adj';
  const rows = [['Date', new Date(t.d).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })], plainT ? null : ['Category', ck(t)], accTag(t) ? ['Account', accTag(t)] : null, t.rec ? ['Repeats', 'Added from a repeating entry'] : null, t.split?.length ? ['Shared with', t.split.join(', ')] : null].filter(Boolean);
  openSheet('<div class="detail"><div class="dh"><span class="ib lg"' + (m ? ' data-bg="' + m.color + '"' : '') + '>' + ic(m ? m.icon : t.type === 'xf' ? 'swap' : 'scale') + '</span><b>' + esc(txTitle(t)) + '</b><em class="amt big ' + K.tc(t) + '">' + (t.type === 'xf' ? fmt(t.amt) : K.fmtS(K.txv(t))) + '</em></div>' +
    '<dl>' + rows.map(([a, b]) => '<div><dt>' + a + '</dt><dd>' + esc(b) + '</dd></div>').join('') + '</dl>' + (t.receipt ? '<img class="rcp-big" alt="Receipt" src="' + t.receipt + '">' : '') +
    '<div class="grid2">' + (plainT ? '' : '<button class="btn" data-act="txEdit" data-a="' + t.id + '">' + ic('edit') + 'Edit</button><button class="btn" data-act="txDup" data-a="' + t.id + '">' + ic('copy') + 'Duplicate</button>') +
    (t.type === 'out' ? '<button class="btn" data-act="txSplit" data-a="' + t.id + '">' + ic('split') + 'Split bill</button>' : '') + '<button class="btn danger-o" data-act="txDel" data-a="' + t.id + '">' + ic('trash') + 'Delete</button></div></div>', { label: 'Entry details' });
};
ACT.txEdit = id => { const t = S.tx.find(x => x.id == id); if (t) openEntry(t.type, t); };
ACT.txDup = id => {
  const t = S.tx.find(x => x.id == id); if (!t) return; const c = { ...t, id: uid(), d: Date.now() }; delete c.receipt; delete c.split; delete c.rec;
  S.tx.unshift(c); closeSheet(); commit(); toast('Duplicated for today', () => { S.tx = S.tx.filter(x => x !== c); commit(); });
};
ACT.txDel = id => { const t = S.tx.find(x => x.id == id); if (!t) return; closeSheet(); del(S.tx, t, 'Entry deleted'); };
ACT.txSplit = id => {
  const t = S.tx.find(x => x.id == id); if (!t) return;
  openSheet('<form class="form" id="splitF" novalidate><h2>Split this expense</h2><p class="subt">' + esc(txTitle(t)) + ', ' + fmt(t.amt) + '. You are included in an equal split.</p><label class="fld"><span class="fl">Friends, one name per line</span><textarea name="f" rows="3" maxlength="600" autofocus>' + esc(K.splitNames(t.split).join('\n')) + '</textarea></label><textarea class="brk" readonly aria-label="Breakdown" rows="4"></textarea><div class="actions"><button type="button" class="btn quiet" data-act="closeSheet">Close</button><button class="btn primary" type="submit">Save and share</button></div></form>', { label: 'Split bill' });
  const f = $('#splitF'), out = $('.brk', f), upd = () => { const n = K.splitNames(f.f.value.split(/\r?\n/)); out.value = n.length ? txTitle(t) + ', ' + fmt(t.amt) + ' total\n' + K.billShares(t.amt, ['You', ...n]).map(s => s.name + ': ' + fmt(s.amount)).join('\n') : ''; return n; };
  f.oninput = upd; upd();
  f.onsubmit = async e => { e.preventDefault(); const n = upd(); if (!n.length) return toast('Add at least one friend'); t.split = n; save(); share('Bill split', out.value, 'Split copied'); };
};
export async function share(title, text, copied) {
  try { if (navigator.share) await navigator.share({ title, text }); else if (navigator.clipboard) { await navigator.clipboard.writeText(text); toast(copied || 'Copied'); } else toast('Select the text to copy it'); }
  catch (e) { if (e.name !== 'AbortError') toast('Could not share. Select the text to copy it'); }
}

/* ---------- budgets ---------- */
ACT.budgetNew = arg => budgetForm(-1, arg);
ACT.budgetEdit = i => budgetForm(+i);
function budgetForm(i, arg = '') {
  const prev = S.budgets[i], [pc, pl] = String(arg).split(':'), used = S.budgets.filter((b, k) => k !== i).map(b => b.category);
  const cats = K.catList('out').filter(c => !used.includes(c));
  if (!cats.length) return toast('Every category already has a budget');
  const form = formSheet({ title: prev ? 'Edit budget' : 'New budget', sub: 'A limit for one category each month. You get a heads-up at 80% and when it is reached.',
    fields: [{ name: 'category', label: 'Category', type: 'select', value: prev ? prev.category : (cats.includes(pc) ? pc : cats[0]), options: cats.map(c => [c, c]) }, { name: 'limit', label: 'Monthly limit (' + S.cur + ')', type: 'number', value: prev ? prev.limit : (pl || ''), ph: '0' }],
    extra: prev ? '<button type="button" class="btn danger-o wide" data-act="budgetDel" data-a="' + i + '">Remove budget</button>' : '',
    submit: d => { const limit = money(d.limit); if (!K.validAmount(limit)) return 'Enter a limit above zero.'; const b = { category: d.category, limit }; if (prev) S.budgets[i] = b; else S.budgets.push(b); commit(); } });
}
ACT.budgetDel = i => { const b = S.budgets[+i]; closeSheet(); if (b) del(S.budgets, b, 'Budget removed'); };

/* ---------- bills / repeating entries ---------- */
ACT.billNew = () => billForm(-1);
ACT.billOpen = i => billForm(+i);
function billForm(i) {
  const p = S.recurring[i];
  formSheet({ title: p ? 'Edit repeating entry' : 'New repeating entry', sub: 'Recorded for you every time it falls due.', onChange: (f, n) => { if (n === 'type') f.elements.cat.innerHTML = K.catList(f.elements.type.value).map(c => '<option>' + esc(c) + '</option>').join(''); },
    fields: [{ name: 'type', label: 'Type', type: 'chips', value: p?.type || 'out', options: [['out', 'Expense'], ['in', 'Income']] }, { name: 'note', label: 'Description', type: 'text', value: p?.note || '', ph: 'e.g. Rent' }, { name: 'amt', label: 'Amount (' + S.cur + ')', type: 'number', value: p?.amt || '' },
      { name: 'cat', label: 'Category', type: 'select', value: p?.cat || 'Bills', options: K.catList(p?.type || 'out').map(c => [c, c]) }, { name: 'frequency', label: 'Repeats', type: 'chips', value: p?.frequency || 'monthly', options: [['monthly', 'Every month'], ['weekly', 'Every week']] },
      { name: 'next', label: 'Next date', type: 'date', value: p?.next || cur0(), min: cur0() }, ...accField(p?.acc || 'c')],
    extra: p ? '<div class="grid2"><button type="button" class="btn" data-act="billSkip" data-a="' + i + '">Skip next</button><button type="button" class="btn danger-o" data-act="billStop" data-a="' + i + '">Stop repeating</button></div>' : '',
    submit: d => {
      const amt = money(d.amt), note = K.nameOf(d.note);
      if (!note || !K.validAmount(amt) || !validDay(d.next) || d.next < cur0()) return 'Check the description, amount and next date.';
      const day = p && p.next === d.next ? p.day : +d.next.slice(-2);
      const r = { id: p?.id ?? uid(), amt, note, type: d.type, cat: d.cat, frequency: d.frequency, next: d.next, day, acc: d.acc === 'b' ? 'b' : 'c' };
      if (p) S.recurring[i] = r; else S.recurring.push(r);
      K.postRecurring(); commit();
    } });
}
ACT.billSkip = i => { const r = S.recurring[+i]; if (!r) return; r.next = K.advanceRecurring(r); closeSheet(); commit(); toast('Skipped. Next one is ' + K.shortDate(fromYmd(r.next))); };
ACT.billStop = async i => { const r = S.recurring[+i]; closeSheet(); if (r) del(S.recurring, r, 'Stopped. Earlier entries stay'); };

/* ---------- goals ---------- */
ACT.goalNew = () => goalForm(-1);
ACT.goalEdit = i => goalForm(+i);
function goalForm(i) {
  const gs = K.savingsGoals(), p = gs[i];
  formSheet({ title: p ? 'Edit goal' : 'New goal', fields: [{ name: 'name', label: 'What are you saving for?', type: 'text', value: p?.name || '', ph: 'e.g. New phone' }, { name: 'target', label: 'Target (' + S.cur + ')', type: 'number', value: p?.target || '' }, { name: 'saved', label: 'Saved so far (' + S.cur + ')', type: 'number', value: p?.saved ?? 0 }],
    extra: p ? '<button type="button" class="btn danger-o wide" data-act="goalDel" data-a="' + i + '">Remove goal</button>' : '',
    submit: d => { const name = K.nameOf(d.name), target = money(d.target), saved = money(d.saved || 0); if (!name || !K.validAmount(target) || !(saved >= 0)) return 'Check the name, target and saved amount.'; const g = { id: p?.id ?? uid(), name, target, saved }; if (p) gs[i] = g; else gs.push(g); commit(); } });
}
ACT.goalDel = i => { const g = K.savingsGoals()[+i]; closeSheet(); if (g) del(K.savingsGoals(), g, 'Goal removed'); };
ACT.goalAdd = i => {
  const g = K.savingsGoals()[+i]; if (!g) return;
  formSheet({ title: 'Add to ' + g.name, sub: fmt(g.target - g.saved > 0 ? g.target - g.saved : 0) + ' to go.', cta: 'Add savings',
    fields: [{ name: 'amt', label: 'Amount (' + S.cur + ')', type: 'number', value: '' }, { name: 'take', type: 'toggle', label: 'Also take it out of my balance', hint: 'Records an expense so your available balance drops.', value: false }, ...accField('c', 'Take from')],
    submit: d => { const a = money(d.amt); if (!K.validAmount(a)) return 'Enter an amount above zero.'; g.saved = r2(Math.min(999999999, g.saved + a)); if (d.take) S.tx.unshift({ id: uid(), type: 'out', amt: a, note: 'Saved for ' + g.name, d: Date.now(), cat: 'Other', ...(S.split ? { acc: d.acc === 'b' ? 'b' : 'c' } : {}) }); commit(); toast(g.saved >= g.target ? 'Goal reached. Well done!' : 'Added ' + fmt(a)); } });
};

/* ---------- people ---------- */
ACT.peopleSeg = v => { ui.plan.seg = v; render(true); };
ACT.personNew = () => debtForm(null);
function debtForm(x) {
  formSheet({ title: x ? 'Edit ' + x.who : 'New loan or borrow', fields: [...(x ? [] : [{ name: 'dir', label: 'What happened?', type: 'chips', value: ui.plan.seg, options: [['lent', 'I lent'], ['borrowed', 'I borrowed']] }]),
      { name: 'who', label: 'Who?', type: 'text', value: x?.who || '', ph: 'Name' }, { name: 'amt', label: 'Amount (' + S.cur + ')', type: 'number', value: x?.amt || '' }, { name: 'due', label: 'Due date (optional)', type: 'date', value: validDay(x?.due) ? x.due : '' }, ...(x ? [] : accField('c'))],
    submit: d => {
      const who = K.nameOf(d.who), amt = money(d.amt); if (!who) return 'Add a name.'; if (!K.validAmount(amt)) return 'Enter an amount above zero.';
      if (x) { if (amt < paid(x) - .004) return 'Can’t be less than the ' + fmt(paid(x)) + ' already paid.'; x.who = who; x.amt = amt; if (validDay(d.due)) x.due = d.due; else delete x.due; commit(); return; }
      const dx = { id: uid(), dir: d.dir, who, amt, paid: [], d: Date.now(), acc: S.split ? (d.acc === 'b' ? 'b' : 'c') : undefined }; if (validDay(d.due)) dx.due = d.due; if (!dx.acc) delete dx.acc;
      S.debts.unshift(dx); ui.plan.seg = d.dir; commit(); toast(d.dir === 'lent' ? 'Balance reduced by ' + fmt(amt) : 'Balance increased by ' + fmt(amt));
    } });
}
ACT.personOpen = id => {
  const x = S.debts.find(d => d.id == id); if (!x) return; const r = left(x), lent = x.dir === 'lent';
  openSheet('<div class="detail"><div class="dh"><span class="av lg">' + esc((x.who || '?').trim().charAt(0).toUpperCase()) + '</span><b>' + esc(x.who) + '</b><em class="amt big ' + (lent ? 'in' : 'out') + '">' + (r ? fmt(r) + (lent ? ' owed to you' : ' you owe') : 'Settled') + '</em></div>' +
    '<dl><div><dt>Total</dt><dd>' + fmt(x.amt) + '</dd></div><div><dt>Started</dt><dd>' + K.dl(x.d) + '</dd></div>' + (validDay(x.due) ? '<div><dt>Due</dt><dd>' + K.shortDate(fromYmd(x.due)) + '</dd></div>' : '') + '</dl>' +
    '<h3 class="mh">Payments</h3>' + (x.paid.length ? '<div class="mini-list">' + x.paid.map(p => '<p><span>' + K.dl(p.d) + '</span><b>' + fmt(p.amt) + '</b></p>').join('') + '</div>' : '<p class="mut">No payments yet.</p>') +
    '<div class="grid2">' + (r ? '<button class="btn primary" data-act="personPay" data-a="' + x.id + '">' + (lent ? 'Got payment' : 'Record payment') + '</button>' : '') + (r && lent ? '<button class="btn" data-act="personRemind" data-a="' + x.id + '">' + ic('share') + 'Remind</button>' : '') + '<button class="btn" data-act="personEdit" data-a="' + x.id + '">' + ic('edit') + 'Edit</button><button class="btn danger-o" data-act="personDel" data-a="' + x.id + '">' + ic('trash') + 'Delete</button></div></div>', { label: x.who });
};
ACT.personEdit = id => { const x = S.debts.find(d => d.id == id); if (x) debtForm(x); };
ACT.personDel = id => { const x = S.debts.find(d => d.id == id); closeSheet(); if (x) del(S.debts, x, 'Removed ' + x.who); };
ACT.personRemind = id => { const x = S.debts.find(d => d.id == id); if (x) { closeSheet(); share('Reminder', 'Hi ' + x.who + ', a friendly reminder about the ' + fmt(left(x)) + ' I lent you' + (validDay(x.due) ? ' (due ' + K.shortDate(fromYmd(x.due)) + ')' : '') + '. Thank you!', 'Message copied'); } };
ACT.personPay = id => {
  const x = S.debts.find(d => d.id == id); if (!x) return; const lent = x.dir === 'lent';
  formSheet({ title: lent ? x.who + ' paid you' : 'Pay ' + x.who, sub: fmt(left(x)) + ' left to settle.', cta: 'Record payment', fields: [{ name: 'amt', label: 'Amount (' + S.cur + ')', type: 'number', value: left(x) }, ...accField('c', lent ? 'Received in' : 'Paid from')],
    submit: d => { const a = money(d.amt); if (!K.validAmount(a)) return 'Enter an amount above zero.'; if (a > left(x) + .004) return 'Only ' + fmt(left(x)) + ' left to settle.'; const p = { amt: a, d: Date.now() }; if (S.split) p.acc = d.acc === 'b' ? 'b' : 'c'; x.paid.push(p); commit(); toast(lent ? 'Balance up ' + fmt(a) : 'Balance down ' + fmt(a)); } });
};

/* ---------- wishlist ---------- */
ACT.buyNew = () => buyForm(null);
ACT.buyOpen = id => { const b = S.buys.find(x => x.id == id); if (b) buyForm(b); };
function buyForm(b) {
  formSheet({ title: b ? 'Edit item' : 'Add to wishlist', fields: [{ name: 'name', label: 'What do you want?', type: 'text', value: b?.name || '' }, { name: 'amt', label: b?.done ? 'Price paid' : 'Estimated price (' + S.cur + ')', type: 'number', value: b ? (b.done ? b.cost : b.est) : '' }],
    extra: b ? '<button type="button" class="btn danger-o wide" data-act="buyDel" data-a="' + b.id + '">Delete item</button>' : '',
    submit: d => { const name = K.nameOf(d.name), a = money(d.amt || 0); if (!name) return 'Add a name.'; if (!(a >= 0)) return 'Check the price.'; if (b) { b.name = name; if (b.done) b.cost = a; else b.est = a; } else S.buys.push({ id: uid(), name, est: a, done: 0 }); commit(); } });
}
ACT.buyDel = id => { const b = S.buys.find(x => x.id == id); closeSheet(); if (b) del(S.buys, b, 'Item deleted'); };
ACT.buyBought = id => {
  const b = S.buys.find(x => x.id == id); if (!b) return;
  formSheet({ title: 'How much did it cost?', cta: 'Mark as bought', fields: [{ name: 'amt', label: 'Price paid (' + S.cur + ')', type: 'number', value: b.est || '' }, { name: 'exp', type: 'toggle', label: 'Also add to my expenses', value: true }, ...accField('c', 'Paid from')],
    submit: d => { const a = money(d.amt); if (!K.validAmount(a)) return 'Enter the price paid.'; b.done = 1; b.cost = a; if (d.exp) { b.exp = 1; S.tx.unshift({ id: uid(), type: 'out', amt: a, note: b.name, d: Date.now(), cat: 'Shopping', ...(S.split ? { acc: d.acc === 'b' ? 'b' : 'c' } : {}) }); } commit(); toast(d.exp ? 'Bought and added to expenses' : 'Marked as bought'); } });
};

/* ---------- notes ---------- */
ACT.noteNew = () => noteForm(null);
ACT.noteOpen = id => { const n = S.notes.find(x => x.id == id); if (n) noteForm(n); };
function noteForm(n) {
  formSheet({ title: n ? 'Edit note' : 'New note', fields: [{ name: 't', label: 'Note', type: 'area', value: n?.t || '', ph: 'e.g. Pay the electricity bill', max: 200 }, { name: 'due', label: 'Remind me on (optional)', type: 'date', value: n?.due ? ymd(n.due) : '', min: cur0() }],
    extra: n ? '<button type="button" class="btn danger-o wide" data-act="noteDel" data-a="' + n.id + '">Delete note</button>' : '',
    submit: d => { const t = K.clip(d.t, 200); if (!t) return 'Write something first.'; const due = validDay(d.due) ? fromYmd(d.due, 9) : 0; if (n) { n.t = t; n.due = due; } else S.notes.unshift({ id: uid(), t, due, done: 0, c: Date.now() }); commit(); } });
}
ACT.noteDel = id => { const n = S.notes.find(x => x.id == id); closeSheet(); if (n) del(S.notes, n, 'Note deleted'); };
ACT.noteDone = id => { const n = S.notes.find(x => x.id == id); if (n) { n.done = n.done ? 0 : 1; commit(); } };
ACT.notesClear = () => { S.notes = S.notes.filter(n => !n.done); commit(); };

/* ---------- categories ---------- */
ACT.catNew = type => catForm(type, null);
ACT.catEdit = a => { const i = a.indexOf(':'), type = a.slice(0, i), name = a.slice(i + 1), c = S.categories.find(x => x.type === type && x.name === name); if (c) catForm(type, c); };
function catForm(type, c) {
  formSheet({ title: c ? 'Edit category' : 'New category', fields: [{ name: 'name', label: 'Name', type: 'text', value: c?.name || '', max: 24 }, { name: 'icon', label: 'Icon', type: 'chips', value: c?.icon || 'more', options: [['more', '@more'], ...K.PICK_ICONS.map(i => [i, '@' + i])] }],
    extra: c ? '<button type="button" class="btn danger-o wide" data-act="catDel" data-a="' + type + ':' + esc(c.name) + '">Delete category</button>' : '',
    submit: d => {
      const name = K.nameOf(d.name); if (!name) return 'Enter a name.';
      if ((!c || c.name.toLowerCase() !== name.toLowerCase()) && K.catList(type).some(x => x.toLowerCase() === name.toLowerCase())) return 'That category already exists.';
      const icon = d.icon !== 'more' ? d.icon : undefined;
      if (c) { const old = c.name; if (old !== name) { S.tx.forEach(t => { if (t.cat === old && (t.type === type)) t.cat = name; }); S.budgets.forEach(b => { if (type === 'out' && b.category === old) b.category = name; }); S.recurring.forEach(r => { if (r.type === type && r.cat === old) r.cat = name; }); } c.name = name; if (icon) c.icon = icon; else delete c.icon; }
      else S.categories.push(icon ? { name, type, icon } : { name, type });
      commit();
    } });
}
ACT.catDel = async a => { const i = a.indexOf(':'), type = a.slice(0, i), name = a.slice(i + 1), c = S.categories.find(x => x.type === type && x.name === name); closeSheet(); if (c) del(S.categories, c, 'Category deleted. Past entries keep their label'); };

/* ---------- profile ---------- */
ACT.profileEdit = () => {
  formSheet({ title: 'Profile', fields: [{ name: 'name', label: 'Your name', type: 'text', value: S.name, max: 20, ph: 'e.g. Ravindu' }],
    extra: '<div class="grid2"><button type="button" class="btn" data-act="photoPick">' + ic('camera') + (K.okPic(S.pic) ? 'Change photo' : 'Add photo') + '</button>' + (K.okPic(S.pic) ? '<button type="button" class="btn danger-o" data-act="photoDel">Remove photo</button>' : '') + '</div><input type="file" id="pf" accept="image/*" hidden><p class="mut">Your photo stays on this phone.</p>',
    submit: d => { S.name = K.clip(d.name, 20); commit(); } });
};
ACT.photoPick = () => $('#pf').click();
ACT.photoDel = () => { S.pic = ''; closeSheet(); commit(); };
document.addEventListener('change', e => {
  if (e.target.id !== 'pf' || !e.target.files[0]) return; const file = e.target.files[0]; e.target.value = '';
  if (!/^image\//.test(file.type)) return toast('Please choose a photo');
  const url = URL.createObjectURL(file), im = new Image();
  im.onload = () => { const z = 256, c = document.createElement('canvas'), m = Math.min(im.width, im.height); c.width = c.height = z; c.getContext('2d').drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, z, z); URL.revokeObjectURL(url); S.pic = c.toDataURL('image/jpeg', .82); closeSheet(); commit(); toast('Photo updated'); };
  im.onerror = () => { URL.revokeObjectURL(url); toast('Could not read that photo'); }; im.src = url;
});

/* ---------- money settings ---------- */
const CL = K.CL;
ACT.curSet = () => {
  const known = CL.some(c => c[0] === S.cur);
  formSheet({ title: 'Currency', sub: 'Only changes how amounts are shown. Nothing is converted.', onChange: (f, n) => { if (n === 'cur') f.elements.other.closest('.fld').hidden = f.elements.cur.value !== '__c'; },
    fields: [{ name: 'cur', label: 'Currency', type: 'select', value: known ? S.cur : '__c', options: [...CL.map(c => [c[0], c[0] + '  ' + c[1]]), ['__c', 'Other…']] }, { name: 'other', label: 'Your symbol (up to 5 characters)', type: 'text', max: 5, value: known ? '' : S.cur, ph: 'e.g. NPR' }],
    submit: d => { const v = d.cur === '__c' ? K.cleanCur(d.other) : d.cur; if (d.cur === '__c' && !d.other.trim()) return 'Type your currency symbol.'; S.cur = v; commit(); } });
  const f = $('#sheet form'); f.elements.other.closest('.fld').hidden = known;
};
ACT.startSet = () => {
  formSheet({ title: 'Month starts on day', sub: 'Many people start their month on payday. Months shorter than this start on their last day.', fields: [{ name: 'd', label: 'Day of the month', type: 'select', value: S.start, options: Array.from({ length: 31 }, (_, i) => [i + 1, i + 1 + (i ? '' : ' (calendar month)')]) }],
    submit: d => { S.start = Math.min(31, Math.max(1, +d.d || 1)); commit(); toast('Your month now starts on day ' + S.start); } });
};
ACT.acctSet = () => {
  if (S.split) return confirmBox({ title: 'Go back to one total?', body: 'Bank and cash merge into a single balance. Your total stays the same.', cta: 'Merge' }).then(ok => { if (ok) { S.split = 0; commit(); toast('Merged. Your total is unchanged'); } });
  const t = K.bal();
  formSheet({ title: 'Track bank and cash', sub: 'You have ' + fmt(r2(t)) + ' in total. How much of it is in your bank account? The rest counts as cash. After this you choose Bank or Cash for each entry.', cta: 'Start', fields: [{ name: 'b', label: 'In the bank (' + S.cur + ')', type: 'number', value: '', ph: '0' }],
    submit: d => { const a = d.b === '' ? NaN : money(d.b); if (!(a >= 0)) return 'Enter your bank amount (0 if none).'; if (a > Math.max(t, 0) + .004) return 'That is more than your total of ' + fmt(r2(t)) + '.'; S.sb = r2(a - sum(S.tx, K.bk1) - sum(K.flows().filter(q => q.a === 'b'), q => q.v)); S.split = 1; commit(); toast('Bank ' + fmt(r2(a)) + ', cash ' + fmt(r2(t - a))); } });
};

/* ---------- security settings ---------- */
ACT.lockOpen = () => St.hasLock() ? lockMenu() : setupLock();
ACT.autolockSet = () => formSheet({ title: 'Lock after leaving the app', sub: 'The app also locks after 5 minutes without use.', fields: [{ name: 'v', label: 'Lock', type: 'select', value: S.autolock, options: [[0, 'Right away'], [30, '30 seconds'], [60, '1 minute'], [300, '5 minutes'], [900, '15 minutes']] }], submit: d => { S.autolock = +d.v; commit(); } });
document.addEventListener('change', e => {
  const n = e.target.dataset && e.target.dataset.chg; if (!n) return;
  if (n === 'hideOpen') S.hideOpen = e.target.checked ? 1 : 0; else if (n === 'shield') S.shield = e.target.checked ? 1 : 0;
  save(); toast('Saved');
});

/* ---------- data: backup, restore, snapshots, export, reset ---------- */
ACT.bkdSet = () => formSheet({ title: 'Backup reminder', fields: [{ name: 'v', label: 'Remind me', type: 'select', value: S.bkd, options: [[0, 'Never'], [3, 'Every 3 days'], [7, 'Every week'], [30, 'Every month']] }], submit: d => { S.bkd = +d.v; S.bkz = 0; commit(); } });
async function deliver(file) {
  const f = (() => { try { return new File([file.text], file.name, { type: file.type }); } catch (e) { return null; } })();
  if (f && navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: 'Pocket Ledger backup' }); return true; } catch (e) { if (e && e.name === 'AbortError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([file.text], { type: file.type })); a.download = file.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4e3); return true;
}
ACT.backup = () => {
  const lock = St.hasLock();
  formSheet({ title: 'Back up your data', sub: 'Saves one file you can keep in Drive, Files or WhatsApp. It is the only protection if this phone is lost or its data is cleared.', cta: 'Save backup',
    fields: [{ name: 'pw', type: 'toggle', label: 'Protect with a password', hint: lock ? 'Recommended: anyone who gets the file can read it otherwise.' : 'Anyone who gets the file can read it unless you set a password.', value: lock }, { name: 'p1', label: 'Backup password (8+ characters)', type: 'password', max: 64, value: '' }],
    submit: async d => {
      let pw = ''; if (d.pw) { pw = d.p1; if (pw.length < 8) return 'Use at least 8 characters for the password.'; }
      const file = await St.makeBackup(self.APP_VER, pw); if (await deliver(file)) { S.bk = Date.now(); S.bkz = 0; commit(); toast('Backup saved'); }
    } });
};
ACT.restore = () => $('#rf').click();
document.addEventListener('change', async e => {
  if (e.target.id !== 'rf') return; const fl = e.target.files[0]; e.target.value = ''; if (!fl) return;
  if (fl.size > 25e6) return toast('That file is too large');
  const text = await fl.text(), apply = async pw => {
    try { const data = await St.readBackup(text, pw); const prev = K.snapshot(); K.setState({ ...JSON.parse(K.snapshot()), ...data, tips: S.tips }); commit(); toast('Backup restored', () => { K.setState(JSON.parse(prev)); commit(); }); return true; }
    catch (x) { return x.message === 'password' ? 'password' : 'invalid'; }
  };
  if (St.isEncryptedBackup(text)) formSheet({ title: 'Backup password', fields: [{ name: 'p', label: 'Password', type: 'password', max: 64, value: '' }], cta: 'Restore', submit: async d => { const r = await apply(d.p); if (r === 'password') return 'That password does not open this backup.'; if (r === 'invalid') return 'That file is not a valid backup.'; } });
  else { const r = await apply(''); if (r === 'invalid') toast('That file is not a valid backup'); }
});
ACT.snapshots = async () => {
  const list = await St.listSnapshots();
  openSheet('<div class="cfm"><h2>Recover an earlier version</h2><p>Pocket Ledger quietly keeps a copy each day for 5 days, without photos. Use this if something was deleted by mistake.</p>' + (list.length ? '<div class="list inset">' + list.map(s => '<button class="row" data-act="snapRestore" data-a="' + s.ts + '"><span class="rt"><b>' + esc(new Date(s.ts).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'short' })) + '</b><small>' + s.entries + ' entries, ' + s.debts + ' loans</small></span>' + ic('right', 'chev') + '</button>').join('') + '</div>' : '<p class="mut">No snapshots yet. The first one is saved after you add some data.</p>') + '<button class="btn quiet" data-act="closeSheet">Close</button></div>', { cls: 'small' });
};
ACT.snapRestore = async ts => {
  if (!await confirmBox({ title: 'Go back to this version?', body: 'Everything after it will be replaced. You can undo for a few seconds.', cta: 'Restore it' })) return;
  const prev = K.snapshot(); await St.restoreSnapshot(+ts); render(); toast('Restored', () => { K.setState(JSON.parse(prev)); commit(); });
};
ACT.exportCsv = () => {
  const url = URL.createObjectURL(new Blob([K.entriesCSV(K.matching({}), S.cur)], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a');
  a.href = url; a.download = 'pocket-ledger-' + ymd(Date.now()) + '.csv'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4e3);
  toast('CSV saved. It is not password protected');
};
ACT.exportPrint = () => {
  const s = document.createElement('section'); s.id = 'printEntries';
  s.innerHTML = '<h1>Pocket Ledger entries</h1><p>' + esc(S.name || '') + ' · printed ' + ymd(Date.now()) + '</p><table><thead><tr><th>Date</th><th>Type</th><th>Category</th><th>Note</th><th>Amount</th></tr></thead><tbody>' + K.matching({}).map(t => '<tr><td>' + ymd(t.d) + '</td><td>' + esc(t.type) + '</td><td>' + esc(t.cat || '') + '</td><td>' + esc(t.note || '') + '</td><td>' + fmt(t.amt) + '</td></tr>').join('') + '</tbody></table>';
  document.body.append(s); try { window.print(); } finally { s.remove(); }
};
const RS = {
  out: ['Spending entries', 'Removes every expense. Income, debts and balance adjustments stay.', () => { S.tx = S.tx.filter(t => t.type !== 'out'); }],
  in: ['Income entries', 'Removes every income entry.', () => { S.tx = S.tx.filter(t => t.type !== 'in'); }],
  debts: ['People and loans', 'Removes everyone you lent to or borrowed from.', () => { S.debts = []; }],
  buys: ['Wishlist', 'Clears bought and waiting items.', () => { S.buys = []; }],
  base: ['Starting balance and adjustments', 'Clears the carried-over balance, month-end adjustments and old monthly totals. Use it if the carried amount looks wrong.', () => { S.base = 0; S.sb = 0; S.hist = {}; S.closed = []; S.tx = S.tx.filter(t => t.type !== 'adj'); }],
  all: ['Everything', 'Deletes all entries, people, plans and notes. Currency, month start and your lock stay.', () => { Object.assign(S, { tx: [], debts: [], buys: [], notes: [], base: 0, sb: 0, split: 0, hist: {}, closed: [], categories: [], budgets: [], recurring: [], goals: [], legacy: undefined }); }]
};
ACT.resetOpen = () => openSheet('<div class="cfm"><h2>Reset data</h2><p>Each reset asks you to confirm and can be undone for a few seconds. Saving a backup first is a good idea.</p><div class="list inset">' + Object.keys(RS).map(k => '<button class="row' + (k === 'all' ? ' dng' : '') + '" data-act="resetDo" data-a="' + k + '"><span class="rt"><b>' + RS[k][0] + '</b><small>' + RS[k][1] + '</small></span></button>').join('') + '</div><button class="btn quiet" data-act="closeSheet">Cancel</button></div>', { cls: 'small' });
ACT.resetDo = async k => {
  if (!await confirmBox({ title: k === 'all' ? 'Reset everything?' : 'Reset ' + RS[k][0].toLowerCase() + '?', body: RS[k][1], cta: k === 'all' ? 'Delete everything' : 'Reset', danger: true })) return;
  const b = K.snapshot(); RS[k][2](); commit(); toast('Reset done', () => { K.setState(JSON.parse(b)); commit(); });
};

/* ---------- about ---------- */
export function whatsNew(done) {
  openSheet('<div class="cfm"><h2>What’s new in ' + esc(self.APP_VER) + '</h2><ul class="gl">' + self.WHATS_NEW.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul><button class="btn primary" data-act="closeSheet" autofocus>Got it</button></div>', { cls: 'small', onClose: () => { S.seen = self.APP_VER; save(); if (done) done(); } });
}
ACT.whatsNew = () => whatsNew();
ACT.feedback = () => {
  const on = /^[a-z0-9]+$/i.test(self.FEEDBACK_FORM_ID || '');
  formSheet({ title: 'Send feedback', sub: on ? 'Report a problem, suggest an idea or leave a review. Only what you write here is sent.' : 'Feedback isn’t switched on yet in this build.', cta: 'Send',
    fields: [{ name: 'type', label: 'Type', type: 'select', value: 'Suggestion', options: ['Problem report', 'Suggestion', 'Review', 'Privacy question', 'Other'].map(x => [x, x]) }, { name: 'message', label: 'Message', type: 'area', rows: 4, max: 2000, value: '' }, { name: 'email', label: 'Your email (optional, for a reply)', type: 'text', max: 254, value: '' }],
    submit: async d => {
      if (!on) return 'Feedback is not available right now.'; const msg = d.message.trim(); if (!msg) return 'Write a message first.';
      const fd = new FormData(); fd.set('type', d.type); fd.set('message', msg); if (d.email.trim()) fd.set('email', d.email.trim()); fd.set('app_version', self.APP_VER);
      try { const r = await fetch('https://formspree.io/f/' + self.FEEDBACK_FORM_ID, { method: 'POST', headers: { Accept: 'application/json' }, body: fd, credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw 0; toast('Thank you. Feedback sent'); }
      catch (x) { return 'Could not send. Check your connection and try again.'; }
    } });
};
ACT.exportNote = () => 0;

/* ---------- month-end check ---------- */
export function monthClose() {
  const p = K.pendingClose(); if (p == null) return false;
  const split = !!S.split, eb = r2(K.bank()), ec = r2(K.cash()), eT = r2(K.bal());
  const name = new Date(p).toLocaleDateString('en', { month: 'long' });
  const fields = split ? [{ name: 'b', label: 'Bank: recorded ' + fmt(eb), type: 'number', value: eb }, { name: 'c', label: 'Cash: recorded ' + fmt(ec), type: 'number', value: ec }] : [{ name: 't', label: 'Recorded balance ' + fmt(eT), type: 'number', value: eT }];
  formSheet({ title: name + ' is over. Does your balance match?', sub: 'Check what you really have. If it differs, the gap is saved as an adjustment so the new month starts right.', cta: 'Confirm', fields,
    extra: '<p class="mut">Not now? Close this and it will ask again next time.</p>',
    submit: d => {
      const when = K.per()[0] - 1, adj = (v, rec, acc, note) => { const x = money(v), g = r2(x - rec); if (!Number.isFinite(x) || x < -999999999) return false; if (g) S.tx.unshift({ id: uid(), type: 'adj', amt: g, note, acc, d: when }); return true; };
      if (split) { if (!adj(d.b, eb, 'b', 'Bank adjustment') || !adj(d.c, ec, 'c', 'Cash adjustment')) return 'Enter both amounts.'; } else if (!adj(d.t, eT, undefined, 'Balance adjustment')) return 'Enter your balance.';
      S.closed.push(p); commit(); toast('Month closed');
    } });
  return true;
}

/* ---------- navigation ---------- */
ACT.go = t => { ui.tab = t; if (ui.sub) pop(); else render(); };
ACT.subOpen = s => push(s);
ACT.back = () => pop();
ACT.settingsOpen = () => push('settings');
ACT.hideToggle = () => { K.setMasked(!K.isMasked()); render(true); };
ACT.actFind = () => { const A = ui.act; A.find = !A.find; if (!A.find) { A.q = ''; A.type = ''; A.cat = ''; A.all = false; } render(true); setTimeout(() => $('#actQ')?.focus(), 30); };
ACT.actPrev = () => { ui.act.o++; render(true); };
ACT.actNext = () => { ui.act.o = Math.max(0, ui.act.o - 1); render(true); };
ACT.actType = v => { ui.act.type = v; ui.act.find = true; render(true); };
ACT.actAll = () => { ui.act.all = !ui.act.all; ui.act.find = true; render(true); };
ACT.actClear = () => { Object.assign(ui.act, { q: '', type: '', cat: '', all: false, find: false }); render(true); };
ACT.insRange = n => { ui.ins.n = +n; render(true); };
ACT.insCat = c => { Object.assign(ui.act, { o: 0, q: '', type: 'out', cat: c, find: true, all: ui.ins.n > 1 }); ui.tab = 'activity'; render(); };
ACT.stripDay = i => {
  const pd = K.periodDays(0), d = pd.days[+i]; if (!d) return; $$('.strip .sb').forEach(b => b.classList.toggle('sel', b.dataset.a === String(i)));
  $('#stripCap').textContent = new Date(d.d).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'short' }) + ': ' + (d.future ? 'not here yet' : 'spent ' + fmt(d.out)) + (d.inc ? ', income ' + fmt(d.inc) : '') + (!d.future && pd.plan > 0 ? (d.out > pd.plan ? ', above the line' : ', within the line') : '');
};
ACT.heatDay = i => { const pd = K.periodDays(0), d = pd.days[+i]; if (!d) return; $$('.heat .hc').forEach(b => b.classList.toggle('sel', b.dataset.a === String(i))); $('#heatCap').textContent = new Date(d.d).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'short' }) + ': ' + (d.future ? 'not here yet' : 'spent ' + fmt(d.out)); };
ACT.flowSel = i => { const ms = K.monthly(ui.ins.n === 12 ? 12 : 6), m = ms[+i]; if (!m) return; $$('.fg').forEach(g => g.classList.toggle('sel', g.dataset.a === String(i))); $('#flowCap').textContent = new Date(m.start).toLocaleDateString('en', { month: 'long', year: 'numeric' }) + ': in ' + fmt(m.inc) + ', spent ' + fmt(m.out); };
document.addEventListener('input', e => { if (e.target.id === 'actQ') { ui.act.q = e.target.value; clearTimeout(ACT._qt); ACT._qt = setTimeout(() => { const p = e.target.selectionStart; render(true); const q = $('#actQ'); if (q) { q.focus(); q.setSelectionRange(p, p); } }, 220); } });
document.addEventListener('change', e => { if (e.target.id === 'actCat') { ui.act.cat = e.target.value; ui.act.find = true; render(true); } });
