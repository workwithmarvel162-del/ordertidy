import { describe, expect, it } from 'vitest';
import {
  ExtractionDTOSchema,
  ExtractRequestSchema,
  MAX_ORDER_TEXT_LENGTH,
  normalizeRawExtraction,
} from '../shared/schemas.ts';

describe('ExtractRequestSchema', () => {
  it('trims valid input', () => {
    const res = ExtractRequestSchema.safeParse({ text: '  20 meatpies for Friday  ' });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.text).toBe('20 meatpies for Friday');
    }
  });

  it('rejects empty or too-short input', () => {
    expect(ExtractRequestSchema.safeParse({ text: '   ' }).success).toBe(false);
    expect(ExtractRequestSchema.safeParse({ text: 'hi' }).success).toBe(false);
  });

  it('rejects input exceeding MAX_ORDER_TEXT_LENGTH', () => {
    const oversized = 'a'.repeat(MAX_ORDER_TEXT_LENGTH + 1);
    expect(ExtractRequestSchema.safeParse({ text: oversized }).success).toBe(false);
  });
});

describe('ExtractionDTOSchema & normalization', () => {
  it('normalizes empty strings to null and validates valid structure', () => {
    const raw = {
      customer: { name: '', contact: '  0241234567  ' },
      items: [
        {
          description: 'Cupcakes',
          quantity: 30,
          unit: '',
          variant: 'Red Velvet',
          notes: ['  No nuts  ', ''],
        },
      ],
      fulfillment: {
        type: 'delivery',
        requested_date_text: 'Friday',
        requested_date: '',
        requested_time: '2pm',
        address: 'East Legon',
      },
      special_instructions: ['Happy Birthday Ama', '   '],
      issues: [
        {
          type: 'ambiguous_date',
          field: 'requested_date',
          description: 'Exact calendar date not stated.',
          source_excerpt: '',
        },
      ],
      summary: '30 Red Velvet cupcakes for delivery to East Legon.',
    };

    const parsed = ExtractionDTOSchema.safeParse(normalizeRawExtraction(raw));
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.customer.name).toBeNull();
      expect(parsed.data.customer.contact).toBe('0241234567');
      expect(parsed.data.items[0]?.unit).toBeNull();
      expect(parsed.data.items[0]?.notes).toEqual(['No nuts']);
      expect(parsed.data.fulfillment.requested_date).toBeNull();
      expect(parsed.data.special_instructions).toEqual(['Happy Birthday Ama']);
    }
  });

  it('rejects invalid requested_date format', () => {
    const raw = {
      customer: { name: 'Ama', contact: null },
      items: [],
      fulfillment: {
        type: 'pickup',
        requested_date_text: 'Friday',
        requested_date: '18/12/2026',
        requested_time: null,
        address: null,
      },
      special_instructions: [],
      issues: [],
      summary: null,
    };

    expect(ExtractionDTOSchema.safeParse(normalizeRawExtraction(raw)).success).toBe(false);
  });
});
