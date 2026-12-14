/* Pocket Ledger: start-up, rendering, events, auto-lock. */
import * as K from './core.js';
import { S } from './core.js';
import { ACT, $, $$, ui, fx, setRender, render, toast, closeSheet, push, ic } from './ui.js';
import * as V from './views.js';
import './entry.js';
import { applyTheme, monthClose, whatsNew } from './forms.js';
import * as G from './gates.js';
import * as St from './store.js';

/* ---------- navigation bar ---------- */
const tab = (t, icon, label) => '<button type="button" data-act="go" data-a="' + t + '" data-tab="' + t + '"><span>' + ic(icon) + '</span>' + label + '</button>';
$('#nav').innerHTML = tab('home', 'home', 'Home') + tab('activity', 'activity', 'Activity') + '<button type="button" class="fab" data-act="addEntry" data-a="out" aria-label="Add entry">' + ic('add') + '</button>' + tab('insights', 'insights', 'Insights') + tab('plan', 'plan', 'Plan');

/* ---------- render ---------- */
function paint(keep) {
  const view = $('#view'), top = view.scrollTop;
  if (!St.isReady()) return;
  let html;
  try { html = ui.sub ? V.SUBS[ui.sub]() : V.PAGES[ui.tab](); }
  catch (e) { console.error(e); html = '<div class="card"><b>Something went wrong on this screen.</b><p class="mut">Your saved data was not changed.</p><button class="btn primary" data-act="go" data-a="home">Go to Home</button></div>'; }
  view.innerHTML = html; view.dataset.page = ui.sub || ui.tab; fx(view);
  $$('#nav [data-tab]').forEach(b => { const on = b.dataset.tab === ui.tab; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  view.scrollTop = keep ? top : 0;
  if (ui.sub === 'settings') St.usage().then(u => { const e = $('#usage'); if (e) e.textContent = u ? (u.used / 1048576).toFixed(1) + ' MB on this phone' : 'Not available'; });
  const mt = $('meta[name=theme-color]'); if (mt) { const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(); if (bg) mt.content = bg; }
}
setRender(paint);

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  const f = ACT[el.dataset.act]; if (f) f(el.dataset.a, el, e);
});
ACT.lockNow = () => doLock();

/* ---------- banners ---------- */
function banner(msg, buttons) {
  const b = $('#banner'); b.innerHTML = '<span>' + K.esc(msg) + '</span><span class="bb">' + buttons.map((x, i) => '<button data-bn="' + i + '">' + K.esc(x[0]) + '</button>').join('') + '</span>';
  b.classList.add('on'); $('#app').classList.add('bn'); b._f = buttons.map(x => x[1]);
}
const hideBanner = () => { $('#banner').classList.remove('on'); $('#app').classList.remove('bn'); };
$('#banner').addEventListener('click', e => { const x = e.target.closest('[data-bn]'); if (x) $('#banner')._f[+x.dataset.bn](); });
St.hooks.saveFail = () => banner('Could not save your data. Storage may be full.', [['Back up now', () => { hideBanner(); ACT.backup(); }]]);
St.hooks.saveOk = () => { if ($('#banner').classList.contains('on') && $('#banner').textContent.includes('Could not save')) hideBanner(); };
function nudge() {
  if (!S.bkd || (!S.tx.length && !S.debts.length) || Date.now() < S.bkz) return;
  if (S.bk && Date.now() - S.bk < S.bkd * K.D) return;
  if (!S.bk && S.tx.length < 12) return;
  const d = S.bk ? Math.floor((Date.now() - S.bk) / K.D) : 0;
  banner(S.bk ? 'Last backup was ' + d + (d === 1 ? ' day' : ' days') + ' ago' : 'No backup saved yet', [['Back up', () => { hideBanner(); ACT.backup(); }], ['Later', () => { S.bkz = Date.now() + 2 * K.D; St.save(); hideBanner(); }]]);
}

/* ---------- lock / privacy ---------- */
let hiddenAt = 0, idle = 0;
async function doLock() {
  if (!St.hasLock() || !St.isReady()) return;
  closeSheet(); hideBanner(); $('#toast').classList.remove('on');
  await St.lockNow(); K.setMasked(false); ui.sub = null; ui.tab = 'home'; $('#view').innerHTML = ''; G.unlockScreen(() => afterUnlock({}));
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    hiddenAt = Date.now();
    if (St.isReady()) { if (S.shield) $('#shield').classList.add('on'); if (St.hasLock() && S.autolock === 0) doLock(); else St.flush(); }
    else $('#shield').classList.add('on');
  } else {
    $('#shield').classList.remove('on');
    if (St.isReady() && St.hasLock() && hiddenAt && Date.now() - hiddenAt >= S.autolock * 1000) doLock();
    else if (St.isReady()) { if (K.postRecurring()) { St.save(); render(true); } }
  }
});
addEventListener('pagehide', () => { if (St.isReady()) St.flush(); });
const bump = () => { clearTimeout(idle); if (St.hasLock() && St.isReady()) idle = setTimeout(doLock, 5 * 60 * 1000); };
['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, bump, { passive: true }));

/* ---------- start ---------- */
function afterUnlock(r) {
  K.setMasked(!!S.hideOpen);
  if (r.status !== 'new' && !S.onb) S.onb = 1;
  if (K.postRecurring()) St.save();
  if (K.compactOld()) St.save();
  applyTheme(); render(); bump();
  const queue = [];
  if (r.corrupt) queue.push(d => G.noticeGate('Heads up', 'Your saved data could not be read. A copy was kept on this phone. If numbers look wrong, restore a backup in Settings.', d));
  if (!S.onb) queue.push(G.onboard);
  else { if ((S.pol || 0) < self.POLICY_VER) queue.push(G.policyGate); if (S.seen !== self.APP_VER) queue.push(d => { whatsNew(d); }); }
  const next = () => {
    const q = queue.shift(); if (q) return q(next);
    G.hideGate();
    const url = new URL(location.href), qk = url.searchParams.get('quick');
    if (qk) { url.searchParams.delete('quick'); history.replaceState(null, '', url); ACT.addEntry(qk === 'income' ? 'in' : 'out'); }
    else if (location.hash === '#feedback') { push('settings'); setTimeout(ACT.feedback, 200); }
    else setTimeout(monthClose, 350);
    setTimeout(nudge, 1500); setTimeout(() => St.maybeSnapshot().catch(() => 0), 4000);
  };
  next();
}
async function start() {
  let r; try { r = await St.boot(); } catch (e) { console.error(e); r = { status: 'new' }; }
  applyTheme(); St.protectedStorage();
  const off = () => $('#splash').classList.add('out');
  if (r.status === 'locked') { G.unlockScreen(() => afterUnlock({ status: 'ready' })); off(); return; }
  if (r.status === 'broken') { G.noticeGate('Data can’t be opened', 'This phone has encrypted data but no lock details. Restore a backup in Settings after resetting the app.', async () => { await St.wipeAll(); location.reload(); }); off(); return; }
  afterUnlock(r); off();
}
addEventListener('error', () => { if (!$('#toast').classList.contains('on')) toast('Something went wrong. If it repeats, save a backup and reopen the app.'); });
start();
