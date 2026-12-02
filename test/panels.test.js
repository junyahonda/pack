import assert from 'node:assert/strict';
import test from 'node:test';
import { panelHistory } from '../src/panels.js';

test('Back closes open panels instead of leaving the app', () => {
  const entries = [null];
  let index = 0;
  let shown;
  const history = {
    get state() { return entries[index]; },
    pushState(state) { entries.splice(++index, Infinity, state); },
    replaceState(state) { entries[index] = state; },
    back() { index--; },
  };
  const panels = panelHistory(history, open => { shown = open; });

  panels.set('import', true);
  assert.equal(index, 1);
  assert.deepEqual(shown, ['import']);
  panels.set('saved', true);
  assert.equal(index, 1);
  assert.deepEqual(shown, ['import', 'saved']);
  history.back();
  panels.sync();
  assert.equal(index, 0);
  assert.deepEqual(shown, []);

  panels.set('share', true);
  panels.set('share', false);
  assert.equal(index, 0);
  assert.deepEqual(shown, []);
});
