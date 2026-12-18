import { describe, expect, it } from 'vitest';
import {
  buildGoogleCalendarUrl,
  buildIcsReminderContent,
  canCreateReminder,
  getIcsFilename,
} from '../domain/calendarReminder.ts';
import { createDemoOrder } from '../domain/sampleOrders.ts';

describe('calendarReminder', () => {
  it('allows reminders only for non-draft orders with a valid date', () => {
    const confirmed = createDemoOrder(new Date('2026-12-10T10:00:00.000Z'));
    expect(canCreateReminder(confirmed)).toBe(true);

    const draft = { ...confirmed, status: 'draft' as const };
    expect(canCreateReminder(draft)).toBe(false);

    const undated = { ...confirmed, confirmed_date: null, requested_date: null };
    expect(canCreateReminder(undated)).toBe(false);
  });

  it('generates valid ICS with VALARM trigger and checklist details', () => {
    const order = {
      ...createDemoOrder(new Date('2026-12-10T10:00:00.000Z')),
      confirmed_date: '2026-12-18',
      confirmed_time: '2:30 PM',
    };

    const ics = buildIcsReminderContent(order, 30, new Date('2026-12-10T10:00:00.000Z'));
    expect(ics).not.toBeNull();
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('DTSTART:20261218T143000');
    expect(ics).toContain('DTEND:20261218T150000');
    expect(ics).toContain('BEGIN:VALARM');
    expect(ics).toContain('TRIGGER:-PT30M');
    expect(ics).toContain('Qty: 24 | Unit: pieces');
    expect(ics).toContain('END:VCALENDAR');
  });

  it('supports at-order-time alarm trigger and all-day fallback when time is unset', () => {
    const order = {
      ...createDemoOrder(new Date('2026-12-10T10:00:00.000Z')),
      confirmed_date: '2026-12-18',
      confirmed_time: null,
      requested_time: null,
    };

    const ics = buildIcsReminderContent(order, 0);
    expect(ics).toContain('DTSTART;VALUE=DATE:20261218');
    expect(ics).toContain('DTEND;VALUE=DATE:20261219');
    expect(ics).toContain('TRIGGER:PT0S');
  });

  it('builds a Google Calendar URL and safe filename', () => {
    const order = {
      ...createDemoOrder(new Date('2026-12-10T10:00:00.000Z')),
      confirmed_date: '2026-12-18',
      confirmed_time: '10:00 AM',
    };

    const url = buildGoogleCalendarUrl(order, 'Africa/Accra');
    expect(url).toContain('https://calendar.google.com/calendar/render?');
    expect(url).toContain('dates=20261218T100000%2F20261218T103000');
    expect(url).toContain('ctz=Africa%2FAccra');

    expect(getIcsFilename(order)).toBe('ordertidy-reminder-efua-mensah-sample-2026-12-18.ics');
  });
});
