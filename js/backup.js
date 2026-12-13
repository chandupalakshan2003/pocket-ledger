// Versioned file format. The key exists only for the duration of a backup or restore.
async function backupKey(password, salt) {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
async function protectBackup(data, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await backupKey(password, salt);
  const bytes = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      new TextEncoder().encode(JSON.stringify(data)),
    ),
  );
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 24576) chunks.push(b64(bytes.subarray(i, i + 24576)));
  return { format: 'pocket-ledger-aes-v1', salt: b64(salt), iv: b64(iv), payload: chunks.join('') };
}
async function unlockBackup(file, password) {
  if (file.format !== 'pocket-ledger-aes-v1') throw Error('Unsupported format');
  const key = await backupKey(password, unb64(file.salt));
  const bytes = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: unb64(file.iv) },
    key,
    unb64(file.payload),
  );
  return JSON.parse(new TextDecoder().decode(bytes));
}
function saveBackup() {
  if (!canLock())
    return cfm(
      'Unencrypted backup',
      'Encryption is unavailable here. Anyone with the file can read your ledger. Continue?',
      () => downloadBackup(bkObj()),
      'Save plain JSON',
    );
  backupPrompt();
}
function backupPrompt(file) {
  const restore = !!file;
  if (!canLock()) return toast('Open over HTTPS to unlock this backup');
  close();
  const sheet = $('#sheet');
  sheet.innerHTML = `<form class="plan-form"><h1>${restore ? 'Unlock backup' : 'Protect backup'}</h1>
 <p class="lbl">${restore ? 'Enter the password used when saving this file.' : 'Use at least 12 characters. Keep your password safe. It cannot be recovered.'}</p>
 <label>Password<input name="secret" type="password" autocomplete="${restore ? 'current' : 'new'}-password" required minlength="12"></label>
 ${restore ? '' : '<label>Confirm password<input name="repeat" type="password" autocomplete="new-password" required></label>'}
 <p role="alert" class="err"></p>
 <button type="submit" class="btn">${restore ? 'Unlock' : 'Save encrypted file'}</button>
 <button type="button" class="btn ghost" data-plan="cancel">Cancel</button></form>`;
  const form = sheet.querySelector('form');
  form.onsubmit = async (event) => {
    event.preventDefault();
    const password = form.elements.secret.value,
      error = form.querySelector('.err'),
      button = form.querySelector('[type=submit]');
    if (!restore && password !== form.elements.repeat.value) {
      error.textContent = 'Passwords do not match';
      return;
    }
    if (button.disabled) return;
    button.disabled = true;
    try {
      const data = restore ? await unlockBackup(file, password) : await protectBackup(bkObj(), password);
      if (sheet.contains(form) && sheet.classList.contains('on') && !gt.classList.contains('on')) {
        close();
        if (restore) confirmRestore(data);
        else downloadBackup(data);
      }
    } catch {
      error.textContent = restore ? 'Wrong password or damaged backup' : 'Could not protect this backup';
    } finally {
      button.disabled = false;
    }
  };
  sheet.classList.add('on');
  $('#dim').classList.add('on');
  syncDialog();
  form.elements.secret.focus();
}
function confirmRestore(data) {
  const replacement = cleanBackup(data);
  cfm(
    'Replace this ledger?',
    'Restore ' +
      replacement.tx.length +
      ' entries and replace current records, plans and profile? Save a backup first if you need to keep them.',
    () => {
      const before = JSON.stringify(S);
      Object.assign(S, replacement);
      persist();
      if (!saveOK) {
        Object.assign(S, JSON.parse(before));
        render();
        toast('Restore failed. Check available storage.');
        return;
      }
      render();
      toast('Backup restored', () => Object.assign(S, JSON.parse(before)));
    },
    'Restore backup',
  );
}
M.addEventListener('change', async (event) => {
  if (event.target.id !== 'rf') return;
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  if (file.size > 12e6) return toast('That file is too large');
  try {
    const data = JSON.parse(await file.text());
    if (gt.classList.contains('on')) return;
    if (data.format) return backupPrompt(data);
    confirmRestore(data);
  } catch {
    toast('That file is not a valid ledger backup');
  }
});
