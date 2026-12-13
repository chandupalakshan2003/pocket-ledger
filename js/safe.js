/* Pocket Ledger v1.1 – startup gates, app lock, backup, restore validation, error handling.
   Loaded after app.js. Uses globals from app.js / storage.js (S, $, render, persist, toast, sh, CATS, CL, ...). */

/* ---------- backup ---------- */
function bkObj() {
  return {
    app: 'pocket-ledger',
    v: self.APP_VER,
    tx: S.tx,
    debts: S.debts,
    buys: S.buys,
    cur: S.cur,
    name: S.name,
    start: S.start,
    base: S.base,
    hist: S.hist,
    closed: S.closed,
    legacy: S.legacy,
    pic: S.pic,
    sb: S.sb,
    split: S.split,
    notes: S.notes,
    ...planningState(),
  };
}
function bkDone() {
  S.bk = Date.now();
  S.bkz = 0;
  persist();
  hideBnr();
  toast('Backup saved');
  if (S.tab == 4) render();
}
function downloadBackup(content) {
  persist();
  const name = 'pocket-ledger-backup-' + new Date().toISOString().slice(0, 10) + '.json';
  const data = JSON.stringify(content);
  let file = null;
  try {
    file = new File([data], name, { type: 'application/json' });
  } catch (e) {}
  // Share sheet first (Drive, WhatsApp, Files...). Must be called straight from the tap.
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    navigator
      .share({ files: [file], title: 'Pocket Ledger backup' })
      .then(bkDone)
      .catch((e) => {
        if (!e || e.name != 'AbortError') dl(); // real failure → plain download
      });
    return;
  }
  dl();
  function dl() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4e3);
    bkDone();
  }
}

/* Checks a backup file and rebuilds it from known fields only (never trusts the file). */
function cleanBackup(o) {
  if (!o || typeof o != 'object' || !Array.isArray(o.tx) || (o.app && o.app !== 'pocket-ledger'))
    throw 0;
  const n = (v, d) => (Number.isFinite(+v) && v !== null && v !== '' ? +v : d || 0);
  const s = (v, m) => String(v == null ? '' : v).slice(0, m);
  const A = (a, m) => (Array.isArray(a) ? a.slice(0, m) : []);
  const tx = A(o.tx, 5e4)
    .map((t) => {
      if (!t || typeof t != 'object' || !['in', 'out', 'adj', 'xf'].includes(t.type)) return null;
      const r = {
        id: n(t.id, id()),
        type: t.type,
        amt: n(t.amt),
        note: s(t.note, 60),
        d: n(t.d, Date.now()),
      };
      if ((t.type == 'out' || t.type == 'in') && typeof t.cat === 'string') r.cat = s(t.cat, 40);
      if (validReceipt(t.receipt)) r.receipt = t.receipt;
      if (t.type === 'out' && Array.isArray(t.split)) r.split = splitNames(t.split);
      if (t.acc == 'b' || t.acc == 'c') r.acc = t.acc;
      if (t.type == 'xf') r.to = t.to == 'b' ? 'b' : 'c';
      return r;
    })
    .filter(Boolean);
  if (
    tx.length !== o.tx.length ||
    tx.some(
      (t) =>
        !Number.isSafeInteger(t.id) ||
        !Number.isFinite(new Date(t.d).getTime()) ||
        (t.type !== 'adj' && t.amt <= 0),
    )
  )
    throw Error('Invalid transaction');
  const debts = A(o.debts, 5e3)
    .map((x) => {
      if (!x || typeof x != 'object') return null;
      const r = {
        id: n(x.id, id()),
        dir: x.dir == 'borrowed' ? 'borrowed' : 'lent',
        who: s(x.who, 40),
        amt: n(x.amt),
        d: n(x.d, Date.now()),
        paid: A(x.paid, 1e3).map((p) => {
          const q = { amt: n(p && p.amt), d: n(p && p.d, Date.now()) };
          if (p && (p.acc == 'b' || p.acc == 'c')) q.acc = p.acc;
          return q;
        }),
      };
      if (x.acc == 'b' || x.acc == 'c') r.acc = x.acc;
      if (x.legacy) r.legacy = 1;
      if (validDay(x.due)) r.due = x.due;
      return r;
    })
    .filter(Boolean);
  const buys = A(o.buys, 5e3)
    .map((b) =>
      b && typeof b == 'object'
        ? {
            id: n(b.id, id()),
            name: s(b.name, 40),
            est: n(b.est),
            done: b.done ? 1 : 0,
            cost: n(b.cost),
            exp: b.exp ? 1 : 0,
          }
        : null,
    )
    .filter(Boolean);
  const hist = {};
  if (o.hist && typeof o.hist == 'object')
    Object.keys(o.hist)
      .slice(0, 600)
      .forEach((k) => {
        if (/^\d{1,16}$/.test(k) && o.hist[k] && typeof o.hist[k] == 'object')
          hist[k] = { i: n(o.hist[k].i), o: n(o.hist[k].o) };
      });
  const st = Math.round(n(o.start, 1));
  const out = {
    tx,
    debts,
    buys,
    hist,
    notes: [],
    pic: '',
    closed: A(o.closed, 600).map((v) => n(v)),
    base: n(o.base),
    sb: n(o.sb),
    split: o.split ? 1 : 0,
    cur: cl(o.cur),
    name: s(o.name, 20),
    start: st >= 1 && st <= 31 ? st : 1,
    legacy: o.legacy && typeof o.legacy == 'object' ? o.legacy : undefined,
  };
  if (okPic(o.pic)) out.pic = o.pic;
  if (Array.isArray(o.notes))
    out.notes = A(o.notes, 2e3)
      .map((x) =>
        x && typeof x == 'object'
          ? {
              id: n(x.id, id()),
              t: s(x.t, 200),
              due: n(x.due),
              done: x.done ? 1 : 0,
              c: n(x.c, Date.now()),
            }
          : null,
      )
      .filter((x) => x && x.t);
  return { ...out, ...cleanPlanning(o) };
}

/* ---------- safe-guard UI pieces ---------- */
const G = $('#app');
G.insertAdjacentHTML('beforeend', '<div id="gate"></div><div id="bnr"></div>');
const gt = $('#gate'),
  bn = $('#bnr');
let acts = {};
function coverLedger(covered) {
  for (const element of document.querySelectorAll('#app > :not(#gate,#sp)')) element.inert = covered;
}
const gate = (h) => {
  coverLedger(true);
  gt.innerHTML = h;
  gt.classList.add('on');
  gt.scrollTop = 0;
};
const ungate = () => {
  coverLedger(false);
  gt.classList.remove('on');
  gt.innerHTML = '';
  syncDialog();
  acts = {};
  pk = null;
};
gt.addEventListener('click', (e) => {
  const p = e.target.closest('[data-pk]');
  if (pk?.busy) return;
  if (p && pk) return pinKey(p.dataset.pk);
  const a = e.target.closest('[data-a]');
  if (a && acts[a.dataset.a]) acts[a.dataset.a](a);
});
function showBnr(msg, b1, f1, b2, f2) {
  bn.innerHTML =
    '<span>' +
    sh(msg) +
    '</span><span><button data-b="1">' +
    sh(b1) +
    '</button>' +
    (b2 ? '<button data-b="2">' + sh(b2) + '</button>' : '') +
    '</span>';
  bn._f = [f1, f2];
  bn.classList.add('on');
}
function hideBnr() {
  bn.classList.remove('on');
}
bn.addEventListener('click', (e) => {
  const b = e.target.closest('[data-b]');
  if (b && bn._f && bn._f[b.dataset.b - 1]) bn._f[b.dataset.b - 1]();
});

/* ---------- PIN lock ---------- */
const b64 = (a) => btoa(String.fromCharCode(...new Uint8Array(a)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const canLock = () => !!(window.crypto && crypto.subtle && crypto.getRandomValues);
async function hp(pin, salt) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, [
    'deriveBits',
  ]);
  return b64(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
      k,
      256,
    ),
  );
}
async function vp(pin) {
  const L = S.lock;
  if (Date.now() < L.u) return 'wait';
  if ((await hp(pin, unb64(L.s))) === L.h) {
    L.f = 0;
    L.u = 0;
    persist();
    return 'ok';
  }
  L.f++;
  if (L.f >= 5) L.u = Date.now() + Math.min(3e4 * Math.pow(2, L.f - 5), 9e5);
  persist();
  return 'bad';
}
const waitMsg = () =>
  'Too many tries. Try again in ' + Math.max(1, Math.ceil((S.lock.u - Date.now()) / 1000)) + 's';
const badMsg = () => (S.lock.f >= 5 ? waitMsg() : 'Wrong PIN. ' + (5 - S.lock.f) + ' tries left');

let pk = null;
function pinGate(o, cb) {
  pk = { v: '', cb, busy: 0 };
  acts = { gc: o.cancel, fg: o.forgot };
  gate(
    '<div class="gh"><b class="gt">' +
      sh(o.t) +
      '</b><p class="lbl">' +
      sh(o.s || '') +
      '</p></div>' +
      '<div class="dots" id="dots"><i></i><i></i><i></i><i></i></div><div class="perr" id="perr"></div>' +
      '<div class="pad">' +
      [1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫']
        .map((k) => (k === '' ? '<span></span>' : '<button data-pk="' + k + '">' + k + '</button>'))
        .join('') +
      '</div>' +
      (o.cancel ? '<button class="btn ghost" data-a="gc">Cancel</button>' : '') +
      (o.forgot ? '<button class="lk" data-a="fg">Forgot PIN?</button>' : ''),
  );
}
function dots() {
  document.querySelectorAll('#dots i').forEach((d, i) => d.classList.toggle('on', i < pk.v.length));
}
function pinErr(m) {
  const d = $('#dots');
  if (!d || !pk) return;
  $('#perr').textContent = m;
  pk.v = '';
  pk.busy = 0;
  dots();
  d.classList.remove('sk');
  void d.offsetWidth;
  d.classList.add('sk');
}
async function pinKey(k) {
  if (pk.busy) return;
  if (k == '⌫') pk.v = pk.v.slice(0, -1);
  else if (pk.v.length < 4) pk.v += k;
  dots();
  $('#perr').textContent = '';
  if (pk.v.length == 4) {
    const v = pk.v;
    pk.busy = 1;
    await pk.cb(v);
    if (pk) pk.busy = 0;
  }
}
function lockStep(done) {
  pinGate(
    { t: 'Pocket Ledger', s: 'Enter your PIN to unlock', forgot: () => forgot(done) },
    async (v) => {
      const r = await vp(v);
      if (r == 'ok') {
        ungate();
        if (done) done();
        else if (postRecurring()) render();
      } else pinErr(r == 'wait' ? waitMsg() : badMsg());
    },
  );
}
function forgot(done) {
  let armed = 0;
  gate(
    '<div class="gh"><b class="gt">Forgot your PIN?</b></div>' +
      '<p class="lbl gp">There is no account, so your PIN can’t be recovered. The only way back in is to reset the app, which <b>deletes all data on this phone</b>. You can then restore a backup file.</p>' +
      '<button class="btn dng" data-a="wipe">Reset app and delete my data</button><button class="btn ghost" data-a="back">Back</button>',
  );
  acts = {
    back: () => lockStep(done),
    wipe: (b) => {
      if (!armed) {
        armed = 1;
        b.textContent = 'Tap again to delete everything';
        return;
      }
      window.__wipe = 1;
      ['pocket_ledger_v2', 'pocket_ledger_v1', 'pocket_ledger_corrupt'].forEach((k) => {
        try {
          localStorage.removeItem(k);
        } catch (e) {}
      });
      location.reload();
    },
  };
}
function setPin() {
  const a = () =>
    pinGate({ t: 'Create a PIN', s: 'Choose 4 digits', cancel: ungate }, (v1) => {
      pinGate({ t: 'Confirm PIN', s: 'Enter it once more', cancel: ungate }, async (v2) => {
        if (v1 !== v2) {
          a();
          pinErr('PINs didn’t match. Try again');
          return;
        }
        const salt = crypto.getRandomValues(new Uint8Array(16));
        S.lock = { s: b64(salt), h: await hp(v1, salt), f: 0, u: 0 };
        persist();
        ungate();
        toast('App lock is on');
        render();
      });
    });
  a();
}
function askCurrent(then) {
  pinGate({ t: 'Enter current PIN', cancel: ungate }, async (v) => {
    const r = await vp(v);
    if (r == 'ok') {
      ungate();
      then();
    } else pinErr(r == 'wait' ? waitMsg() : badMsg());
  });
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (S.lock && !gt.classList.contains('on')) {
      if ($('#sheet input[type=password]')) close();
      lockStep();
    }
    return;
  }
});

/* ---------- onboarding / policy / what's new ---------- */
const POL = '<a class="lk" href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a>';
function onboard(done) {
  const fin = () => {
    S.onb = 1;
    S.seen = self.APP_VER;
    persist();
    ungate();
    render();
    done();
  };
  const s3 = () => {
    gate(
      '<div class="gh"><b class="gt">Your balance</b><p class="lbl">How much money do you have right now? You can change this later.</p></div>' +
        '<input id="gb" class="gin" type="text" inputmode="decimal" placeholder="0" autocomplete="off" maxlength="12">' +
        '<button class="btn" data-a="go">Finish</button><button class="lk" data-a="sk">Skip for now</button>',
    );
    acts = {
      go: () => {
        const input = $('#gb'),
          raw = input.value.trim();
        if (
          raw &&
          (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(raw) ||
            Number(raw.replaceAll(',', '')) > 1e9)
        ) {
          input.setCustomValidity('Enter 0 to 1,000,000,000 with up to two decimals');
          input.reportValidity();
          input.oninput = () => input.setCustomValidity('');
          return;
        }
        S.base = Number(raw.replaceAll(',', ''));
        fin();
      },
      sk: fin,
    };
  };
  const s2 = () => {
    gate(
      '<div class="gh"><b class="gt">About you</b><p class="lbl">Just two quick things.</p></div>' +
        '<input id="gn" class="gin" type="text" placeholder="Your name (optional)" maxlength="20" autocomplete="off">' +
        '<select id="gc">' +
        CL.map(
          (c) =>
            '<option value="' +
            sh(c[0]) +
            '"' +
            (c[0] == S.cur ? ' selected' : '') +
            '>' +
            sh(c[1] || c[0]) +
            '</option>',
        ).join('') +
        '</select>' +
        '<button class="btn" data-a="nx">Next</button>',
    );
    acts = {
      nx: () => {
        S.name = $('#gn').value.trim().slice(0, 20);
        S.cur = cl($('#gc').value);
        s3();
      },
    };
  };
  gate(
    '<div class="gh"><b class="gt">Pocket Ledger</b><p class="lbl">A clearer view of every day.</p></div>' +
      '<div class="welcome-art" aria-hidden="true">' +
      landscape() +
      '</div><ul class="gl"><li>Record income and expenses offline.</li><li>Explore daily patterns and plan your next month.</li><li>Keep records on this device, with no account.</li></ul>' +
      '<p class="lbl gp">By continuing you accept the ' +
      POL +
      '.</p><button class="btn" data-a="st">Get started</button>',
  );
  acts = {
    st: () => {
      S.pol = self.POLICY_VER;
      s2();
    },
  };
}
function policy(done) {
  gate(
    '<div class="gh"><b class="gt">Privacy Policy</b><p class="lbl">Please read and accept to continue.</p></div>' +
      '<ul class="gl"><li>Your data is stored only on your device. There is no account, advertising or tracking.</li><li>Optional feedback sends the message you enter to the developer via Formspree.</li><li>Backups are files that you create and store yourself.</li></ul>' +
      '<p class="lbl gp">Read the full ' +
      POL +
      '.</p>' +
      '<button class="btn" data-a="ok">Accept and continue</button><button class="btn ghost" data-a="no">Not now</button>',
  );
  acts = {
    ok: () => {
      S.pol = self.POLICY_VER;
      persist();
      done();
    },
    no: () => {
      gate(
        '<div class="gh"><b class="gt">Policy needed</b></div><p class="lbl gp">To keep using Pocket Ledger you need to accept the Privacy Policy. Your data is still safe on this phone, and you can save a copy of it.</p>' +
          '<button class="btn" data-a="re">Review again</button><button class="btn ghost" data-a="bk">Save a backup</button>',
      );
      acts = { re: () => policy(done), bk: saveBackup };
    },
  };
}
function wnew(done) {
  gate(
    '<div class="gh"><b class="gt">What’s new</b><p class="lbl">Version ' +
      sh(self.APP_VER) +
      '</p></div>' +
      '<ul class="gl">' +
      self.WHATS_NEW.map((x) => '<li>' + sh(x) + '</li>').join('') +
      '</ul><button class="btn" data-a="ok">Got it</button>',
  );
  acts = {
    ok: () => {
      S.seen = self.APP_VER;
      persist();
      ungate();
      done && done();
    },
  };
}

function feedbackCard() {
  const enabled = /^[a-z0-9]+$/i.test(self.FEEDBACK_FORM_ID);
  return (
    '<details class="card insight-details" id="feedback"><summary>Send feedback</summary>' +
    '<form id="feedbackForm" class="plan-form">' +
    '<p class="lbl">Report a problem, suggest an improvement, or leave a review. Send only what you want to share with the developer.</p>' +
    '<label>Feedback type<select name="type"><option>Problem report</option><option>Suggestion</option><option>Review</option><option>Privacy question</option><option>Other</option></select></label>' +
    '<label>Message<textarea name="message" rows="4" maxlength="2000" required></textarea></label>' +
    '<label>Your email (optional, for a reply)<input type="email" name="email" maxlength="254"></label>' +
    '<button class="btn" type="submit"' +
    (enabled ? '' : ' disabled') +
    '>Send feedback</button>' +
    '<p class="lbl feedback-status" role="status">' +
    (enabled ? '' : 'Feedback is currently unavailable.') +
    '</p></form></details>'
  );
}
M.addEventListener('submit', async (event) => {
  const form = event.target;
  if (form.id !== 'feedbackForm') return;
  event.preventDefault();
  const button = form.querySelector('button[type="submit"]'),
    status = form.querySelector('[role="status"]');
  if (button.disabled || !/^[a-z0-9]+$/i.test(self.FEEDBACK_FORM_ID)) return;
  const fields = new FormData(form),
    message = fields.get('message').trim();
  if (!message) {
    status.textContent = 'Enter a message to send.';
    return;
  }
  fields.set('message', message);
  if (!fields.get('email')) fields.delete('email');
  fields.set('app_version', self.APP_VER);
  button.disabled = true;
  status.textContent = 'Sending...';
  try {
    const response = await fetch('https://formspree.io/f/' + self.FEEDBACK_FORM_ID, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: fields,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!response.ok) throw Error('Feedback submission failed');
    form.reset();
    status.textContent = 'Feedback sent. Thank you.';
  } catch {
    status.textContent = 'Could not confirm delivery. Check your connection and try again.';
  } finally {
    button.disabled = false;
  }
});

/* ---------- settings cards (inserted into Settings by app.js) ---------- */
function xs() {
  const ok = canLock(),
    ago0 = S.bk ? Math.floor((Date.now() - S.bk) / 864e5) : -1;
  const last = ago0 < 0 ? 'never' : ago0 == 0 ? 'today' : ago0 + ' day' + (ago0 > 1 ? 's' : '') + ' ago';
  const card = '<div class="card" style="margin-top:12px">';
  return (
    (window.xa ? xa() : '') +
    card +
    '<span class="lbl">App lock</span><p class="lbl">The PIN hides the screen. Records on this device and CSV or PDF exports are unencrypted. Use password-protected backups for private copies.</p>' +
    (ok
      ? '<p class="lbl" style="margin:6px 0 10px">' +
        (S.lock
          ? 'On. Asks for your PIN when you open the app or return from another app.'
          : 'Ask for a 4-digit PIN when the app opens.') +
        '</p>' +
        (S.lock
          ? '<div style="display:flex;gap:8px"><button class="btn ghost" id="lkChg">Change PIN</button><button class="btn ghost" id="lkOff">Turn off</button></div>'
          : '<button class="btn" id="lkOn">Turn on app lock</button>')
      : '<p class="lbl" style="margin-top:6px">App lock isn’t available in this browser.</p>') +
    '</div>' +
    card +
    '<span class="lbl">Backup reminder</span><p class="lbl" style="margin:6px 0 4px">Last backup: ' +
    last +
    '</p>' +
    '<select id="bkdS"><option value="0"' +
    (S.bkd == 0 ? ' selected' : '') +
    '>Never remind me</option><option value="3"' +
    (S.bkd == 3 ? ' selected' : '') +
    '>Every 3 days</option><option value="7"' +
    (S.bkd == 7 ? ' selected' : '') +
    '>Every week</option><option value="30"' +
    (S.bkd == 30 ? ' selected' : '') +
    '>Every month</option></select>' +
    '<p class="lbl" style="margin-top:8px">Clearing Chrome’s data or uninstalling erases the app’s data. A backup file kept outside the browser (Drive, Files, WhatsApp) is the only protection.</p></div>' +
    card +
    '<span class="lbl">About</span><p class="lbl" style="margin:6px 0 10px">Pocket Ledger v' +
    sh(self.APP_VER) +
    '</p>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" id="wn">What’s new</button><a class="btn ghost" style="text-decoration:none" href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a></div>' +
    '</div>' +
    feedbackCard()
  );
}
document.addEventListener('click', (e) => {
  const id0 = e.target.id;
  if (id0 == 'lkOn') setPin();
  else if (id0 == 'lkChg') askCurrent(setPin);
  else if (id0 == 'lkOff')
    askCurrent(() => {
      S.lock = null;
      persist();
      toast('App lock is off');
      render();
    });
  else if (id0 == 'wn') wnew();
  else if (id0 == 'rtry') {
    S.tab = 0;
    render();
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id == 'bkdS') {
    S.bkd = +e.target.value || 0;
    S.bkz = 0;
    persist();
    toast(S.bkd ? 'Reminder set' : 'Reminders off');
  }
});

/* ---------- errors ---------- */
function saveFail(bad) {
  if (bad) showBnr('Couldn’t save your data. Storage may be full.', 'Back up now', saveBackup);
  else {
    hideBnr();
    toast('Saving works again');
  }
}
let lastErr = 0;
const oops = () => {
  if (Date.now() - lastErr < 4e3) return;
  lastErr = Date.now();
  toast('Something went wrong. If it repeats, save a backup and reopen the app.');
};
addEventListener('error', oops);
addEventListener('unhandledrejection', oops);
const _rd = render;
render = function (a) {
  try {
    _rd(a);
  } catch (e) {
    console.error(e);
    $('#main').innerHTML =
      '<div class="card"><b>Something went wrong on this screen.</b><p class="lbl" style="margin:8px 0 12px">Your saved data was not changed.</p><button class="btn" id="rtry">Go to Home</button></div>';
  }
};

/* ---------- startup ---------- */
function nudge() {
  if (!saveOK) return;
  if (!S.bkd || (!S.tx.length && !S.debts.length) || Date.now() < S.bkz) return;
  if (S.bk && Date.now() - S.bk < S.bkd * 864e5) return;
  const d = S.bk ? Math.floor((Date.now() - S.bk) / 864e5) : 0;
  showBnr(
    S.bk ? 'Last backup was ' + d + ' day' + (d == 1 ? '' : 's') + ' ago' : 'No backup saved yet',
    'Back up',
    saveBackup,
    'Later',
    () => {
      S.bkz = Date.now() + 2 * 864e5;
      persist();
      hideBnr();
    },
  );
}
function start() {
  if (HAD && !S.onb) S.onb = 1;
  if (!HAD && !S.onb) S.mode = 'auto';
  applyTheme();
  const q = [];
  if (S.lock && !canLock()) {
    gate(
      '<h1>Ledger locked</h1><p>Open this app over HTTPS in a browser with Web Crypto support to unlock your records.</p>',
    );
    return;
  }
  if (S.lock) q.push(lockStep);
  if (typeof CORRUPT != 'undefined' && CORRUPT)
    q.push((d) => {
      gate(
        '<div class="gh"><b class="gt">Heads up</b></div><p class="lbl gp">Your saved data couldn’t be read. A copy was kept on this phone. If numbers look wrong, restore a backup in Settings.</p><button class="btn" data-a="ok">OK</button>',
      );
      acts = { ok: d };
    });
  if (!S.onb) q.push(onboard);
  else {
    if ((S.pol || 0) < self.POLICY_VER) q.push(policy);
    if (S.seen !== self.APP_VER) q.push(wnew);
  }
  const next = () => {
    const s = q.shift();
    if (s) return s(next);
    ungate();
    postRecurring();
    compact();
    render();
    if (location.hash === '#feedback') {
      S.prev = 0;
      S.tab = 4;
      render();
      const feedback = $('#feedback');
      if (feedback) {
        feedback.open = true;
        feedback.scrollIntoView({ block: 'start' });
      }
    } else if (!openQuickAdd()) chk();
    setTimeout(nudge, 1500);
  };
  next();
  setTimeout(() => $('#sp').classList.add('out'), 1000);
}
start();
