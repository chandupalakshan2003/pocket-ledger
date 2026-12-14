/* Pocket Ledger storage + security.
   - Data lives in IndexedDB on this device only (falls back to localStorage if IndexedDB is unavailable).
   - With App lock on, everything is encrypted at rest: AES-GCM with a key derived from your PIN or passphrase
     (PBKDF2-SHA256, 600,000 rounds). The key exists only in memory while the app is unlocked.
   - Old plain data from earlier versions is migrated, checked, and only then removed. */
import { S, setState, defaults, snapshot, cleanBackup, backupObject, PERSIST_KEYS, cleanCur, D, day0 } from './core.js';

const KEY_V2 = 'pocket_ledger_v2', KEY_V1 = 'pocket_ledger_v1', META = 'pl_meta', DBN = 'pocket-ledger', ST = 'kv', ITER = 600000;
const te = new TextEncoder(), td = new TextDecoder();
export const canCrypto = () => !!(globalThis.crypto && crypto.subtle && crypto.getRandomValues);

/* ---------- small preferences kept in plain text so the right theme shows before unlocking ---------- */
export function meta() { try { return JSON.parse(localStorage.getItem(META) || '{}') || {}; } catch (e) { return {}; } }
export function setMeta(p) { const m = { ...meta(), ...p }; try { localStorage.setItem(META, JSON.stringify(m)); } catch (e) { /* ignore */ } return m; }

/* ---------- key/value store ---------- */
let dbp = null, useLS = false;
const openDB = () => new Promise((res, rej) => {
  if (!globalThis.indexedDB) return rej(new Error('no idb'));
  const r = indexedDB.open(DBN, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(ST);
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked'));
});
const db = () => dbp || (dbp = openDB());
async function kvGet(k) {
  if (!useLS) try {
    const d = await db();
    return await new Promise((res, rej) => { const q = d.transaction(ST).objectStore(ST).get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  } catch (e) { useLS = true; }
  try { const v = localStorage.getItem('plk_' + k); return v ? JSON.parse(v) : undefined; } catch (e) { return undefined; }
}
async function kvPut(k, v) {
  if (!useLS) try {
    const d = await db();
    return await new Promise((res, rej) => { const t = d.transaction(ST, 'readwrite'); t.objectStore(ST).put(v, k); t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error || new Error('write')); });
  } catch (e) { if (!useLS && e && e.name === 'QuotaExceededError') throw e; useLS = true; }
  localStorage.setItem('plk_' + k, JSON.stringify(v));
}
async function kvDel(k) {
  if (!useLS) try {
    const d = await db();
    return await new Promise((res, rej) => { const t = d.transaction(ST, 'readwrite'); t.objectStore(ST).delete(k); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
  } catch (e) { useLS = true; }
  try { localStorage.removeItem('plk_' + k); } catch (e) { /* ignore */ }
}

/* ---------- crypto helpers ---------- */
const b64 = a => { const u = new Uint8Array(a); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function derive(secret, salt, it = ITER) {
  const k = await crypto.subtle.importKey('raw', te.encode(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: it, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function seal(key, str) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(str))) };
}
const unseal = async (key, rec) => td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(rec.iv) }, key, unb64(rec.ct)));
async function legacyHash(pin, salt) {
  const k = await crypto.subtle.importKey('raw', te.encode(pin), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, k, 256));
}

/* ---------- session ---------- */
let key = null, ready = false, timer = 0, chain = Promise.resolve(), legacyObj = null;
export const hooks = { saveFail() {}, saveOk() {} };
export const isReady = () => ready;
export const hasLock = () => !!meta().lock;
export const lockType = () => meta().lock?.type || 'pin';

const pick = o => { const r = {}; PERSIST_KEYS.forEach(k => { if (o && k in o) r[k] = o[k]; }); return r; };
function parseState(json) {
  const o = JSON.parse(json), r = pick(o);
  ['tx', 'debts', 'buys', 'notes', 'closed', 'categories', 'budgets', 'recurring'].forEach(k => { if (!Array.isArray(r[k])) r[k] = []; });
  if (r.goals !== null && !Array.isArray(r.goals)) r.goals = null;
  if (!r.hist || typeof r.hist !== 'object') r.hist = {};
  r.cur = cleanCur(r.cur === 'LKR' ? 'Rs.' : r.cur);
  ['base', 'sb'].forEach(k => { r[k] = Number.isFinite(+r[k]) ? +r[k] : 0; });
  r.start = Math.min(31, Math.max(1, Math.round(+r.start) || 1));
  return setState(r);
}

/* ---------- saving ---------- */
async function persistNow() {
  if (!ready) return;
  try {
    const json = snapshot();
    await kvPut('state', key ? { v: 3, enc: 1, ...await seal(key, json) } : { v: 3, enc: 0, data: json });
    hooks.saveOk();
  } catch (e) { hooks.saveFail(e); }
}
export function save() { clearTimeout(timer); timer = setTimeout(flush, 350); }
export function flush() { clearTimeout(timer); chain = chain.then(persistNow, persistNow); return chain; }

/* ---------- start-up ---------- */
function migrateV1() {
  try {
    const o = JSON.parse(localStorage.getItem(KEY_V1) || 'null'); if (!o) return null;
    let n = 0; const ts = s => new Date((s || '') + 'T12:00:00').getTime() || Date.now(), nid = () => Date.now() * 1000 + (n++);
    const tx = [];
    (o.expenses || []).forEach(e => tx.push({ id: nid(), type: 'out', amt: +e.amount || 0, note: e.note || e.category || '', d: ts(e.date) }));
    (o.incomes || []).forEach(e => tx.push({ id: nid(), type: 'in', amt: +e.amount || 0, note: e.note || e.source || '', d: ts(e.date) }));
    const debts = (o.debts || []).map(x => { const p = x.payments && x.payments.length ? x.payments : x.settled ? [{ amount: x.amount, date: x.date }] : +x.paidAmount ? [{ amount: x.paidAmount, date: x.date }] : []; return { id: nid(), dir: x.type, who: x.person || '?', amt: +x.amount || 0, paid: p.map(q => ({ amt: +q.amount || 0, d: ts(q.date || x.date) })), d: ts(x.date), legacy: 1 }; });
    const buys = (o.wishlist || []).map(w => ({ id: nid(), name: w.name, est: +w.cost || 0, done: w.bought ? 1 : 0, cost: +w.cost || 0 }));
    return { tx, debts, buys, base: +o.startingBalance || 0, cur: 'Rs.', legacy: { savings: o.savings, upcoming: o.upcoming, settings: o.settings } };
  } catch (e) { return null; }
}
const retiredThemes = { classic: 'treasury', arctic: 'sapphire', aurora: 'sapphire', ivory: 'graphite', 'midnight-glass': 'amethyst', vintage: 'rosewood', breeze: 'sapphire', 'midnight-pro': 'graphite', nature: 'treasury', 'sunset-glow': 'rosewood', ocean: 'sapphire', rose: 'rosewood', violet: 'amethyst', sunset: 'rosewood' };
export const THEMES = [['treasury', 'Treasury'], ['sapphire', 'Sapphire'], ['amethyst', 'Amethyst'], ['rosewood', 'Rosewood'], ['graphite', 'Graphite']];

/* Returns {status:'new'|'ready'|'locked', corrupt, migrated}. */
export async function boot() {
  const m = meta();
  let rec; try { rec = await kvGet('state'); } catch (e) { rec = undefined; }
  if (rec) {
    if (rec.enc) {
      if (!m.lock) return { status: 'broken' };
      return { status: 'locked' };
    }
    try { parseState(rec.data); } catch (e) { await kvPut('corrupt', rec).catch(() => 0); setState({}); ready = true; return { status: 'ready', corrupt: true }; }
    ready = true; return { status: 'ready' };
  }
  /* nothing in the new store: look for earlier versions */
  let raw = null, o = null;
  try { raw = localStorage.getItem(KEY_V2); if (raw) o = JSON.parse(raw); } catch (e) { if (raw) { try { localStorage.setItem('pocket_ledger_corrupt', raw); } catch (x) { /* ignore */ } return finishNew(true); } }
  if (!o) { const v1 = migrateV1(); if (v1) o = v1; }
  if (!o) return finishNew(false);
  if (o.theme || o.mode) {
    const mode = o.mode === 'light' || o.mode === 'dark' ? o.mode : 'auto';
    setMeta({ theme: retiredThemes[o.theme] || (THEMES.some(t => t[0] === o.theme) ? o.theme : 'treasury'), mode });
  }
  const cleaned = (() => { try { return { ...pick(o), ...cleanBackup(o) }; } catch (e) { return pick(o); } })();
  if (o.lock && o.lock.h) {                                   // an old 4-digit PIN: verify it, then upgrade to real encryption
    legacyObj = cleaned; setMeta({ lock: { type: 'pin', legacy: 1, s: o.lock.s, h: o.lock.h, f: o.lock.f || 0, u: o.lock.u || 0 } });
    return { status: 'locked', migrated: true };
  }
  setState(cleaned); ready = true; await flush();
  try { const back = await kvGet('state'); if (back && back.data) { localStorage.removeItem(KEY_V2); localStorage.removeItem(KEY_V1); } } catch (e) { /* keep the old copy if unsure */ }
  return { status: 'ready', migrated: true };
}
function finishNew(corrupt) { setState({}); ready = true; return { status: 'new', corrupt }; }

/* ---------- lock ---------- */
const delay = f => Math.min(3e4 * Math.pow(2, f - 5), 9e5);
export const waitSeconds = () => Math.max(1, Math.ceil(((meta().lock?.u || 0) - Date.now()) / 1000));
export const triesLeft = () => Math.max(0, 5 - (meta().lock?.f || 0));
function fail() { const L = { ...meta().lock }; L.f = (L.f || 0) + 1; if (L.f >= 5) L.u = Date.now() + delay(L.f); setMeta({ lock: L }); }
function clearFails() { const L = { ...meta().lock, f: 0, u: 0 }; setMeta({ lock: L }); }

export async function unlock(secret) {
  const L = meta().lock; if (!L) return 'ok';
  if (Date.now() < (L.u || 0)) return 'wait';
  try {
    if (L.legacy) {
      if (await legacyHash(secret, unb64(L.s)) !== L.h) { fail(); return meta().lock.u > Date.now() ? 'wait' : 'bad'; }
      setState(legacyObj); ready = true; key = null; setMeta({ lock: null });
      await enableLock(secret, 'pin'); try { localStorage.removeItem(KEY_V2); localStorage.removeItem(KEY_V1); } catch (e) { /* ignore */ }
      legacyObj = null; return 'ok';
    }
    const k = await derive(secret, unb64(L.salt), L.it || ITER), rec = await kvGet('state');
    let json; try { json = await unseal(k, rec); } catch (e) { fail(); return meta().lock.u > Date.now() ? 'wait' : 'bad'; }
    try { parseState(json); } catch (e) { return 'corrupt'; }
    key = k; ready = true; clearFails(); return 'ok';
  } catch (e) { return 'bad'; }
}
export async function lockNow() {
  if (!meta().lock) return;
  await flush(); ready = false; key = null; setState({});
}
export async function enableLock(secret, type = 'pin') {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  key = await derive(secret, salt);
  setMeta({ lock: { type, salt: b64(salt), it: ITER, f: 0, u: 0 } });
  await flush(); await dropSnapshots(); await maybeSnapshot(true);
  try { localStorage.removeItem(KEY_V2); } catch (e) { /* ignore */ }
}
export async function checkSecret(secret) {
  const L = meta().lock; if (!L) return true;
  if (Date.now() < (L.u || 0)) return 'wait';
  try { const k = await derive(secret, unb64(L.salt), L.it || ITER); await unseal(k, await kvGet('state')); clearFails(); return true; } catch (e) { fail(); return false; }
}
export async function disableLock() { key = null; setMeta({ lock: null }); await flush(); await dropSnapshots(); await maybeSnapshot(true); }
export async function wipeAll() {
  ready = false; key = null; clearTimeout(timer); setState({});
  try { dbp && (await dbp).close(); } catch (e) { /* ignore */ }
  await new Promise(r => { try { const q = indexedDB.deleteDatabase(DBN); q.onsuccess = q.onerror = q.onblocked = () => r(); } catch (e) { r(); } });
  try { const keep = { theme: meta().theme, mode: meta().mode }; Object.keys(localStorage).filter(k => /^(pocket_ledger|pl_|plk_)/.test(k)).forEach(k => localStorage.removeItem(k)); setMeta(keep); } catch (e) { /* ignore */ }
}

/* ---------- automatic safety snapshots: the last 5 days, kept on this device (without photos) ---------- */
async function dropSnapshots() { const ix = (await kvGet('snaps')) || []; for (const t of ix) await kvDel('snap:' + t); await kvPut('snaps', []); }
export async function maybeSnapshot(force) {
  if (!ready || (!force && S.snap && day0(S.snap) === day0(Date.now()))) return;
  if (!S.tx.length && !S.debts.length && !S.notes.length) return;
  const o = JSON.parse(snapshot()); o.pic = ''; o.tx.forEach(t => { delete t.receipt; });
  const json = JSON.stringify(o), ts = Date.now();
  await kvPut('snap:' + ts, key ? { enc: 1, ...await seal(key, json) } : { enc: 0, data: json });
  let ix = (await kvGet('snaps')) || []; ix = [ts, ...ix].sort((a, b) => b - a);
  for (const t of ix.slice(5)) await kvDel('snap:' + t);
  await kvPut('snaps', ix.slice(0, 5)); S.snap = ts; save();
}
export async function listSnapshots() {
  const ix = (await kvGet('snaps')) || [], out = [];
  for (const ts of ix) {
    try {
      const rec = await kvGet('snap:' + ts); const o = JSON.parse(rec.enc ? await unseal(key, rec) : rec.data);
      out.push({ ts, entries: (o.tx || []).length, debts: (o.debts || []).length });
    } catch (e) { /* skip unreadable */ }
  }
  return out;
}
export async function restoreSnapshot(ts) {
  const rec = await kvGet('snap:' + ts), o = JSON.parse(rec.enc ? await unseal(key, rec) : rec.data);
  const keepPic = S.pic; setState({ ...pick(o), pic: keepPic }); await flush();
}

/* ---------- backup files (optionally password protected) ---------- */
export async function makeBackup(version, password) {
  const json = JSON.stringify(backupObject(version));
  const name = 'pocket-ledger-backup-' + new Date().toISOString().slice(0, 10) + (password ? '.plbackup' : '.json');
  if (!password) return { name, text: json, type: 'application/json' };
  const salt = crypto.getRandomValues(new Uint8Array(16)), k = await derive(password, salt);
  return { name, type: 'application/json', text: JSON.stringify({ app: 'pocket-ledger', enc: 1, it: ITER, salt: b64(salt), ...await seal(k, json) }) };
}
/* Returns cleaned data. Throws 'password' (needed or wrong) or 'invalid'. */
export async function readBackup(text, password) {
  let o; try { o = JSON.parse(text); } catch (e) { throw new Error('invalid'); }
  if (o && o.enc && o.app === 'pocket-ledger') {
    if (!password) throw new Error('password');
    try { o = JSON.parse(await unseal(await derive(password, unb64(o.salt), o.it || ITER), o)); } catch (e) { throw new Error('password'); }
  }
  try { return cleanBackup(o); } catch (e) { throw new Error('invalid'); }
}
export const isEncryptedBackup = text => { try { const o = JSON.parse(text); return !!(o && o.enc && o.app === 'pocket-ledger'); } catch (e) { return false; } };
export async function usage() { try { const e = await navigator.storage.estimate(); return { used: e.usage || 0, quota: e.quota || 0 }; } catch (e) { return null; } }
export const protectedStorage = async () => { try { return navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false; } catch (e) { return false; } };
