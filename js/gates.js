/* Full-screen gates: unlock, lock setup, first-run welcome, privacy policy, data warnings. */
import * as K from './core.js';
import { S, esc } from './core.js';
import { ACT, $, ic, toast, render, formSheet, openSheet, closeSheet, confirmBox } from './ui.js';
import * as St from './store.js';
import { rosette } from './charts.js';

const gate = () => $('#gate');
const GA = {};
let pin = null;
export const gateOpen = () => gate().classList.contains('on');
export function showGate(html, cls = '') { const g = gate(); g.className = 'on ' + cls; g.innerHTML = html; g.scrollTop = 0; document.getElementById('view').setAttribute('inert', ''); document.getElementById('nav').setAttribute('inert', ''); const f = g.querySelector('[autofocus]'); if (f) setTimeout(() => f.focus(), 50); }
export function hideGate() { const g = gate(); g.className = ''; g.innerHTML = ''; pin = null; document.getElementById('view').removeAttribute('inert'); document.getElementById('nav').removeAttribute('inert'); }
document.addEventListener('click', e => {
  const p = e.target.closest('#gate [data-pk]'); if (p && pin) return pinKey(p.dataset.pk);
  const a = e.target.closest('#gate [data-gact]'); if (a && GA[a.dataset.gact]) GA[a.dataset.gact](a, e);
});
document.addEventListener('keydown', e => { if (!pin || !gateOpen() || e.ctrlKey || e.metaKey) return; if (/^[0-9]$/.test(e.key)) pinKey(e.key); else if (e.key === 'Backspace') pinKey('⌫'); });

/* ---------- PIN pad ---------- */
const pad = () => '<div class="pad pin" role="group" aria-label="PIN keypad">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(k => k === '' ? '<span></span>' : '<button type="button" data-pk="' + k + '" aria-label="' + (k === '⌫' ? 'Delete' : k) + '">' + (k === '⌫' ? ic('back') : k) + '</button>').join('') + '</div>';
function pinGate({ title, sub = '', len, cb, cancel, forgot, locked = false }) {
  pin = { v: '', len, cb, busy: 0 }; GA.cancel = cancel; GA.forgot = forgot;
  showGate((locked ? '<div class="lk-art">' + rosette() + '</div>' : '') + '<div class="gc"><div class="gh">' + (locked ? '<span class="logo">' + ic('lock') + '</span>' : '') + '<h1>' + esc(title) + '</h1><p>' + esc(sub) + '</p></div><div class="dots" id="dots" role="img" aria-label="PIN digits entered">' + Array.from({ length: len }, () => '<i></i>').join('') + '</div><p class="perr" id="perr" role="alert"></p>' + pad() +
    (cancel ? '<button class="btn quiet" data-gact="cancel">Cancel</button>' : '') + (forgot ? '<button class="link" data-gact="forgot">Forgot your PIN?</button>' : '') + '</div>', locked ? 'lockscreen' : '');
}
const dots = () => document.querySelectorAll('#dots i').forEach((d, i) => d.classList.toggle('on', i < pin.v.length));
function pinErr(m) { const d = $('#dots'); if (!d || !pin) return; $('#perr').textContent = m; pin.v = ''; pin.busy = 0; dots(); d.classList.remove('sk'); void d.offsetWidth; d.classList.add('sk'); }
async function pinKey(k) {
  if (!pin || pin.busy) return;
  if (k === '⌫') pin.v = pin.v.slice(0, -1); else if (pin.v.length < pin.len) pin.v += k;
  dots(); $('#perr').textContent = '';
  if (pin.v.length === pin.len) { const v = pin.v; pin.busy = 1; $('#dots').classList.add('busy'); await pin.cb(v); if (pin) { pin.busy = 0; const d = $('#dots'); d && d.classList.remove('busy'); } }
}
const badMsg = r => r === 'wait' ? 'Too many tries. Try again in ' + St.waitSeconds() + 's' : 'Wrong ' + (St.lockType() === 'pass' ? 'passphrase' : 'PIN') + '. ' + St.triesLeft() + ' tries left';

/* ---------- unlock ---------- */
export function unlockScreen(done) {
  const L = St.meta().lock || {};
  if (L.type === 'pass') {
    showGate('<div class="lk-art">' + rosette() + '</div><form class="gc" id="pf2" novalidate><div class="gh"><span class="logo">' + ic('lock') + '</span><h1>Pocket Ledger</h1><p>Enter your passphrase to unlock</p></div><input type="password" id="pp" class="gin" autocomplete="current-password" placeholder="Passphrase" aria-label="Passphrase" autofocus><p class="perr" id="perr" role="alert"></p><button class="btn primary" type="submit">Unlock</button><button class="link" type="button" data-gact="forgot">Forgot your passphrase?</button></form>', 'lockscreen');
    GA.forgot = () => forgotScreen(done);
    $('#pf2').onsubmit = async e => { e.preventDefault(); const b = $('#pf2 button'); b.disabled = true; const r = await St.unlock($('#pp').value); b.disabled = false; if (r === 'ok') { hideGate(); done(); } else { $('#perr').textContent = r === 'corrupt' ? 'Your data could not be read.' : badMsg(r); $('#pp').value = ''; $('#pp').focus(); } };
    return;
  }
  pinGate({ title: 'Pocket Ledger', sub: 'Enter your PIN to unlock', len: L.len || 4, locked: true, forgot: () => forgotScreen(done),
    cb: async v => { const r = await St.unlock(v); if (r === 'ok') { hideGate(); done(); } else pinErr(r === 'corrupt' ? 'Your data could not be read.' : badMsg(r)); } });
}
function forgotScreen(done) {
  let armed = false;
  showGate('<div class="gc"><div class="gh"><span class="logo warn">' + ic('warn') + '</span><h1>Forgot it?</h1></div><p class="gp">There is no account, so it can’t be recovered. Your data is encrypted with it, and <b>not even the developer can open it</b>. The only way back in is to reset the app, which deletes all data on this phone. Then you can restore a backup file.</p><button class="btn danger" data-gact="wipe">Reset app and delete my data</button><button class="btn quiet" data-gact="back">Back</button></div>');
  GA.back = () => unlockScreen(done);
  GA.wipe = async b => { if (!armed) { armed = true; b.textContent = 'Tap again to delete everything'; return; } await St.wipeAll(); location.reload(); };
}

/* ---------- lock setup & management ---------- */
export function setupLock(after) {
  if (!St.canCrypto()) return toast('App lock is not available in this browser');
  formSheet({ title: 'Turn on app lock', sub: 'Your data is encrypted on this phone, and only your PIN or passphrase can open it. Nobody can reset it for you, so keep a backup.', cta: 'Continue',
    fields: [{ name: 'type', label: 'Unlock with', type: 'chips', value: 'pin', options: [['pin', '6-digit PIN'], ['pass', 'Passphrase']] }, { type: 'note', html: 'A PIN is quick. A passphrase is much harder to guess if someone ever copies the app’s files, so it protects best.' }],
    submit: d => { const t = d.type; setTimeout(() => t === 'pin' ? createPin(after) : createPass(after), 260); } });
}
function createPin(after) {
  const first = () => pinGate({ title: 'Create a PIN', sub: 'Choose 6 digits', len: 6, cancel: hideGate, cb: v1 => second(v1) });
  const second = v1 => pinGate({ title: 'Confirm PIN', sub: 'Enter it once more', len: 6, cancel: hideGate, cb: async v2 => { if (v1 !== v2) { first(); pinErr('The PINs didn’t match. Try again'); return; } await finishLock(v1, 'pin', 6, after); } });
  first();
}
function createPass(after) {
  formSheet({ title: 'Create a passphrase', sub: 'At least 8 characters. A few random words works well.', cta: 'Turn on lock', fields: [{ name: 'a', label: 'Passphrase', type: 'password', max: 80, value: '' }, { name: 'b', label: 'Repeat it', type: 'password', max: 80, value: '' }],
    submit: async d => { if (d.a.length < 8) return 'Use at least 8 characters.'; if (d.a !== d.b) return 'The two passphrases don’t match.'; await finishLock(d.a, 'pass', 0, after); } });
}
async function finishLock(secret, type, len, after) {
  await St.enableLock(secret, type); St.setMeta({ lock: { ...St.meta().lock, len } }); hideGate(); toast('App lock is on'); render(true); if (after) after();
}
export function lockMenu() {
  openSheet('<div class="cfm"><h2>App lock is on</h2><p>Your data is encrypted on this phone. It asks for your ' + (St.lockType() === 'pass' ? 'passphrase' : 'PIN') + ' when you open the app or come back after a break.</p><button class="btn primary" data-act="lockNow2">Lock now</button><button class="btn" data-act="lockChange">Change ' + (St.lockType() === 'pass' ? 'passphrase' : 'PIN') + '</button><button class="btn danger-o" data-act="lockOff">Turn off lock</button><button class="btn quiet" data-act="closeSheet">Close</button></div>', { cls: 'small', label: 'App lock' });
}
async function verify(then) {
  const type = St.lockType();
  if (type === 'pass') return formSheet({ title: 'Enter your passphrase', cta: 'Continue', fields: [{ name: 'p', label: 'Passphrase', type: 'password', max: 80, value: '' }], submit: async d => { const ok = await St.checkSecret(d.p); if (ok === true) { setTimeout(then, 260); return; } return ok === 'wait' ? 'Too many tries. Wait ' + St.waitSeconds() + 's.' : 'That passphrase is not right.'; } });
  const len = St.meta().lock.len || 4;
  pinGate({ title: 'Enter current PIN', len, cancel: hideGate, cb: async v => { const ok = await St.checkSecret(v); if (ok === true) { hideGate(); then(); } else pinErr(ok === 'wait' ? 'Too many tries. Wait ' + St.waitSeconds() + 's' : 'Wrong PIN. ' + St.triesLeft() + ' tries left'); } });
}
ACT.lockNow2 = () => { closeSheet(); setTimeout(() => ACT.lockNow(), 280); };
ACT.lockChange = () => { closeSheet(); setTimeout(() => verify(() => setupLock()), 280); };
ACT.lockOff = () => { closeSheet(); setTimeout(() => verify(async () => { await St.disableLock(); toast('App lock is off'); render(true); }), 280); };

/* ---------- first run ---------- */
const POL = '<a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a>';
export function onboard(done) {
  const fin = () => { S.onb = 1; S.pol = self.POLICY_VER; S.seen = self.APP_VER; St.save(); hideGate(); render(); done(); };
  const s4 = () => { showGate('<div class="gc"><div class="gh"><h1>Protect it</h1><p>Add a PIN or passphrase so nobody else can open your ledger. You can do this later in Settings.</p></div><button class="btn primary" data-gact="lock">Set up app lock</button><button class="btn quiet" data-gact="skip">Maybe later</button></div>'); GA.lock = () => { hideGate(); setupLock(fin); }; GA.skip = fin; };
  const s3 = () => { showGate('<div class="gc"><div class="gh"><h1>Your money today</h1><p>How much do you have right now, in total? You can change this later.</p></div><label class="fld"><span class="fl">Balance (' + esc(S.cur) + ')</span><input id="gb" class="gin" type="text" inputmode="decimal" placeholder="0" autocomplete="off" maxlength="12" autofocus></label><label class="fld"><span class="fl">My month starts on day</span><select id="gd">' + Array.from({ length: 31 }, (_, i) => '<option value="' + (i + 1) + '">' + (i + 1) + (i ? '' : ' (calendar month)') + '</option>').join('') + '</select><small class="fh">Many people choose payday.</small></label><button class="btn primary" data-gact="next">Continue</button></div>'); GA.next = () => { const v = parseFloat(($('#gb').value || '').replace(/,/g, '')); S.base = Number.isFinite(v) ? Math.min(Math.max(v, 0), 1e9) : 0; S.start = +$('#gd').value || 1; s4(); }; };
  const s2 = () => { showGate('<div class="gc"><div class="gh"><h1>About you</h1><p>Two quick things.</p></div><label class="fld"><span class="fl">Your name (optional)</span><input id="gn" class="gin" type="text" maxlength="20" autocomplete="off" autofocus></label><label class="fld"><span class="fl">Currency</span><select id="gc">' + K.CL.map(c => '<option value="' + esc(c[0]) + '"' + (c[0] === S.cur ? ' selected' : '') + '>' + esc(c[0] + '  ' + c[1]) + '</option>').join('') + '</select></label><button class="btn primary" data-gact="next">Continue</button></div>'); GA.next = () => { S.name = K.clip($('#gn').value, 20); S.cur = K.cleanCur($('#gc').value); s3(); }; };
  showGate('<div class="welcome-art">' + rosette() + '</div><div class="gc"><div class="gh"><span class="logo">' + ic('wallet') + '</span><h1>Pocket Ledger</h1><p>Your money, kept private.</p></div><ul class="gl"><li>' + ic('shield') + 'Everything stays on this phone. No account, no ads.</li><li>' + ic('add') + 'Log spending in a few taps and see where it goes.</li><li>' + ic('insights') + 'Safe-to-spend numbers, budgets and a forecast.</li></ul><p class="gp">By continuing you accept the ' + POL + '.</p><button class="btn primary" data-gact="start">Get started</button></div>', 'welcome');
  GA.start = () => { S.pol = self.POLICY_VER; s2(); };
}
export function policyGate(done) {
  showGate('<div class="gc"><div class="gh"><h1>Privacy Policy updated</h1><p>Please read and accept to continue.</p></div><ul class="gl"><li>' + ic('shield') + 'Your data stays on your device. No account, ads or tracking.</li><li>' + ic('lock') + 'Fonts and icons now come with the app, so nothing is loaded from other sites.</li><li>' + ic('down2') + 'Backups are files you create and keep yourself.</li></ul><p class="gp">Read the full ' + POL + '.</p><button class="btn primary" data-gact="ok">Accept and continue</button><button class="btn quiet" data-gact="no">Not now</button></div>');
  GA.ok = () => { S.pol = self.POLICY_VER; St.save(); hideGate(); done(); };
  GA.no = () => { showGate('<div class="gc"><div class="gh"><h1>Policy needed</h1></div><p class="gp">To keep using Pocket Ledger you need to accept the Privacy Policy. Your data is still safe on this phone.</p><button class="btn primary" data-gact="re">Review again</button></div>'); GA.re = () => policyGate(done); };
}
export function noticeGate(title, text, done) { showGate('<div class="gc"><div class="gh"><h1>' + esc(title) + '</h1></div><p class="gp">' + esc(text) + '</p><button class="btn primary" data-gact="ok" autofocus>OK</button></div>'); GA.ok = () => { hideGate(); done(); }; }
