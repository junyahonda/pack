import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

test('the worker serves the cached shell offline from its own scope', async () => {
  const handlers = new Map();
  const storage = new Map([['pack-shell:old', new Map()], ['unrelated', new Map()]]);
  const scope = 'https://example.test/pack/';
  const worker = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8');
  let online = true;
  let claimed = false;
  runInNewContext(worker
    .replace('__PACK_BUILD__', 'test')
    .replace('/* __PACK_SHELL__ */ []', '["index.html", "src/app.js"]'), {
    URL,
    self: {
      registration: { scope },
      clients: { claim: async () => { claimed = true; } },
      addEventListener: (type, listener) => handlers.set(type, listener),
    },
    caches: {
      open: async name => {
        if (!storage.has(name)) storage.set(name, new Map());
        const cache = storage.get(name);
        return { put: async (key, value) => cache.set(key, value), match: async key => cache.get(key) };
      },
      keys: async () => [...storage.keys()],
      delete: async name => storage.delete(name),
    },
    fetch: async url => {
      assert.ok(online, 'offline shell must not use the network');
      assert.equal(url.searchParams.get('pack-build'), 'test');
      return new Response(url.pathname);
    },
  });

  for (const type of ['install', 'activate']) {
    let complete;
    handlers.get(type)({ waitUntil: task => { complete = task; } });
    await complete;
  }
  assert.equal(claimed, true);
  assert.deepEqual([...storage.keys()], ['unrelated', 'pack-shell:test']);

  online = false;
  function request(path, mode = 'cors') {
    let response;
    handlers.get('fetch')({
      request: { method: 'GET', url: new URL(path, scope).href, mode },
      respondWith: task => { response = task; },
    });
    return response;
  }
  assert.equal(await (await request('./?source=link', 'navigate')).text(), '/pack/index.html');
  assert.equal(await (await request('./src/app.js')).text(), '/pack/src/app.js');
  assert.equal(request('/other/', 'navigate'), undefined);
});
