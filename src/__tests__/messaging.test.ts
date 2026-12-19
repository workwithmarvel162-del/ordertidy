import { describe, expect, it } from 'vitest';
import { buildWhatsAppShareUrl, normalizePhoneForWhatsApp } from '../domain/messaging.ts';

describe('messaging', () => {
  it('normalizes Ghana local numbers to international format', () => {
    expect(normalizePhoneForWhatsApp('024 555 0192')).toBe('233245550192');
    expect(normalizePhoneForWhatsApp('0245550192')).toBe('233245550192');
  });

  it('accepts international numbers with spaces, dashes, or a plus', () => {
    expect(normalizePhoneForWhatsApp('+233 24 555 0192')).toBe('233245550192');
    expect(normalizePhoneForWhatsApp('233-24-555-0192')).toBe('233245550192');
    expect(normalizePhoneForWhatsApp('+1 (415) 555-2671')).toBe('14155552671');
  });

  it('returns null for empty or unusable contacts', () => {
    expect(normalizePhoneForWhatsApp(null)).toBeNull();
    expect(normalizePhoneForWhatsApp('')).toBeNull();
    expect(normalizePhoneForWhatsApp('call me maybe')).toBeNull();
    expect(normalizePhoneForWhatsApp('12345')).toBeNull();
  });

  it('builds a WhatsApp link with the encoded message and recipient when known', () => {
    const url = buildWhatsAppShareUrl('024 555 0192', 'Hello Ama,\n10 meatpies & 2 cakes?');
    expect(url).toContain('https://wa.me/233245550192?text=');
    expect(url).toContain(encodeURIComponent('Hello Ama,\n10 meatpies & 2 cakes?'));
  });

  it('falls back to WhatsApp without a recipient when no contact is available', () => {
    const url = buildWhatsAppShareUrl(null, 'Order summary');
    expect(url).toBe(`https://wa.me/?text=${encodeURIComponent('Order summary')}`);
  });
});
