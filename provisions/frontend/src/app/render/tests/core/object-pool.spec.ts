import { ObjectPool } from '@render/core/object-pool';

describe('ObjectPool', () => {
  const make = () => {
    const disposed: object[] = [];
    const pool = new ObjectPool<{ dirty: boolean }>(
      () => ({ dirty: false }),
      (item) => (item.dirty = false),
      (item) => disposed.push(item),
    );
    return { pool, disposed };
  };

  it('reuses released items', () => {
    const { pool } = make();
    const a = pool.acquire();
    pool.release(a);
    expect(pool.acquire()).toBe(a);
    expect(pool.created).toBe(1);
  });

  it('resets items on release', () => {
    const { pool } = make();
    const a = pool.acquire();
    a.dirty = true;
    pool.release(a);
    expect(a.dirty).toBeFalse();
  });

  it('stays bounded over 1,000 acquire/release cycles', () => {
    const { pool } = make();
    for (let i = 0; i < 1000; i++) pool.release(pool.acquire());
    expect(pool.created).toBe(1);
    expect(pool.size).toBe(1);
  });

  it('disposes idle items on destroy', () => {
    const { pool, disposed } = make();
    pool.release(pool.acquire());
    pool.release(pool.acquire());
    pool.destroy();
    expect(disposed.length).toBe(1);
    expect(pool.size).toBe(0);
  });
});
