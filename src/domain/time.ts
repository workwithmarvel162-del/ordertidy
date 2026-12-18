export type TimePeriod = 'AM' | 'PM';

export const HOUR_OPTIONS = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  '11',
  '12',
] as const;

export const MINUTE_OPTIONS = [
  '00',
  '05',
  '10',
  '15',
  '20',
  '25',
  '30',
  '35',
  '40',
  '45',
  '50',
  '55',
] as const;

export interface TimeSelectParts {
  hour: string; // '' when unset, or '1'..'12'
  minute: string; // '00'..'59'
  period: TimePeriod;
}

/**
 * Parses a stored time string (e.g. "2:00 PM", "2pm", "14:30") into
 * dropdown values for hour, minute, and AM/PM.
 */
export function parseTimeSelectParts(raw: string | null): TimeSelectParts {
  if (!raw || !raw.trim()) {
    return { hour: '', minute: '00', period: 'AM' };
  }

  const trimmed = raw.trim();

  // Match 12-hour formats like "2pm", "2:30 PM", "09:05am"
  const amPmMatch = /^(\d{1,2})(?::(\d{1,2}))?\s*(am|pm)$/i.exec(trimmed);
  if (amPmMatch?.[1] && amPmMatch[3]) {
    const rawHour = Number(amPmMatch[1]);
    const rawMin = amPmMatch[2] ? Number(amPmMatch[2]) : 0;
    const period: TimePeriod = amPmMatch[3].toUpperCase() === 'PM' ? 'PM' : 'AM';

    if (rawHour >= 1 && rawHour <= 12 && rawMin >= 0 && rawMin <= 59) {
      return {
        hour: String(rawHour),
        minute: String(rawMin).padStart(2, '0'),
        period,
      };
    }
    if (rawHour === 0 && rawMin >= 0 && rawMin <= 59) {
      return {
        hour: '12',
        minute: String(rawMin).padStart(2, '0'),
        period: 'AM',
      };
    }
  }

  // Match 24-hour or bare clock formats like "14:30", "00:15", "9:00"
  const clockMatch = /^(\d{1,2}):(\d{1,2})$/.exec(trimmed);
  if (clockMatch?.[1] && clockMatch[2]) {
    const hour24 = Number(clockMatch[1]);
    const min = Number(clockMatch[2]);
    if (hour24 >= 0 && hour24 <= 23 && min >= 0 && min <= 59) {
      const period: TimePeriod = hour24 >= 12 ? 'PM' : 'AM';
      const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
      return {
        hour: String(hour12),
        minute: String(min).padStart(2, '0'),
        period,
      };
    }
  }

  if (/\b(afternoon|evening|night|noon)\b/i.test(trimmed)) {
    return { hour: '', minute: '00', period: 'PM' };
  }

  return { hour: '', minute: '00', period: 'AM' };
}

/**
 * Returns standard 5-minute increments plus any exact AI-extracted minute
 * (e.g. "17") so pre-filled values always appear in the dropdown.
 */
export function getMinuteOptions(currentMinute: string): string[] {
  const base: string[] = [...MINUTE_OPTIONS];
  if (/^\d{2}$/.test(currentMinute) && !base.includes(currentMinute)) {
    const num = Number(currentMinute);
    if (num >= 0 && num <= 59) {
      base.push(currentMinute);
      base.sort((a, b) => Number(a) - Number(b));
    }
  }
  return base;
}

export function composeTimeSelectValue(
  hour: string,
  minute: string,
  period: TimePeriod
): string | null {
  if (!hour) return null;
  const safeMinute = minute || '00';
  return `${hour}:${safeMinute} ${period}`;
}
