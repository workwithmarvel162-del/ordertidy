/**
 * Helpers for handing a prepared message off to the user's messaging apps.
 * Nothing here sends a message: it only builds links/values the user acts on.
 */
export function normalizePhoneForWhatsApp(raw: string | null): string | null {
  if (!raw) return null;

  let digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) digits = digits.slice(1);
  if (!/^\d+$/.test(digits)) return null;

  // Ghana local format 0XXXXXXXXX -> 233XXXXXXXXX
  if (/^0\d{9}$/.test(digits)) {
    return `233${digits.slice(1)}`;
  }

  // Already international (10–15 digits without the plus).
  if (/^\d{10,15}$/.test(digits)) {
    return digits;
  }

  return null;
}

export function buildWhatsAppShareUrl(contact: string | null, message: string): string {
  const phone = normalizePhoneForWhatsApp(contact);
  const text = encodeURIComponent(message);
  return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}
