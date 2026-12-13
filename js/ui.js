/* Pocket Ledger v1.2 – themes, secondary menu, profile photo. Loaded after app.js, before safe.js. */

/* ---------- themes ---------- */

const lightMQ = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;
function applyTheme() {
  const h = document.documentElement;
  const theme = themeChoice(S.theme);
  h.dataset.theme = theme[0];
  h.dataset.mode = themeMode(S.mode, theme, lightMQ?.matches);
  const bg = getComputedStyle(h).getPropertyValue('--bg').trim(),
    m = document.querySelector('meta[name=theme-color]');
  if (m && bg) m.content = bg;
}
if (lightMQ && lightMQ.addEventListener)
  lightMQ.addEventListener('change', () => {
    if (S.mode == 'auto') applyTheme();
  });

/* ---------- profile photo ---------- */
const okPic = (p) =>
  typeof p == 'string' && p.length < 2e5 && /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(p);
if (!okPic(S.pic)) S.pic = '';
function pickPhoto(file) {
  if (!file || !/^image\//.test(file.type)) return toast('Please choose a photo');
  const url = URL.createObjectURL(file),
    im = new Image();
  im.onload = () => {
    const z = 256,
      c = document.createElement('canvas'),
      m = Math.min(im.width, im.height);
    c.width = c.height = z;
    c.getContext('2d').drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, z, z);
    URL.revokeObjectURL(url);
    S.pic = c.toDataURL('image/jpeg', 0.82);
    persist();
    toast('Photo updated');
    render();
  };
  im.onerror = () => {
    URL.revokeObjectURL(url);
    toast('Couldn’t read that photo');
  };
  im.src = url;
}

/* ---------- keep nav highlight + avatar in sync after every render ---------- */
const _cl = close;
close = function () {
  _cl();
  $('#app').scrollTop = 0;
};
function uiSync() {
  $('#app').scrollTop = 0;
  const nd = dueN().length;
  $('#nav [data-t="8"]').classList.toggle('has-reminders', nd > 0);
  if (S.tab == 0 && nd)
    $('#main').insertAdjacentHTML(
      'afterbegin',
      '<button class="rmd" data-go="6"><b>' +
        nd +
        ' reminder' +
        (nd > 1 ? 's' : '') +
        ' due</b><span>Open Notes</span></button>',
    );
  const v = $('#av');
  if (v) {
    if (okPic(S.pic) && S.tab == 0) {
      v.textContent = '';
      v.style.backgroundImage = 'url("' + S.pic + '")';
      v.classList.add('pic');
    } else {
      v.style.backgroundImage = '';
      v.classList.remove('pic');
    }
  }
}
const _rd2 = render;
render = function (a) {
  _rd2(a);
  uiSync();
};

/* ---------- Settings cards: Profile + Appearance ---------- */
function xa() {
  const card = '<div class="card" style="margin-top:12px">',
    pic = okPic(S.pic);
  const ini = S.name ? S.name.trim().charAt(0).toUpperCase() : '👤';
  const cur = themeChoice(S.theme);
  return (
    card +
    '<span class="lbl">Profile</span><div class="pfr"><div class="pfa"' +
    (pic ? ' style="background-image:url(\'' + S.pic + '\');color:transparent"' : '') +
    '>' +
    sh(ini) +
    '</div>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" id="pfPick">' +
    (pic ? 'Change photo' : 'Add photo') +
    '</button>' +
    (pic ? '<button class="btn ghost" id="pfDel">Remove</button>' : '') +
    '</div></div>' +
    '<input type="file" id="pf" accept="image/*" hidden><p class="lbl" style="margin-top:10px">Your photo stays on this phone.</p></div>' +
    card +
    '<span class="lbl">Appearance</span><div class="seg" style="margin:10px 0 4px">' +
    [
      ['theme', 'Theme'],
      ['auto', 'Auto'],
      ['light', 'Light'],
      ['dark', 'Dark'],
    ]
      .map(
        (k) =>
          '<button data-md="' +
          k[0] +
          '" class="' +
          (S.mode == k[0] ? 'on' : '') +
          '">' +
          k[1] +
          '</button>',
      )
      .join('') +
    '</div>' +
    '<div class="thm" role="group" aria-label="Theme">' +
    THEMES.map(([id, name]) => {
      return (
        '<button type="button" data-th="' +
        id +
        '" aria-pressed="' +
        (cur[0] === id) +
        '"><i aria-hidden="true" data-palette="' +
        id +
        '"></i>' +
        name +
        '</button>'
      );
    }).join('') +
    '</div>' +
    '<p class="lbl">Theme: ' +
    sh(cur[1]) +
    (S.mode == 'auto' ? ' · follows your phone’s light/dark setting' : '') +
    '</p></div>'
  );
}
document.addEventListener('click', (e) => {
  const t = e.target,
    id0 = t.id;
  if (id0 == 'pfPick') $('#pf').click();
  else if (id0 == 'pfDel') {
    S.pic = '';
    persist();
    render();
  } else if (t.closest('button[data-th]')) {
    S.theme = t.closest('button[data-th]').dataset.th;
    S.mode = 'theme';
    applyTheme();
    persist();
    render();
    document.querySelector('button[data-th="' + S.theme + '"]')?.focus({ preventScroll: true });
  } else if (t.closest && t.closest('[data-go]')) {
    go(+t.closest('[data-go]').dataset.go);
  } else if (t.dataset && t.dataset.md) {
    S.mode = t.dataset.md;
    applyTheme();
    persist();
    render();
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id == 'pf') {
    pickPhoto(e.target.files[0]);
    e.target.value = '';
  }
});
