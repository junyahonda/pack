import { decodeList, encodeList } from './code.js';
import { initialState, keepDraft, openSaved, persistState, readState, saveDraft, storageKey, tripList, trips, withLatestSaved } from './lists.js';
import { panelHistory } from './panels.js';

const $ = id => document.getElementById(id);
const listName = $('list-name');
const items = $('items');
const newItem = $('new-item');
const addMessage = $('add-message');
const listMessage = $('list-message');
const savedPanel = $('saved-panel');
const importPanel = $('import-panel');
const sharePanel = $('share-panel');
const shareCode = $('share-code');
const shareLink = $('share-link');
const shareMessage = $('share-message');
const importCode = $('import-code');
const importMessage = $('import-message');
const storageMessage = $('storage-message');
const makeCode = $('make-code');
let state;
let editing = null;
let draftVersion = 0;

const panels = panelHistory(history, open => {
  savedPanel.open = open.includes('saved');
  importPanel.open = open.includes('import');
  sharePanel.hidden = !open.includes('share');
});
function syncPanels() {
  if (!shareCode.value && history.state?.packPanels?.includes('share')) panels.set('share', false);
  else panels.sync();
}

window.addEventListener('popstate', syncPanels);
for (const [id, panel] of [['saved', savedPanel], ['import', importPanel]]) {
  panel.querySelector('summary').addEventListener('click', event => {
    event.preventDefault();
    panels.set(id, !panel.open);
  });
}

try {
  state = readState(localStorage);
} catch {
  state = initialState();
  showStorageError();
}

function showStorageError() {
  storageMessage.textContent = 'Could not access saved lists on this device. You can still save a copy as a code.';
  storageMessage.hidden = false;
}

function updateState(next) {
  const savedChanged = JSON.stringify(next.saved) !== JSON.stringify(state.saved);
  state = next;
  if (savedChanged) renderSaved();
}

function persist(next = state, updateSaved) {
  try {
    updateState(persistState(localStorage, next, updateSaved));
    storageMessage.hidden = true;
    return true;
  } catch {
    showStorageError();
    return false;
  }
}

window.addEventListener('storage', event => {
  if (event.storageArea !== localStorage || (event.key !== storageKey && event.key !== null)) return;
  try {
    updateState(withLatestSaved(localStorage, state));
  } catch {
    showStorageError();
  }
});

function button(label, className, onClick) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = className;
  element.textContent = label;
  element.addEventListener('click', onClick);
  return element;
}

function iconButton(label, icon, onClick) {
  const element = button('', 'icon-button', onClick);
  element.setAttribute('aria-label', label);
  element.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#${icon}"/></svg>`;
  return element;
}

const tripButtons = Object.entries(trips).map(([key, { label }]) => {
  const element = button(label, 'trip-button', () => {
    switchList({ draft: tripList(key), trip: key, activeId: null }, `${label} checklist loaded.`);
  });
  element.insertAdjacentHTML('afterbegin', `<svg class="icon" aria-hidden="true"><use href="#${key}"/></svg>`);
  $('trip-options').append(element);
  return [key, element];
});

function renderSaved() {
  const savedLists = $('saved-lists');
  $('saved-count').textContent = state.saved.length;
  savedLists.replaceChildren();
  if (state.saved.length === 0) {
    savedLists.textContent = 'No saved lists yet. Use “Save list” to keep one here.';
    return;
  }

  for (const list of state.saved) {
    const row = document.createElement('div');
    row.className = 'saved-row';
    const open = button(list.name, 'saved-open', () => {
      const next = { ...state };
      openSaved(next, list);
      if (!switchList(next, `Opened “${list.name}”.`)) return;
      panels.set('saved', false);
      listName.focus();
    });
    const remove = iconButton(`Delete saved list: ${list.name}`, 'trash', () => {
      if (!confirm(`Delete “${list.name}” from saved lists?`)) return;
      if (!persist(state, next => {
        next.saved = next.saved.filter(saved => saved.id !== list.id);
        if (next.activeId === list.id) next.activeId = null;
      })) return;
      $('saved-panel').querySelector('summary').focus();
    });
    row.append(open, remove);
    savedLists.append(row);
  }
}

function renderProgress() {
  const total = state.draft.items.length;
  const packed = state.draft.items.filter(item => item.checked).length;
  $('packing-count').textContent = `${packed} of ${total} packed`;
  $('packing-progress').max = total || 1;
  $('packing-progress').value = packed;
  $('empty-list').hidden = total > 0;
}

function renderEditor(row, item, index) {
  const form = document.createElement('form');
  form.className = 'item-editor form-row';
  const input = document.createElement('input');
  input.type = 'text';
  input.required = true;
  input.value = item.text;
  input.setAttribute('aria-label', 'Edit item name');
  const save = document.createElement('button');
  save.className = 'primary';
  save.type = 'submit';
  save.textContent = 'Save';
  const cancel = button('Cancel', 'secondary', () => finishEdit(index));
  form.addEventListener('submit', event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    item.text = text;
    draftChanged();
    finishEdit(index);
  });
  form.addEventListener('keydown', event => {
    if (event.key === 'Escape') finishEdit(index);
  });
  form.append(input, save, cancel);
  row.append(form);
}

function finishEdit(index) {
  editing = null;
  renderItems();
  items.children[index]?.querySelector('.icon-button').focus();
}

function renderItems() {
  items.replaceChildren();
  state.draft.items.forEach((item, index) => {
    const row = document.createElement('li');
    if (editing === index) renderEditor(row, item, index);
    else {
      const label = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = item.checked;
      checkbox.addEventListener('change', () => {
        item.checked = checkbox.checked;
        draftChanged();
        renderProgress();
      });
      const text = document.createElement('span');
      text.textContent = item.text;
      label.append(checkbox, text);
      const edit = iconButton(`Edit item: ${item.text}`, 'pencil', () => {
        editing = index;
        renderItems();
        const input = items.children[index].querySelector('input');
        input.focus();
        input.select();
      });
      const remove = iconButton(`Delete item: ${item.text}`, 'trash', () => {
        state.draft.items.splice(index, 1);
        editing = null;
        draftChanged();
        renderItems();
        const next = items.children[Math.min(index, items.children.length - 1)];
        (next?.querySelector('input') ?? newItem).focus();
      });
      row.append(label, edit, remove);
    }
    items.append(row);
  });
  renderProgress();
}

function renderList() {
  editing = null;
  listName.value = state.draft.name;
  for (const [trip, element] of tripButtons) {
    element.setAttribute('aria-pressed', String(state.trip === trip));
  }
  renderItems();
}

function draftChanged() {
  state.dirty = true;
  draftVersion++;
  listMessage.textContent = '';
  shareMessage.textContent = '';
  $('code-stale').hidden = sharePanel.hidden;
  persist();
}

function switchList(next, message) {
  const outgoing = state;
  const incoming = { ...state, ...next, dirty: false };
  if (outgoing.dirty) {
    if (!persist(incoming, current => keepDraft(outgoing, current))) {
      listMessage.textContent = 'Could not keep your edits on this device. Your current list is still open.';
      return false;
    }
    message += ' Previous edits kept as a draft in Saved lists.';
  } else if (!persist(incoming)) {
    state = incoming;
  }
  draftVersion++;
  listMessage.textContent = message;
  shareMessage.textContent = '';
  panels.set('share', false);
  shareCode.value = '';
  shareLink.removeAttribute('href');
  $('code-stale').hidden = true;
  newItem.value = '';
  clearAddError();
  renderList();
  return true;
}

listName.addEventListener('input', () => {
  state.draft.name = listName.value;
  draftChanged();
});

function clearAddError() {
  addMessage.textContent = '';
  newItem.removeAttribute('aria-invalid');
}

newItem.addEventListener('input', clearAddError);

$('add-form').addEventListener('submit', event => {
  event.preventDefault();
  const text = newItem.value.trim();
  if (!text) {
    newItem.setAttribute('aria-invalid', 'true');
    addMessage.textContent = 'Enter a name for the item.';
    return;
  }
  state.draft.items.push({ text, checked: false });
  newItem.value = '';
  clearAddError();
  editing = null;
  draftChanged();
  renderItems();
  newItem.focus({ preventScroll: true });
  requestAnimationFrame(() => newItem.scrollIntoView({ block: 'nearest' }));
});

$('save-list').addEventListener('click', () => {
  if (!persist({ ...state, draft: { ...state.draft } }, saveDraft)) {
    listMessage.textContent = 'Could not save this list on this device.';
    return;
  }
  listName.value = state.draft.name;
  listMessage.textContent = `Saved “${state.draft.name}” on this device.`;
});

function shareUrl(code) {
  const url = new URL(location.href);
  url.hash = code;
  return url.href;
}

makeCode.addEventListener('click', async () => {
  const version = draftVersion;
  makeCode.disabled = true;
  try {
    const name = state.draft.name.trim() || 'Packing list';
    const code = await encodeList({ ...state.draft, name });
    if (version !== draftVersion) return;
    shareCode.value = code;
    shareLink.href = shareUrl(code);
    $('code-stale').hidden = true;
    shareMessage.textContent = '';
    panels.set('share', true);
    listMessage.textContent = 'Code ready. Copy it or share the link.';
  } catch (error) {
    listMessage.textContent = error instanceof RangeError
      ? 'This list is too large to share as one code.'
      : 'Could not make a code. Try a recent version of Chrome.';
  } finally {
    makeCode.disabled = false;
  }
});

async function copy(value, isLink) {
  try {
    await navigator.clipboard.writeText(value);
    shareMessage.textContent = isLink ? 'Share link copied.' : 'Code copied.';
  } catch {
    if (isLink) {
      shareMessage.textContent = 'Could not copy. Press and hold the share link to copy it.';
    } else {
      shareCode.focus();
      shareCode.select();
      shareMessage.textContent = 'Could not copy automatically. Copy the selected code.';
    }
  }
}

$('copy-code').addEventListener('click', () => copy(shareCode.value, false));
$('copy-link').addEventListener('click', () => copy(shareLink.href, true));

async function loadCode(value) {
  let draft;
  try {
    draft = await decodeList(value);
  } catch {
    panels.set('import', true);
    importMessage.textContent = 'That code didn’t work. Paste the full packing code or share link and try again.';
    return false;
  }
  return switchList({ draft, trip: null, activeId: null }, 'Snapshot loaded. Use “Save list” to keep it in Saved lists.');
}

$('import-form').addEventListener('submit', async event => {
  event.preventDefault();
  importMessage.textContent = '';
  if (await loadCode(importCode.value)) {
    importCode.value = '';
    panels.set('import', false);
    listName.focus();
  }
});

renderSaved();
renderList();
syncPanels();

async function loadShareLink() {
  const hash = location.hash;
  if (!hash) return;
  const url = new URL(location.href);
  url.hash = '';
  history.replaceState(history.state, '', url);
  await loadCode(hash);
}

window.addEventListener('hashchange', loadShareLink);
await loadShareLink();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('../sw.js', import.meta.url), { updateViaCache: 'none' })
    .catch(error => console.warn('Could not enable offline access', error));
}
