import { MAX_SAVE_BYTES } from '@rxf/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Player, sampleSave, signUp, startTestApp, type TestApp } from './kit.js';

describe('cloud saves (/api/saves)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await startTestApp();
  });
  afterAll(() => t.close());

  const get = (player: Player | null, mode = 'my-land') =>
    t.fastify.inject({ method: 'GET', url: `/api/saves/${mode}`, headers: player ? { cookie: player.cookie } : {} });

  const put = (player: Player | null, body: unknown, headers: Record<string, string>, mode = 'my-land') =>
    t.fastify.inject({
      method: 'PUT',
      url: `/api/saves/${mode}`,
      payload: typeof body === 'string' ? body : JSON.stringify(body),
      headers: { 'content-type': 'application/json', ...(player ? { cookie: player.cookie } : {}), ...headers },
    });

  const first = (player: Player, body: unknown = sampleSave()) => put(player, body, { 'if-none-match': '*' });

  it('has no save for a new player', async () => {
    const player = await signUp(t.fastify);
    const response = await get(player);
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual(expect.objectContaining({ error: 'not_found' }));
  });

  it('stores a first save as revision 1 and gives it back as it was sent', async () => {
    const player = await signUp(t.fastify);
    const response = await put(player, sampleSave(4, { house: { x: 3 } }), { 'if-none-match': '*', 'x-save-id': 'abc-123' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ revision: 1, updatedAt: expect.any(String) });

    const stored = (await get(player)).json();
    expect(stored).toEqual({ data: sampleSave(4, { house: { x: 3 } }), revision: 1, updatedAt: expect.any(String), saveId: 'abc-123' });
  });

  it('raises the revision by one on each write based on the current one', async () => {
    const player = await signUp(t.fastify);
    await first(player);
    const second = await put(player, sampleSave(), { 'if-match': '1' });
    const third = await put(player, sampleSave(), { 'if-match': '"2"' });
    expect(second.json()).toEqual(expect.objectContaining({ revision: 2 }));
    expect(third.json()).toEqual(expect.objectContaining({ revision: 3 }));
  });

  it('edge case 1: refuses a write with an outdated revision, answers with the current save, and stores nothing', async () => {
    const player = await signUp(t.fastify);
    await first(player, sampleSave(4, { tag: 'first' }));
    await put(player, sampleSave(4, { tag: 'second' }), { 'if-match': '1' });

    const stale = await put(player, sampleSave(4, { tag: 'stale' }), { 'if-match': '1' });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toEqual({ error: 'conflict', current: expect.objectContaining({ revision: 2, data: sampleSave(4, { tag: 'second' }) }) });
    expect((await get(player)).json()).toEqual(expect.objectContaining({ revision: 2, data: sampleSave(4, { tag: 'second' }) }));
  });

  it('a second first save (two tabs at once) gets 409', async () => {
    const player = await signUp(t.fastify);
    const [a, b] = await Promise.all([first(player, sampleSave(4, { tab: 'a' })), first(player, sampleSave(4, { tab: 'b' }))]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
  });

  it('two writes on the same revision at once: only one succeeds', async () => {
    const player = await signUp(t.fastify);
    await first(player);
    const [a, b] = await Promise.all([put(player, sampleSave(4, { w: 'a' }), { 'if-match': '1' }), put(player, sampleSave(4, { w: 'b' }), { 'if-match': '1' })]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
    expect((await get(player)).json()).toEqual(expect.objectContaining({ revision: 2 }));
  });

  it('edge case 3: refuses a save over 256 KB with 413, and stores nothing', async () => {
    const player = await signUp(t.fastify);
    const big = sampleSave(4, { padding: 'x'.repeat(MAX_SAVE_BYTES) });
    const response = await first(player, big);
    expect(response.statusCode).toBe(413);
    expect((await get(player)).statusCode).toBe(404);
  });

  it('edge case 3: Fastify also refuses a body far over the limit', async () => {
    const player = await signUp(t.fastify);
    const response = await first(player, sampleSave(4, { padding: 'x'.repeat(MAX_SAVE_BYTES * 2) }));
    expect(response.statusCode).toBe(413);
  });

  it('edge case 4: refuses a save of a newer version than the server knows with 422', async () => {
    const player = await signUp(t.fastify);
    const response = await first(player, sampleSave(5));
    expect(response.statusCode).toBe(422);
    expect(response.json()).toEqual(expect.objectContaining({ error: 'unsupported_version' }));
    expect((await get(player)).statusCode).toBe(404);
  });

  it('edge case 5: refuses a body that is not JSON with 400', async () => {
    const player = await signUp(t.fastify);
    const response = await put(player, '{ not json', { 'if-none-match': '*' });
    expect(response.statusCode).toBe(400);
  });

  it('edge case 5: refuses JSON that is not a save with 400', async () => {
    const player = await signUp(t.fastify);
    for (const body of [{ farm: { plots: [] }, shop: null }, { farm: { version: 1.5 }, shop: null }, { shop: {} }, [1, 2], 'text']) {
      const response = await first(player, body);
      expect(response.statusCode, JSON.stringify(body)).toBe(400);
    }
    expect((await get(player)).statusCode).toBe(404);
  });

  it('accepts an older save version and a save without shop data', async () => {
    const player = await signUp(t.fastify);
    const response = await first(player, { farm: { version: 1, plots: [] }, shop: null });
    expect(response.statusCode).toBe(200);
  });

  it('edge case 6: an unknown mode gives 404', async () => {
    const player = await signUp(t.fastify);
    expect((await get(player, 'demo-farm')).statusCode).toBe(404);
    expect((await put(player, sampleSave(), { 'if-none-match': '*' }, 'demo-farm')).statusCode).toBe(404);
  });

  it('a write without If-Match or If-None-Match gets 428', async () => {
    const player = await signUp(t.fastify);
    expect((await put(player, sampleSave(), {})).statusCode).toBe(428);
  });

  it('refuses a bad If-Match and a bad save id with 400', async () => {
    const player = await signUp(t.fastify);
    expect((await put(player, sampleSave(), { 'if-match': 'abc' })).statusCode).toBe(400);
    expect((await put(player, sampleSave(), { 'if-none-match': '*', 'x-save-id': 'has spaces' })).statusCode).toBe(400);
  });

  it('a write based on a revision when there is no save gets 404', async () => {
    const player = await signUp(t.fastify);
    expect((await put(player, sampleSave(), { 'if-match': '1' })).statusCode).toBe(404);
  });

  it('edge case 7: without a session every save request gets 401', async () => {
    expect((await get(null)).statusCode).toBe(401);
    expect((await put(null, sampleSave(), { 'if-none-match': '*' })).statusCode).toBe(401);
    expect((await put({ cookie: 'better-auth.session_token=forged', id: 'x' }, sampleSave(), { 'if-none-match': '*' })).statusCode).toBe(401);
  });

  it('edge case 10: each player sees only their own save', async () => {
    const ana = await signUp(t.fastify);
    const bao = await signUp(t.fastify);
    await first(ana, sampleSave(4, { owner: 'ana' }));
    expect((await get(bao)).statusCode).toBe(404);
    await first(bao, sampleSave(4, { owner: 'bao' }));
    expect((await get(ana)).json()).toEqual(expect.objectContaining({ data: sampleSave(4, { owner: 'ana' }) }));
  });

  it('edge case 13: the 31st write within a minute gets 429', async () => {
    const player = await signUp(t.fastify);
    await first(player);
    let revision = 1;
    for (let i = 0; i < 29; i += 1) {
      const response = await put(player, sampleSave(), { 'if-match': String(revision) });
      expect(response.statusCode).toBe(200);
      revision += 1;
    }
    const over = await put(player, sampleSave(), { 'if-match': String(revision) });
    expect(over.statusCode).toBe(429);
    expect((await get(player)).json()).toEqual(expect.objectContaining({ revision }));
  });
});
