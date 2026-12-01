import assert from 'node:assert/strict';
import test from 'node:test';
import { deflateSync } from 'node:zlib';
import { decodeList, encodeList } from '../src/code.js';
import { initialState, keepDraft, openSaved, persistState, readState, saveDraft, tripList, trips, writeState } from '../src/lists.js';

test('the five trip types have independent, ready-to-use checklists', () => {
  assert.deepEqual(Object.keys(trips), ['beach', 'ski', 'business', 'weekend', 'kids']);
  for (const type of Object.keys(trips)) {
    const list = tripList(type);
    assert.ok(list.name && list.items.length > 0);
    assert.ok(list.items.every(item => item.text && !item.checked));
    list.items[0].checked = true;
    assert.equal(tripList(type).items[0].checked, false);
  }
});

test('saved local lists keep their own items and update when saved again', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const state = readState(storage);
  assert.deepEqual(state, initialState());
  state.draft.name = ' Summer ';
  state.draft.items[0].checked = true;
  saveDraft(state);
  assert.equal(state.draft.name, 'Summer');
  state.draft.items[0].checked = false;
  writeState(storage, state);
  const reloaded = readState(storage);
  assert.equal(reloaded.draft.items[0].checked, false);
  openSaved(reloaded, reloaded.saved[0]);
  assert.equal(reloaded.draft.items[0].checked, true);
  reloaded.draft.items[0].text = 'Sandals';
  assert.notEqual(reloaded.saved[0].items[0].text, 'Sandals');
  saveDraft(reloaded);
  assert.equal(reloaded.saved.length, 1);
  assert.equal(reloaded.saved[0].items[0].text, 'Sandals');
});

test('a stale tab does not overwrite saved-list changes when it edits or saves', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const oldTab = readState(storage);
  const newTab = readState(storage);
  newTab.draft.name = 'New tab';
  persistState(storage, newTab, saveDraft);

  oldTab.draft.name = 'Old tab';
  persistState(storage, oldTab);
  assert.deepEqual(readState(storage).saved.map(list => list.name), ['New tab']);
  const oldSaved = persistState(storage, oldTab, saveDraft);
  assert.deepEqual(readState(storage).saved.map(list => list.name), ['Old tab', 'New tab']);

  persistState(storage, readState(storage), draft => {
    draft.saved = draft.saved.filter(list => list.id !== oldSaved.activeId);
    draft.activeId = null;
  });
  persistState(storage, oldSaved);
  assert.deepEqual(readState(storage).saved.map(list => list.name), ['New tab']);
  assert.equal(readState(storage).activeId, null);
});

test('keeping unsaved edits creates a draft copy without changing the original saved list', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const original = persistState(storage, initialState(), saveDraft);
  original.draft.items[0].checked = true;
  original.dirty = true;
  const incoming = { ...initialState(), draft: tripList('ski'), trip: 'ski' };
  persistState(storage, incoming, next => keepDraft(original, next));
  const reloaded = readState(storage);

  assert.equal(reloaded.dirty, false);
  assert.deepEqual(reloaded.draft, tripList('ski'));
  assert.deepEqual(reloaded.saved.map(list => list.name), ['Weekend trip (draft)', 'Weekend trip']);
  assert.equal(reloaded.saved[0].items[0].checked, true);
  assert.equal(reloaded.saved[1].id, original.activeId);
  assert.equal(reloaded.saved[1].items[0].checked, false);
});

test('older stored drafts infer whether they have edits', () => {
  const legacy = initialState();
  delete legacy.dirty;
  const storage = { getItem: () => JSON.stringify(legacy) };
  assert.equal(readState(storage).dirty, false);
  legacy.draft.items[0].checked = true;
  assert.equal(readState(storage).dirty, true);
});

test('codes and links round-trip the name, Unicode items, order and checked state', async () => {
  const list = { name: '京都 🏖️', items: [
    { text: 'Crème solaire', checked: true },
    { text: '帽子', checked: false },
  ] };
  const code = await encodeList(list);
  assert.match(code, /^P1\.[\w-]+$/);
  assert.deepEqual(await decodeList(`  ${code}  `), list);
  assert.deepEqual(await decodeList(`https://pack.junyahonda.com/#${code}`), list);
  assert.deepEqual(await decodeList(await encodeList({ name: 'Empty', items: [] })), { name: 'Empty', items: [] });
});

test('an edit creates a new code without changing the previous snapshot', async () => {
  const list = tripList('ski');
  const code = await encodeList(list);
  list.items[0].checked = true;
  list.items.push({ text: 'Hand warmers', checked: false });
  const updated = await encodeList(list);
  assert.notEqual(updated, code);
  assert.deepEqual(await decodeList(code), tripList('ski'));
  assert.deepEqual(await decodeList(updated), list);
});

test('malformed and corrupted codes are rejected', async () => {
  await assert.rejects(decodeList('not a code'));
  await assert.rejects(decodeList('P1.aGVsbG8'));
  const code = await encodeList(tripList('kids'));
  await assert.rejects(decodeList(code.slice(0, -6)));
});

test('snapshots at the byte limit round-trip, but oversized snapshots are rejected', async () => {
  const name = 'x'.repeat(256 * 1024 - JSON.stringify(['', []]).length);
  const list = { name, items: [] };
  assert.deepEqual(await decodeList(await encodeList(list)), list);

  const oversized = name + 'x';
  const compressed = deflateSync(JSON.stringify([oversized, []])).toString('base64url');
  await assert.rejects(decodeList('P1.' + compressed), /snapshot is too large/);
  await assert.rejects(encodeList({ ...list, name: oversized }), /snapshot is too large/);
});
