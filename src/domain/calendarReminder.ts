import type { Order } from '../shared/schemas.ts';
import { formatChecklistText } from './formatters.ts';
import { parseTimeSelectParts } from './time.ts';

export interface ReminderOption {
  minutes: number;
  label: string;
}

export const REMINDER_LEAD_OPTIONS: ReminderOption[] = [
  { minutes: 0, label: 'At order time' },
  { minutes: 15, label: '15 minutes before' },
  { minutes: 30, label: '30 minutes before' },
  { minutes: 60, label: '1 hour before' },
  { minutes: 120, label: '2 hours before' },
  { minutes: 1440, label: '1 day before' },
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatLocalDateCompact(date: Date): string {
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`;
}

function formatLocalDateTimeCompact(date: Date): string {
  return `${formatLocalDateCompact(date)}T${pad2(date.getHours())}${pad2(date.getMinutes())}00`;
}

function formatUtcStamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

interface ResolvedReminderWindow {
  isAllDay: boolean;
  startCompact: string;
  endCompact: string;
  dateStr: string;
}

function resolveReminderWindow(order: Order): ResolvedReminderWindow | null {
  const dateStr = order.confirmed_date ?? order.requested_date;
  if (!dateStr) return null;

  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!dateMatch) return null;

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);

  const timeParts = parseTimeSelectParts(order.confirmed_time ?? order.requested_time);

  if (!timeParts.hour) {
    const start = new Date(year, month - 1, day);
    const end = new Date(year, month - 1, day + 1);
    return {
      isAllDay: true,
      startCompact: formatLocalDateCompact(start),
      endCompact: formatLocalDateCompact(end),
      dateStr,
    };
  }

  const rawHour = Number(timeParts.hour);
  const minute = Number(timeParts.minute || '0');
  let hour24 = rawHour;
  if (timeParts.period === 'AM') {
    hour24 = rawHour === 12 ? 0 : rawHour;
  } else {
    hour24 = rawHour === 12 ? 12 : rawHour + 12;
  }

  const start = new Date(year, month - 1, day, hour24, minute, 0);
  const end = new Date(year, month - 1, day, hour24, minute + 30, 0);

  return {
    isAllDay: false,
    startCompact: formatLocalDateTimeCompact(start),
    endCompact: formatLocalDateTimeCompact(end),
    dateStr,
  };
}

function buildReminderTitle(order: Order): string {
  const who = order.customer_name || 'Customer Order';
  const kind =
    order.fulfillment_type === 'delivery'
      ? 'Delivery'
      : order.fulfillment_type === 'pickup'
        ? 'Pickup'
        : 'Order';
  const firstItem = order.items[0]?.description;
  const suffix =
    order.items.length > 1 && firstItem
      ? `${firstItem} +${order.items.length - 1} more`
      : firstItem ?? '';

  return suffix ? `OrderTidy ${kind}: ${who} (${suffix})` : `OrderTidy ${kind}: ${who}`;
}

export function canCreateReminder(order: Order): boolean {
  return order.status !== 'draft' && resolveReminderWindow(order) !== null;
}

export function buildGoogleCalendarUrl(order: Order, timezone?: string): string | null {
  const window = resolveReminderWindow(order);
  if (!window) return null;

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: buildReminderTitle(order),
    dates: `${window.startCompact}/${window.endCompact}`,
    details: formatChecklistText(order),
  });

  if (order.delivery_address) {
    params.set('location', order.delivery_address);
  } else if (order.fulfillment_type === 'pickup') {
    params.set('location', 'Customer Pickup');
  }

  const tz =
    timezone ??
    (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined);
  if (tz && !window.isAllDay) {
    params.set('ctz', tz);
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildIcsReminderContent(
  order: Order,
  reminderMinutesBefore = 30,
  now: Date = new Date()
): string | null {
  const window = resolveReminderWindow(order);
  if (!window) return null;

  const title = buildReminderTitle(order);
  const location =
    order.delivery_address ??
    (order.fulfillment_type === 'pickup' ? 'Customer Pickup' : '');
  const description = formatChecklistText(order);

  const safeMinutes = Math.max(0, Math.round(reminderMinutesBefore));
  const triggerLine = safeMinutes === 0 ? 'TRIGGER:PT0S' : `TRIGGER:-PT${safeMinutes}M`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//OrderTidy//Order Reminder//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${order.id}@ordertidy`,
    `DTSTAMP:${formatUtcStamp(now)}`,
    window.isAllDay
      ? `DTSTART;VALUE=DATE:${window.startCompact}`
      : `DTSTART:${window.startCompact}`,
    window.isAllDay
      ? `DTEND;VALUE=DATE:${window.endCompact}`
      : `DTEND:${window.endCompact}`,
    `SUMMARY:${escapeIcsText(title)}`,
  ];

  if (location) {
    lines.push(`LOCATION:${escapeIcsText(location)}`);
  }

  lines.push(
    `DESCRIPTION:${escapeIcsText(description)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(title)}`,
    triggerLine,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  );

  return `${lines.join('\r\n')}\r\n`;
}

export function getIcsFilename(order: Order): string {
  const datePart = order.confirmed_date ?? order.requested_date ?? 'order';
  const nameSlug = (order.customer_name ?? 'customer')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 24);
  return `ordertidy-reminder-${nameSlug || 'order'}-${datePart}.ics`;
}
