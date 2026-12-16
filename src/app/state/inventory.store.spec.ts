import { computed } from '@angular/core';
import { InventoryStore } from './inventory.store';

describe('InventoryStore', () => {
  it('counts what was added and removed, never below zero', () => {
    const store = new InventoryStore();
    expect(store.count('apple')).toBe(0);
    store.add('apple', 3);
    store.remove('apple', 1);
    expect(store.count('apple')).toBe(2);
    store.remove('apple', 5);
    expect(store.count('apple')).toBe(0);
    expect(store.canAdd()).toBeTrue();
  });

  it('updates what is computed from a count', () => {
    const store = new InventoryStore();
    const doubled = computed(() => store.count('apple') * 2);
    expect(doubled()).toBe(0);
    store.add('apple', 3);
    expect(doubled()).toBe(6);
  });
});
