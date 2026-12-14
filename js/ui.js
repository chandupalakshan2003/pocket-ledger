/* UI foundation: shared state, sheets, toast, confirm, back-button handling. */
import { ic } from './icons.js';
import { esc } from './core.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* Screen state (not saved). */
export const ui = { tab: 'home', sub: null, arg: null, back: 'home', act: { o: 0, q: '', type: '', cat: '', find: false }, ins: { n: 1 }, plan: { seg: 'lent' }, set: {}, sel: null };

/* Handlers registered by views/forms: <button data-act="name" data-a="arg"> calls ACT.name(arg, element, event). */
export const ACT = {};
let renderFn = () => {};
export const setRender = f => { renderFn = f; };
export const render = (keepScroll) => renderFn(keepScroll);

/* Elements can not carry inline styles under our strict CSP, so dynamic sizes/colours use data-* hooks applied here. */
export function fx(root = document) {
  root.querySelectorAll('[data-w]').forEach(e => { e.style.width = e.dataset.w + '%'; });
  root.querySelectorAll('[data-h]').forEach(e => { e.style.height = e.dataset.h + '%'; });
  root.querySelectorAll('[data-b]').forEach(e => { e.style.bottom = e.dataset.b + '%'; });
  root.querySelectorAll('[data-bg]').forEach(e => { e.style.setProperty('--c', e.dataset.bg); });
  root.querySelectorAll('[data-pic]').forEach(e => { if (e.dataset.pic) e.style.backgroundImage = 'url("' + e.dataset.pic + '")'; });
}

/* ---------- toast ---------- */
let toastT = 0, toastUndo = null;
export function toast(msg, undo, ms) {
  const t = $('#toast'); toastUndo = undo || null;
  t.innerHTML = '<span>' + esc(msg) + '</span>' + (undo ? '<button type="button" data-toast-undo>Undo</button>' : '');
  t.classList.add('on'); clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('on'), ms || (undo ? 6000 : 2600));
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-toast-undo]')) { const f = toastUndo; toastUndo = null; $('#toast').classList.remove('on'); if (f) f(); }
});

/* ---------- sheets ---------- */
let sheetOpen = false, sheetHist = false, ignorePop = 0, pendingPush = false, lastFocus = null, onClose = null, subHist = 0;
const inertTargets = () => $$('#view, #nav, #top');
export const isSheetOpen = () => sheetOpen;

export function openSheet(html, opts = {}) {
  const s = $('#sheet');
  s.className = 'sheet ' + (opts.cls || '') + (sheetOpen ? ' on' : '');
  s.innerHTML = '<div class="grab" data-grab><i></i></div><div class="sheet-body">' + html + '</div>';
  s.style.transform = '';
  fx(s);
  if (!sheetOpen) {
    lastFocus = document.activeElement; sheetOpen = true; onClose = opts.onClose || null;
    inertTargets().forEach(e => e.setAttribute('inert', ''));
    $('#scrim').classList.add('on'); s.classList.add('on');
    if (ignorePop) pendingPush = true; else { history.pushState({ sheet: 1 }, ''); sheetHist = true; }
  } else if (opts.onClose) onClose = opts.onClose;
  s.setAttribute('aria-label', opts.label || 'Dialog');
  s.scrollTop = 0;
  const f = $('[autofocus]', s) || null;
  if (f) setTimeout(() => f.focus({ preventScroll: true }), 60); else s.focus({ preventScroll: true });
}
function closeDom() {
  if (!sheetOpen) return;
  sheetOpen = false;
  const s = $('#sheet'); s.classList.remove('on'); $('#scrim').classList.remove('on'); s.style.transform = '';
  inertTargets().forEach(e => e.removeAttribute('inert'));
  const cb = onClose; onClose = null;
  setTimeout(() => { if (!sheetOpen) s.innerHTML = ''; }, 260);
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
  if (cb) cb();
}
export function closeSheet() {
  if (!sheetOpen) return;
  closeDom();
  if (sheetHist) { sheetHist = false; ignorePop++; history.back(); }
}
export const sheetBody = () => $('#sheet .sheet-body');

/* ---------- sub pages ---------- */
export function push(sub, arg) {
  if (ui.sub) { ui.parent = ui.sub; ui.sub = sub; ui.arg = arg; render(); return; }
  ui.back = ui.tab; ui.sub = sub; ui.arg = arg; subHist = 1; history.pushState({ sub: 1 }, ''); render();
}
export function pop() { if (ui.parent) { ui.sub = ui.parent; ui.parent = null; render(); return; } if (ui.sub && subHist) history.back(); else if (ui.sub) { ui.sub = null; render(); } }

addEventListener('popstate', () => {
  if (ignorePop) {
    ignorePop--;
    if (!ignorePop && pendingPush) { pendingPush = false; history.pushState({ sheet: 1 }, ''); sheetHist = true; }
    return;
  }
  if (sheetOpen) { sheetHist = false; closeDom(); return; }
  if (ui.sub) { ui.sub = null; ui.parent = null; subHist = 0; render(); }
});

/* ---------- drag to dismiss ---------- */
let gy = null;
document.addEventListener('pointerdown', e => {
  const g = e.target.closest('[data-grab]'); if (!g) return;
  gy = e.clientY; $('#sheet').style.transition = 'none'; g.setPointerCapture(e.pointerId);
});
document.addEventListener('pointermove', e => { if (gy != null) $('#sheet').style.transform = 'translateY(' + Math.max(0, e.clientY - gy) + 'px)'; });
document.addEventListener('pointerup', e => {
  if (gy == null) return; const d = e.clientY - gy; gy = null; const s = $('#sheet'); s.style.transition = '';
  if (d > 90) closeSheet(); else s.style.transform = '';
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetOpen) closeSheet(); });
document.addEventListener('click', e => { if (e.target.id === 'scrim') closeSheet(); });

/* ---------- confirm ---------- */
export function confirmBox({ title, body = '', cta = 'Confirm', danger = false, cancel = 'Cancel' }) {
  return new Promise(res => {
    let done = false;
    const fin = v => { if (done) return; done = true; res(v); };
    ACT.cfmYes = () => { fin(true); closeSheet(); };
    ACT.cfmNo = () => { closeSheet(); };
    openSheet('<div class="cfm"><h2>' + esc(title) + '</h2>' + (body ? '<p>' + esc(body) + '</p>' : '') +
      '<button class="btn ' + (danger ? 'danger' : 'primary') + '" data-act="cfmYes" autofocus>' + esc(cta) + '</button><button class="btn quiet" data-act="cfmNo">' + esc(cancel) + '</button></div>',
      { cls: 'small', label: title, onClose: () => fin(false) });
  });
}

/* ---------- generic form sheet ----------
   fields: [{name,label,type:'text'|'number'|'date'|'select'|'area'|'toggle'|'chips'|'password'|'note', value, options:[[v,label]], hint, ...}] */
export function fieldHtml(f) {
  const id = 'f_' + f.name, v = f.value ?? '';
  if (f.type === 'note') return '<p class="hint">' + f.html + '</p>';
  if (f.type === 'toggle') return '<label class="tgl"><input type="checkbox" name="' + f.name + '"' + (v ? ' checked' : '') + '><i></i><span>' + esc(f.label) + (f.hint ? '<small>' + esc(f.hint) + '</small>' : '') + '</span></label>';
  if (f.type === 'chips') return '<div class="fld"><span class="fl">' + esc(f.label) + '</span><div class="seg" role="group">' + f.options.map(([o, l]) => '<button type="button" class="' + (o == v ? 'on' : '') + (l[0] === '@' ? ' ico' : '') + '" data-chip="' + f.name + '" data-v="' + esc(o) + '" aria-pressed="' + (o == v) + '"' + (l[0] === '@' ? ' aria-label="' + esc(o) + '"' : '') + '>' + (l[0] === '@' ? ic(l.slice(1)) : esc(l)) + '</button>').join('') + '</div><input type="hidden" name="' + f.name + '" value="' + esc(v) + '"></div>';
  let inner;
  if (f.type === 'select') inner = '<select id="' + id + '" name="' + f.name + '">' + f.options.map(([o, l]) => '<option value="' + esc(o) + '"' + (o == v ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select>';
  else if (f.type === 'area') inner = '<textarea id="' + id + '" name="' + f.name + '" rows="' + (f.rows || 3) + '" maxlength="' + (f.max || 200) + '"' + (f.ph ? ' placeholder="' + esc(f.ph) + '"' : '') + '>' + esc(v) + '</textarea>';
  else if (f.type === 'number') inner = '<input id="' + id + '" name="' + f.name + '" type="text" inputmode="decimal" autocomplete="off" maxlength="12" value="' + esc(v) + '"' + (f.ph ? ' placeholder="' + esc(f.ph) + '"' : '') + '>';
  else if (f.type === 'date') inner = '<input id="' + id + '" name="' + f.name + '" type="date" value="' + esc(v) + '"' + (f.min ? ' min="' + f.min + '"' : '') + (f.max ? ' max="' + f.max + '"' : '') + '>';
  else inner = '<input id="' + id + '" name="' + f.name + '" type="' + (f.type === 'password' ? 'password' : 'text') + '" maxlength="' + (f.max || 40) + '" autocomplete="' + (f.type === 'password' ? 'off' : 'off') + '" value="' + esc(v) + '"' + (f.ph ? ' placeholder="' + esc(f.ph) + '"' : '') + (f.list ? ' list="' + f.list + '"' : '') + '>';
  return '<label class="fld" for="' + id + '"><span class="fl">' + esc(f.label) + '</span>' + inner + (f.hint ? '<small class="fh">' + esc(f.hint) + '</small>' : '') + '</label>';
}
export function formSheet({ title, sub = '', fields, cta = 'Save', submit, extra = '', onChange, cls = '' }) {
  openSheet('<form class="form" novalidate><h2>' + esc(title) + '</h2>' + (sub ? '<p class="subt">' + sub + '</p>' : '') + fields.map(fieldHtml).join('') +
    '<p class="err" role="alert"></p><div class="actions"><button type="button" class="btn quiet" data-act="closeSheet">Cancel</button><button class="btn primary" type="submit">' + esc(cta) + '</button></div>' + extra + '</form>',
    { cls, label: title });
  const form = $('#sheet form');
  const first = $('input:not([type=hidden]):not([type=checkbox]), textarea', form); if (first && !first.value) first.setAttribute('autofocus', '');
  form.addEventListener('click', e => {
    const c = e.target.closest('[data-chip]'); if (!c) return;
    $$('[data-chip="' + c.dataset.chip + '"]', form).forEach(b => { b.classList.toggle('on', b === c); b.setAttribute('aria-pressed', b === c); });
    form.elements[c.dataset.chip].value = c.dataset.v; if (onChange) onChange(form, c.dataset.chip);
  });
  form.addEventListener('change', e => { if (onChange && e.target.name) onChange(form, e.target.name); });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const data = {}; new FormData(form).forEach((v, k) => { data[k] = v; });
    fields.forEach(f => { if (f.type === 'toggle') data[f.name] = form.elements[f.name].checked; });
    const btn = $('button[type=submit]', form); btn.disabled = true;
    let r; try { r = await submit(data, form); } catch (x) { r = 'Something went wrong. Please try again.'; console.error(x); }
    btn.disabled = false;
    if (typeof r === 'string' && r) { $('.err', form).textContent = r; $('.err', form).classList.add('on'); return; }
    closeSheet();
  });
  return form;
}
ACT.closeSheet = () => closeSheet();
export const money = v => { const n = parseFloat(String(v).replace(/,/g, '')); return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN; };
export { ic, esc };
