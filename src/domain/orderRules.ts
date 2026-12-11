import type {
  ExtractionDTO,
  Order,
  OrderIssue,
  OrderItem,
  OrderStatus,
} from '../shared/schemas.ts';
import { generateId } from './id.ts';

export function getLocalTodayIso(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Re-evaluates deterministic system issues while preserving AI-detected issues
 * and their resolution state. Idempotent across repeated edits.
 */
export function evaluateOrderIssues(order: Order, todayIso: string = getLocalTodayIso()): OrderIssue[] {
  const aiIssues = order.issues.filter((issue) => issue.origin === 'ai');
  const existingSystemByKey = new Map<string, OrderIssue>();

  for (const issue of order.issues) {
    if (issue.origin === 'system') {
      existingSystemByKey.set(`${issue.type}:${issue.field}`, issue);
    }
  }

  const systemIssues: OrderIssue[] = [];
  const pushSystemIssue = (
    type: OrderIssue['type'],
    severity: OrderIssue['severity'],
    field: string,
    description: string,
    source_excerpt: string | null = null
  ) => {
    const prev = existingSystemByKey.get(`${type}:${field}`);
    systemIssues.push({
      id: prev?.id ?? generateId(),
      type,
      severity,
      field,
      description,
      source_excerpt,
      resolved: false,
      origin: 'system',
    });
  };

  if (order.items.length === 0) {
    pushSystemIssue(
      'missing_detail',
      'critical',
      'items',
      'At least one order item is required before confirming.'
    );
  }

  order.items.forEach((item, index) => {
    if (item.quantity === null || item.quantity <= 0) {
      pushSystemIssue(
        'uncertain_quantity',
        'critical',
        `items[${index}].quantity`,
        `Quantity is missing or uncertain for "${item.description || `Item ${index + 1}`}".`
      );
    }
  });

  if (order.fulfillment_type === 'unknown') {
    pushSystemIssue(
      'missing_detail',
      'critical',
      'fulfillment_type',
      'Specify whether this order is for delivery or pickup.'
    );
  }

  if (order.fulfillment_type === 'delivery' && !order.delivery_address) {
    pushSystemIssue(
      'missing_detail',
      'critical',
      'delivery_address',
      'Delivery address or landmark is missing.'
    );
  }

  const effectiveDate = order.confirmed_date ?? order.requested_date;
  if (!effectiveDate) {
    const wording = order.requested_date_text
      ? `Customer wrote "${order.requested_date_text}" — confirm an exact calendar date.`
      : 'No fulfillment date has been set yet.';
    pushSystemIssue(
      'ambiguous_date',
      'critical',
      'requested_date',
      wording,
      order.requested_date_text
    );
  } else if (effectiveDate < todayIso) {
    pushSystemIssue(
      'ambiguous_date',
      'warning',
      'confirmed_date',
      `Selected date (${effectiveDate}) is in the past.`
    );
  }

  if (!order.customer_name) {
    pushSystemIssue(
      'missing_detail',
      'warning',
      'customer_name',
      'Customer name was not found; add a name or reference so orders do not get mixed up.'
    );
  }

  // Deduplicate AI issues that describe the exact same resolved condition if no longer applicable,
  // while keeping conflict issues until explicitly resolved by the human reviewer.
  return [...aiIssues, ...systemIssues];
}

export function getBlockingIssues(order: Order): OrderIssue[] {
  return order.issues.filter((issue) => issue.severity === 'critical' && !issue.resolved);
}

export function canConfirmOrder(order: Order): { ok: boolean; blockingIssues: OrderIssue[] } {
  const blockingIssues = getBlockingIssues(order);
  return {
    ok: order.items.length > 0 && blockingIssues.length === 0,
    blockingIssues,
  };
}

export function createDraftFromExtraction(
  sourceText: string,
  dto: ExtractionDTO,
  now: Date = new Date()
): Order {
  const orderId = generateId();
  const nowIso = now.toISOString();

  const items: OrderItem[] = dto.items.map((item) => ({
    id: generateId(),
    order_id: orderId,
    description: item.description,
    quantity: item.quantity,
    unit: item.unit,
    variant: item.variant,
    notes: item.notes,
    is_completed: false,
    needs_recheck: false,
  }));

  const aiIssues: OrderIssue[] = dto.issues
    .filter((issue) => {
      // Avoid redundant AI issues for fields that deterministic checks evaluate directly,
      // unless it's a conflict or general note with excerpt context.
      if (issue.type === 'conflict') return true;
      if (issue.field === 'requested_date' || issue.field === 'delivery_address') return false;
      return true;
    })
    .map((issue) => ({
      id: generateId(),
      type: issue.type,
      severity: issue.type === 'conflict' ? 'critical' : 'warning',
      field: issue.field,
      description: issue.description,
      source_excerpt: issue.source_excerpt,
      resolved: false,
      origin: 'ai',
    }));

  const draft: Order = {
    id: orderId,
    customer_name: dto.customer.name,
    customer_contact: dto.customer.contact,
    source_text: sourceText,
    summary: dto.summary,
    fulfillment_type: dto.fulfillment.type,
    requested_date_text: dto.fulfillment.requested_date_text,
    requested_date: dto.fulfillment.requested_date,
    requested_time: dto.fulfillment.requested_time,
    confirmed_date: null,
    confirmed_time: null,
    delivery_address: dto.fulfillment.address,
    special_instructions: dto.special_instructions,
    status: 'draft',
    issues: aiIssues,
    items,
    created_at: nowIso,
    updated_at: nowIso,
    confirmed_at: null,
  };

  return {
    ...draft,
    issues: evaluateOrderIssues(draft, getLocalTodayIso(now)),
  };
}

export function createBlankOrder(sourceText: string = 'Manual order entry', now: Date = new Date()): Order {
  const orderId = generateId();
  const nowIso = now.toISOString();

  const blank: Order = {
    id: orderId,
    customer_name: null,
    customer_contact: null,
    source_text: sourceText.trim() || 'Manual order entry',
    summary: null,
    fulfillment_type: 'unknown',
    requested_date_text: null,
    requested_date: null,
    requested_time: null,
    confirmed_date: null,
    confirmed_time: null,
    delivery_address: null,
    special_instructions: [],
    status: 'draft',
    issues: [],
    items: [
      {
        id: generateId(),
        order_id: orderId,
        description: '',
        quantity: null,
        unit: null,
        variant: null,
        notes: [],
        is_completed: false,
        needs_recheck: false,
      },
    ],
    created_at: nowIso,
    updated_at: nowIso,
    confirmed_at: null,
  };

  return {
    ...blank,
    issues: evaluateOrderIssues(blank, getLocalTodayIso(now)),
  };
}

function itemsAreEqual(a: OrderItem, b: OrderItem): boolean {
  return (
    a.description === b.description &&
    a.quantity === b.quantity &&
    a.unit === b.unit &&
    a.variant === b.variant &&
    a.notes.length === b.notes.length &&
    a.notes.every((n, i) => n === b.notes[i])
  );
}

/**
 * Applies edits to an existing order. If preparation has already begun
 * (`in_progress` or `ready`), modified or added items are flagged with
 * `needs_recheck = true` and unchecked so the owner verifies them.
 */
export function applyOrderEdits(
  previous: Order,
  edited: Order,
  now: Date = new Date()
): { order: Order; recheckCount: number } {
  const prepStarted = previous.status === 'in_progress' || previous.status === 'ready';
  const prevById = new Map(previous.items.map((item) => [item.id, item]));
  let recheckCount = 0;

  const nextItems = edited.items.map((item) => {
    if (!prepStarted) return item;
    const oldItem = prevById.get(item.id);
    if (!oldItem || !itemsAreEqual(oldItem, item)) {
      recheckCount += 1;
      return {
        ...item,
        is_completed: false,
        needs_recheck: true,
      };
    }
    return item;
  });

  const nextOrder: Order = {
    ...edited,
    items: nextItems,
    updated_at: now.toISOString(),
  };

  return {
    order: {
      ...nextOrder,
      issues: evaluateOrderIssues(nextOrder, getLocalTodayIso(now)),
    },
    recheckCount,
  };
}

const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  draft: ['confirmed'],
  confirmed: ['draft', 'in_progress', 'ready', 'completed'],
  in_progress: ['confirmed', 'ready', 'completed'],
  ready: ['in_progress', 'completed'],
  completed: ['ready', 'in_progress'],
};

export function getAllowedNextStatuses(status: OrderStatus): OrderStatus[] {
  return ALLOWED_TRANSITIONS[status];
}

export function transitionOrderStatus(
  order: Order,
  targetStatus: OrderStatus,
  now: Date = new Date()
): { ok: true; order: Order } | { ok: false; error: string } {
  if (order.status === targetStatus) {
    return { ok: true, order };
  }

  if (!ALLOWED_TRANSITIONS[order.status].includes(targetStatus)) {
    return {
      ok: false,
      error: `Cannot move an order directly from "${order.status}" to "${targetStatus}".`,
    };
  }

  const evaluated: Order = {
    ...order,
    issues: evaluateOrderIssues(order, getLocalTodayIso(now)),
  };

  if (targetStatus === 'confirmed') {
    const check = canConfirmOrder(evaluated);
    if (!check.ok) {
      return {
        ok: false,
        error:
          check.blockingIssues[0]?.description ??
          'Resolve all critical missing details or conflicts before confirming.',
      };
    }

    const nowIso = now.toISOString();
    return {
      ok: true,
      order: {
        ...evaluated,
        status: 'confirmed',
        confirmed_date: evaluated.confirmed_date ?? evaluated.requested_date,
        confirmed_time: evaluated.confirmed_time ?? evaluated.requested_time,
        confirmed_at: evaluated.confirmed_at ?? nowIso,
        updated_at: nowIso,
      },
    };
  }

  return {
    ok: true,
    order: {
      ...evaluated,
      status: targetStatus,
      updated_at: now.toISOString(),
    },
  };
}

export function toggleOrderItemCompletion(
  order: Order,
  itemId: string,
  now: Date = new Date()
): Order {
  return {
    ...order,
    items: order.items.map((item) => {
      if (item.id !== itemId) return item;
      const nextCompleted = !item.is_completed;
      return {
        ...item,
        is_completed: nextCompleted,
        needs_recheck: nextCompleted ? false : item.needs_recheck,
      };
    }),
    updated_at: now.toISOString(),
  };
}
