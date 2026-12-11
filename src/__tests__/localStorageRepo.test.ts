import { describe, expect, it } from 'vitest';
import { createDemoOrder } from '../domain/sampleOrders.ts';
import { CURRENT_SCHEMA_VERSION, STORAGE_KEY } from '../shared/schemas.ts';
import { LocalStorageOrderRepository } from '../storage/localStorageRepo.ts';

class MemoryStorage implements Storage {
  private data = new Map<string, string>();
  get length(): number {
    return this.data.size;
  }
  clear(): void {
    this.data.clear();
  }
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  key(index: number): string | null {
    return Array.from(this.data.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

describe('LocalStorageOrderRepository', () => {
  it('saves, reads, updates, and deletes orders', async () => {
    const repo = new LocalStorageOrderRepository(new MemoryStorage());
    const order = createDemoOrder();

    await repo.saveOrder(order);
    const list = await repo.listOrders();
    expect(list).toHaveLength(1);
    expect(list[0]?.id).toBe(order.id);

    const fetched = await repo.getOrder(order.id);
    expect(fetched?.customer_name).toBe(order.customer_name);

    await repo.deleteOrder(order.id);
    expect(await repo.listOrders()).toHaveLength(0);
  });

  it('recovers valid orders when a single stored record is corrupted', async () => {
    const storage = new MemoryStorage();
    const valid = createDemoOrder();
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema_version: CURRENT_SCHEMA_VERSION,
        orders: [valid, { broken: true }],
      })
    );

    const repo = new LocalStorageOrderRepository(storage);
    const list = await repo.listOrders();
    expect(list).toHaveLength(1);
    expect(list[0]?.id).toBe(valid.id);
  });
});
