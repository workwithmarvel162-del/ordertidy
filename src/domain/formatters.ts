import type { Order, OrderItem, OrderStatus } from '../shared/schemas.ts';

export const STATUS_LABELS: Record<OrderStatus, string> = {
  draft: 'Draft',
  confirmed: 'Confirmed',
  in_progress: 'In Progress',
  ready: 'Ready for Pickup / Delivery',
  completed: 'Completed',
};

/**
 * Formats a YYYY-MM-DD calendar date in the user's locale without
 * introducing UTC timezone off-by-one day shifts.
 */
export function formatDisplayDate(isoDate: string | null): string | null {
  if (!isoDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const localDate = new Date(year, month, day);
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(localDate);
}

export function formatDisplayDateTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return isoTimestamp;
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatItemLine(
  item: OrderItem,
  options: { includeEmptyUnit?: boolean } = {}
): string {
  const variantPart = item.variant ? ` (${item.variant})` : '';
  const qtyLabel = item.quantity !== null ? String(item.quantity) : '?';
  const unitLabel = item.unit ?? (options.includeEmptyUnit ? 'Not specified' : null);
  const details = unitLabel ? `Qty: ${qtyLabel} | Unit: ${unitLabel}` : `Qty: ${qtyLabel}`;
  return `${item.description}${variantPart} — ${details}`.trim();
}

export function formatChecklistText(order: Order): string {
  const lines: string[] = [];
  const headerName = order.customer_name ? ` — ${order.customer_name}` : '';
  lines.push(`ORDER CHECKLIST${headerName}`);

  const fulfillmentLabel =
    order.fulfillment_type === 'delivery'
      ? 'Delivery'
      : order.fulfillment_type === 'pickup'
        ? 'Pickup'
        : 'Fulfillment TBD';

  const dateText =
    formatDisplayDate(order.confirmed_date ?? order.requested_date) ??
    order.requested_date_text ??
    'Date TBD';
  const timeText = order.confirmed_time ?? order.requested_time;
  const whenPart = timeText ? `${dateText} at ${timeText}` : dateText;

  lines.push(`Status: ${STATUS_LABELS[order.status]} | ${fulfillmentLabel}: ${whenPart}`);

  if (order.delivery_address) {
    lines.push(`Location: ${order.delivery_address}`);
  }
  if (order.customer_contact) {
    lines.push(`Contact: ${order.customer_contact}`);
  }

  lines.push('');
  lines.push('ITEMS:');
  for (const item of order.items) {
    const box = item.is_completed ? '☑' : '☐';
    lines.push(`${box} ${formatItemLine(item, { includeEmptyUnit: true })}`);
    for (const note of item.notes) {
      lines.push(`   - ${note}`);
    }
  }

  if (order.special_instructions.length > 0) {
    lines.push('');
    lines.push('SPECIAL INSTRUCTIONS:');
    for (const instr of order.special_instructions) {
      lines.push(`- ${instr}`);
    }
  }

  return lines.join('\n');
}

export function formatConfirmationMessage(order: Order): string {
  const greeting = order.customer_name
    ? `Hello ${order.customer_name}, thank you for your order! Here is a summary to confirm:`
    : 'Hello, thank you for your order! Here is a summary to confirm:';

  const lines: string[] = [greeting, ''];

  for (const item of order.items) {
    lines.push(`• ${formatItemLine(item)}`);
    for (const note of item.notes) {
      lines.push(`  (${note})`);
    }
  }

  const fulfillmentLabel =
    order.fulfillment_type === 'delivery'
      ? 'Delivery'
      : order.fulfillment_type === 'pickup'
        ? 'Pickup'
        : 'Fulfillment';

  const dateText =
    formatDisplayDate(order.confirmed_date ?? order.requested_date) ??
    order.requested_date_text;
  const timeText = order.confirmed_time ?? order.requested_time;

  if (dateText || timeText) {
    const when = [dateText, timeText].filter(Boolean).join(' at ');
    lines.push('');
    lines.push(`${fulfillmentLabel}: ${when}`);
  } else if (order.fulfillment_type !== 'unknown') {
    lines.push('');
    lines.push(`${fulfillmentLabel}: Date to be confirmed`);
  }

  if (order.delivery_address) {
    lines.push(`Location: ${order.delivery_address}`);
  }

  if (order.special_instructions.length > 0) {
    lines.push(`Notes: ${order.special_instructions.join('; ')}`);
  }

  lines.push('');
  lines.push('Please let me know if everything looks correct!');

  return lines.join('\n');
}
