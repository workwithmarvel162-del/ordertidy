import type { Order } from '../shared/schemas.ts';

export interface OrderRepository {
  listOrders(): Promise<Order[]>;
  getOrder(id: string): Promise<Order | null>;
  saveOrder(order: Order): Promise<Order>;
  deleteOrder(id: string): Promise<void>;
  clearAll(): Promise<void>;
}
