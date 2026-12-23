'use strict';
const byId = id => document.getElementById(id);
const practice = location.protocol !== 'chrome-extension:' || location.search === '?practice';
const names = { blur: 'Blur selected text', block: 'Block selected text', sticker: 'Add a sticker' };
const initialMessage = 'Highlight words, then right-click to cover.';
let prefs = { ...Covercut.defaults };
let tabId;
let busy = false;

function styleControls() {
  for (const button of document.querySelectorAll('[data-style]')) {
    button.setAttribute('aria-pressed', button.dataset.style === prefs.style);
  }
  byId('preview').className = prefs.style;
  byId('preview').textContent = prefs.style === 'sticker' ? Covercut.labels[prefs.theme] : '';
  byId('preview').style.setProperty('--swatch', Covercut.colors[prefs.theme]);
  byId('repeats').checked = prefs.repeats;
  byId('palettes').hidden = prefs.style !== 'sticker';
  for (const button of byId('palettes').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', Number(button.value) === prefs.theme);
  }
  byId('theme-name').textContent = Covercut.labels[prefs.theme];
  byId('practice-menu').textContent = names[prefs.style] + ' with Covercut';
}

async function changeStyle(change) {
  prefs = Covercut.settings({ ...prefs, ...change });
  styleControls();
  if (!practice) {
    try { await chrome.storage.local.set(prefs); }
    catch { byId('message').textContent = 'Could not save your preferences.'; }
  }
}

function show(state) {
  const { count = 0, locked, message, unavailable, canUndo, canRedo } = state;
  byId('message').classList.toggle('error', !state.ok || Boolean(state.missing || state.limited));
  byId('message').textContent = message || (locked ? 'Locked against edits. Reloading clears all covers.' :
    count ? 'Check covers after page changes. Reloading clears them.' : initialMessage);
  byId('summary').textContent = count + (count === 1 ? ' cover' : ' covers') + ' on page';
  for (const id of ['cover','scan','quick']) byId(id).disabled = !!(locked || unavailable);
  byId('undo').disabled = locked || !canUndo;
  byId('redo').disabled = locked || !canRedo;
  byId('clear').disabled = locked || !canUndo;
  byId('lock').disabled = !canUndo;
  byId('lock').replaceChildren(icon(locked ? 'unlock' : 'lock'), locked ? 'Unlock covers' : 'Lock covers');
  byId('lock').classList.toggle('dark', !!locked);
}

async function act(action) {
  if (busy) return;
  busy = true;
  byId('confirm').hidden = true;
  byId('lock').hidden = false;
  byId('practice-menu').hidden = true;
  try {
    if (practice && action === 'cover') {
      const selection = getSelection();
      if (selection.isCollapsed || !byId('receipt').contains(selection.getRangeAt(0).commonAncestorContainer)) {
        byId('message').textContent = 'Start by highlighting text inside the sample receipt.';
        return;
      }
    }
    let expected = '';
    if (action === 'scan' || action === 'quick') {
      expected = { words: byId('terms').value };
      for (const id of ['email','phone','number','ip']) expected[id] = byId(id).checked;
    }
    const result = practice ? covercutPage.run(action, prefs, expected) : await runCovercut(tabId, action, { prefs, expected });
    if (action === 'quick' && result.ok && result.found !== 0) {
      byId('terms').value = '';
      byId('quick-panel').open = false;
      byId('quick-panel').querySelector('summary').focus();
    }
    show(result);
  } catch {
    byId('message').textContent = 'Could not reach this tab. Open the menu again.';
  } finally { busy = false; }
}

function setupPractice() {
  document.body.classList.add('practice');
  byId('exercise').hidden = false;
  byId('help').hidden = true;
  const menu = byId('practice-menu');
  byId('receipt').addEventListener('contextmenu', event => {
    if (getSelection().isCollapsed) return;
    event.preventDefault();
    menu.hidden = false;
    menu.style.left = Math.max(0, Math.min(event.clientX, innerWidth - menu.offsetWidth - 8)) + 'px';
    menu.style.top = Math.min(event.clientY, innerHeight - menu.offsetHeight - 8) + 'px';
    menu.onmousedown = e => e.preventDefault();
  });
  document.addEventListener('mousedown', event => {
    if (!menu.contains(event.target)) menu.hidden = true;
    if (event.target.closest('main button')) event.preventDefault();
  });
  menu.onclick = () => act('cover');
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') menu.hidden = true;
    if (event.target.matches('input,textarea') || !event.altKey || !event.shiftKey || event.repeat) return;
    if (event.code === 'KeyX') act('cover');
    if (event.code === 'KeyZ') act('undo');
  });
}

async function start() {
  if (practice) {
    if (/Mac/.test(navigator.platform)) byId('shortcut').textContent = '⌥ ⇧ X';
    setupPractice();
  } else {
    const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
    tabId = active?.id;
    prefs = Covercut.settings(await chrome.storage.local.get(Covercut.defaults));
    const commands = await chrome.commands.getAll();
    const shortcut = commands.find(item => item.name === 'cover')?.shortcut;
    byId('shortcut').hidden = !shortcut;
    byId('shortcut').textContent = shortcut?.replaceAll('+', ' ') || '';
  }
  for (const action of ['cover', 'undo', 'redo', 'lock', 'scan', 'quick']) byId(action).onclick = () => act(action);
  byId('clear').onclick = () => {
    byId('lock').hidden = true;
    byId('confirm').hidden = false;
    byId('cancel').focus();
  };
  byId('cancel').onclick = () => {
    byId('lock').hidden = false;
    byId('confirm').hidden = true;
  };
  byId('reveal').onclick = () => act('clear');
  byId('quick-panel').ontoggle = event => {
    document.body.classList.toggle('scanning', event.currentTarget.open);
  };
  byId('repeats').onchange = e => changeStyle({ repeats: e.target.checked });
  for (const button of document.querySelectorAll('[data-style]')) {
    button.onclick = () => changeStyle({ style: button.dataset.style });
  }
  Covercut.colors.forEach((value, theme) => {
    const button = document.createElement('button');
    button.value = theme;
    button.title = Covercut.labels[theme];
    button.setAttribute('aria-label', button.title);
    button.style.setProperty('--swatch', value);
    button.onclick = () => changeStyle({ theme });
    byId('palettes').append(button);
  });
  const caption = document.createElement('span');
  caption.id = 'theme-name';
  byId('palettes').append(caption);
  styleControls();
  await act('status');
}

start().catch(() => { byId('message').textContent = 'Open a normal tab and try again.'; });
