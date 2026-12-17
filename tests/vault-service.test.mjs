import test from 'node:test';
import assert from 'node:assert/strict';
import { createVaultService } from '../src/core/vault-service.js';
import { createMemoryStorage } from '../src/core/storage.js';

test('bili.request forwards skipDelay only when explicitly true', async () => {
  const seen = [];
  const executor = {
    async request(kind, params, hooks) {
      seen.push({ kind, params, hooks });
      return { code: 0, message: '0' };
    },
  };
  const service = createVaultService({
    vault: {},
    storage: createMemoryStorage(),
    executor,
  });
  await service.handle('bili.request', {
    kind: 'relation.modify',
    params: { uid: '123', act: 5 },
    skipDelay: true,
  });
  await service.handle('bili.request', {
    kind: 'relation.modify',
    params: { uid: '124', act: 5 },
  });
  await service.handle('bili.request', {
    kind: 'relation.modify',
    params: { uid: '125', act: 5 },
    skipDelay: false,
  });
  assert.equal(seen[0].hooks.skipDelay, true);
  assert.equal(seen[1].hooks.skipDelay, false);
  assert.equal(seen[2].hooks.skipDelay, false);
  assert.equal(seen[0].kind, 'relation.modify');
  assert.equal(seen[0].params.act, 5);
});
