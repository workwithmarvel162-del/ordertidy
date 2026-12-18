import { describe, expect, it } from 'vitest';
import {
  composeTimeSelectValue,
  getMinuteOptions,
  parseTimeSelectParts,
} from '../domain/time.ts';

describe('time helpers', () => {
  it('parses 12-hour strings with AM/PM into hour, minute, and period', () => {
    expect(parseTimeSelectParts('2:00 PM')).toEqual({
      hour: '2',
      minute: '00',
      period: 'PM',
    });
    expect(parseTimeSelectParts('2pm')).toEqual({
      hour: '2',
      minute: '00',
      period: 'PM',
    });
    expect(parseTimeSelectParts('09:30am')).toEqual({
      hour: '9',
      minute: '30',
      period: 'AM',
    });
  });

  it('converts 24-hour times to 12-hour select parts', () => {
    expect(parseTimeSelectParts('14:30')).toEqual({
      hour: '2',
      minute: '30',
      period: 'PM',
    });
    expect(parseTimeSelectParts('00:15')).toEqual({
      hour: '12',
      minute: '15',
      period: 'AM',
    });
    expect(parseTimeSelectParts('12:00')).toEqual({
      hour: '12',
      minute: '00',
      period: 'PM',
    });
  });

  it('handles empty or qualitative values cleanly', () => {
    expect(parseTimeSelectParts(null)).toEqual({
      hour: '',
      minute: '00',
      period: 'AM',
    });
    expect(parseTimeSelectParts('afternoon')).toEqual({
      hour: '',
      minute: '00',
      period: 'PM',
    });
  });

  it('includes non-standard extracted minutes in sorted order', () => {
    const opts = getMinuteOptions('17');
    expect(opts).toContain('17');
    expect(opts.indexOf('15')).toBeLessThan(opts.indexOf('17'));
    expect(opts.indexOf('17')).toBeLessThan(opts.indexOf('20'));
  });

  it('composes hour, minute, and period or returns null when hour is unset', () => {
    expect(composeTimeSelectValue('2', '30', 'PM')).toBe('2:30 PM');
    expect(composeTimeSelectValue('9', '00', 'AM')).toBe('9:00 AM');
    expect(composeTimeSelectValue('', '30', 'PM')).toBeNull();
  });
});
