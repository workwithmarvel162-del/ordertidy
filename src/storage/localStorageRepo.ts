import {
  CURRENT_SCHEMA_VERSION,
  LocalStoreEnvelopeSchema,
  OrderSchema,
  STORAGE_KEY,
  type Order,
} from '../shared/schemas.ts';
import type { OrderRepository } from './orderRepository.ts';

export class StorageQuotaError extends Error {
  constructor() {
    super(
      'Unable to save order in this browser because local storage is full or restricted (e.g. Private Browsing).'
    );
    this.name = 'StorageQuotaError';
  }
}

export class LocalStorageOrderRepository implements OrderRepository {
  private readonly customStorage?: Storage;

  constructor(storage?: Storage) {
    this.customStorage = storage;
  }

  private getStorage(): Storage {
    return this.customStorage ?? globalThis.localStorage;
  }

  private readOrdersSafe(): Order[] {
    let raw: string | null = null;
    try {
      raw = this.getStorage().getItem(STORAGE_KEY);
    } catch {
      return [];
    }
    if (!raw) return [];

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw);
    } catch {
      return [];
    }

    const envelopeCheck = LocalStoreEnvelopeSchema.safeParse(parsedJson);
    if (envelopeCheck.success) {
      return envelopeCheck.data.orders;
    }

    // Partial recovery: salvage any individually valid order records
    if (
      parsedJson &&
      typeof parsedJson === 'object' &&
      Array.isArray((parsedJson as { orders?: unknown }).orders)
    ) {
      const recovered: Order[] = [];
      for (const candidate of (parsedJson as { orders: unknown[] }).orders) {
        const result = OrderSchema.safeParse(candidate);
        if (result.success) {
          recovered.push(result.data);
        }
      }
      return recovered;
    }

    return [];
  }

  private writeOrdersSafe(orders: Order[]): void {
    const payload = JSON.stringify({
      schema_version: CURRENT_SCHEMA_VERSION,
      orders,
    });
    try {
      this.getStorage().setItem(STORAGE_KEY, payload);
    } catch {
      throw new StorageQuotaError();
    }
  }

  async listOrders(): Promise<Order[]> {
    const orders = this.readOrdersSafe();
    return orders.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }

  async getOrder(id: string): Promise<Order | null> {
    const orders = this.readOrdersSafe();
    return orders.find((o) => o.id === id) ?? null;
  }

  async saveOrder(order: Order): Promise<Order> {
    const validated = OrderSchema.parse(order);
    const orders = this.readOrdersSafe();
    const index = orders.findIndex((o) => o.id === validated.id);
    const updated = [...orders];
    if (index >= 0) {
      updated[index] = validated;
    } else {
      updated.unshift(validated);
    }
    this.writeOrdersSafe(updated);
    return validated;
  }

  async deleteOrder(id: string): Promise<void> {
    const orders = this.readOrdersSafe();
    const filtered = orders.filter((o) => o.id !== id);
    this.writeOrdersSafe(filtered);
  }

  async clearAll(): Promise<void> {
    try {
      this.getStorage().removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage access errors on clear
    }
  }
}

export const orderRepository: OrderRepository = new LocalStorageOrderRepository();
