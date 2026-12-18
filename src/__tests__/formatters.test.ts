import { describe, expect, it } from 'vitest';
import { formatChecklistText, formatConfirmationMessage } from '../domain/formatters.ts';
import { createDemoOrder } from '../domain/sampleOrders.ts';

describe('formatters', () => {
  it('formats checklist text with completion symbols and instructions', () => {
    const order = createDemoOrder(new Date('2026-12-10T10:00:00.000Z'));
    const text = formatChecklistText(order);

    expect(text).toContain('ORDER CHECKLIST — Efua Mensah (Sample)');
    expect(text).toContain('☑ Cupcakes (Red Velvet) — Qty: 24 | Unit: pieces');
    expect(text).toContain('☐ Birthday Cake (6-inch small) — Qty: 1 | Unit: cake');
    expect(text).toContain('SPECIAL INSTRUCTIONS:');
    expect(text).toContain('Cake inscription: Happy Birthday Kojo');
  });

  it('formats customer confirmation draft without printing null when optional fields are absent', () => {
    const order = {
      ...createDemoOrder(new Date('2026-12-10T10:00:00.000Z')),
      customer_name: null,
      delivery_address: null,
      confirmed_time: null,
      requested_time: null,
      special_instructions: [],
    };
    const msg = formatConfirmationMessage(order);

    expect(msg).toContain('Hello, thank you for your order!');
    expect(msg).toContain('• Cupcakes (Red Velvet) — Qty: 24 | Unit: pieces');
    expect(msg).toContain('• Birthday Cake (6-inch small) — Qty: 1 | Unit: cake');
    expect(msg).not.toContain('null');
    expect(msg).not.toContain('undefined');
    expect(msg).toContain('Please let me know if everything looks correct!');
  });
});
