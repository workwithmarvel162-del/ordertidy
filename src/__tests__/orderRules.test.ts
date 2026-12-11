import { describe, expect, it } from 'vitest';
import {
  applyOrderEdits,
  canConfirmOrder,
  createDraftFromExtraction,
  toggleOrderItemCompletion,
  transitionOrderStatus,
} from '../domain/orderRules.ts';
import type { ExtractionDTO } from '../shared/schemas.ts';

function sampleExtraction(overrides: Partial<ExtractionDTO> = {}): ExtractionDTO {
  return {
    customer: { name: 'Efua', contact: '0245550192' },
    items: [
      {
        description: 'Cupcakes',
        quantity: 24,
        unit: 'pieces',
        variant: 'Red Velvet',
        notes: [],
      },
    ],
    fulfillment: {
      type: 'delivery',
      requested_date_text: 'Friday',
      requested_date: null,
      requested_time: '2pm',
      address: 'East Legon',
    },
    special_instructions: [],
    issues: [],
    summary: '24 Red Velvet cupcakes for delivery to East Legon.',
    ...overrides,
  };
}

describe('orderRules', () => {
  it('always starts extracted orders as draft and blocks confirmation when date is missing', () => {
    const draft = createDraftFromExtraction('24 cupcakes to East Legon Friday 2pm', sampleExtraction());
    expect(draft.status).toBe('draft');
    const gate = canConfirmOrder(draft);
    expect(gate.ok).toBe(false);
    expect(gate.blockingIssues.some((i) => i.field === 'requested_date')).toBe(true);

    const blockedTransition = transitionOrderStatus(draft, 'confirmed');
    expect(blockedTransition.ok).toBe(false);
  });

  it('blocks confirmation when an item quantity is null', () => {
    const draft = createDraftFromExtraction(
      'Cupcakes for 2026-12-20 pickup',
      sampleExtraction({
        items: [{ description: 'Cupcakes', quantity: null, unit: null, variant: null, notes: [] }],
        fulfillment: {
          type: 'pickup',
          requested_date_text: '2026-12-20',
          requested_date: '2026-12-20',
          requested_time: null,
          address: null,
        },
      })
    );

    const gate = canConfirmOrder(draft);
    expect(gate.ok).toBe(false);
    expect(gate.blockingIssues.some((i) => i.type === 'uncertain_quantity')).toBe(true);
  });

  it('blocks confirmation when AI conflict is unresolved and allows after resolution', () => {
    const draft = createDraftFromExtraction(
      '12 or 24 cupcakes on 2026-12-20 pickup',
      sampleExtraction({
        fulfillment: {
          type: 'pickup',
          requested_date_text: '2026-12-20',
          requested_date: '2026-12-20',
          requested_time: '10am',
          address: null,
        },
        issues: [
          {
            type: 'conflict',
            field: 'items[0].quantity',
            description: 'Customer mentioned both 12 and 24.',
            source_excerpt: '12 or 24 cupcakes',
          },
        ],
      })
    );

    expect(canConfirmOrder(draft).ok).toBe(false);

    const resolvedDraft = {
      ...draft,
      issues: draft.issues.map((i) => (i.origin === 'ai' ? { ...i, resolved: true } : i)),
    };
    const confirmed = transitionOrderStatus(resolvedDraft, 'confirmed');
    expect(confirmed.ok).toBe(true);
    if (confirmed.ok) {
      expect(confirmed.order.status).toBe('confirmed');
      expect(confirmed.order.confirmed_date).toBe('2026-12-20');
      expect(confirmed.order.confirmed_at).not.toBeNull();
    }
  });

  it('does not auto-complete order when all checklist items are checked', () => {
    const draft = createDraftFromExtraction(
      '24 cupcakes 2026-12-20 pickup',
      sampleExtraction({
        fulfillment: {
          type: 'pickup',
          requested_date_text: '2026-12-20',
          requested_date: '2026-12-20',
          requested_time: '2pm',
          address: null,
        },
      })
    );

    const confirmed = transitionOrderStatus(draft, 'confirmed');
    expect(confirmed.ok).toBe(true);
    if (!confirmed.ok) return;

    const inProg = transitionOrderStatus(confirmed.order, 'in_progress');
    expect(inProg.ok).toBe(true);
    if (!inProg.ok) return;

    const itemId = inProg.order.items[0]!.id;
    const checked = toggleOrderItemCompletion(inProg.order, itemId);
    expect(checked.items[0]?.is_completed).toBe(true);
    expect(checked.status).toBe('in_progress');
  });

  it('flags modified items with needs_recheck when edited after preparation begins', () => {
    const draft = createDraftFromExtraction(
      '24 cupcakes 2026-12-20 pickup',
      sampleExtraction({
        fulfillment: {
          type: 'pickup',
          requested_date_text: '2026-12-20',
          requested_date: '2026-12-20',
          requested_time: '2pm',
          address: null,
        },
      })
    );
    const confirmed = transitionOrderStatus(draft, 'confirmed');
    if (!confirmed.ok) throw new Error('Expected confirm');
    const inProg = transitionOrderStatus(confirmed.order, 'in_progress');
    if (!inProg.ok) throw new Error('Expected in_progress');

    const checked = toggleOrderItemCompletion(inProg.order, inProg.order.items[0]!.id);
    const modified = {
      ...checked,
      items: checked.items.map((item) => ({ ...item, quantity: 36 })),
    };

    const { order: edited, recheckCount } = applyOrderEdits(checked, modified);
    expect(recheckCount).toBe(1);
    expect(edited.items[0]?.needs_recheck).toBe(true);
    expect(edited.items[0]?.is_completed).toBe(false);
  });
});
