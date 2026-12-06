import { AppDatePipe, AppDateTimePipe, formatDate, formatDateTime } from './date-format';

describe('date format', () => {
  it('formats a date as mm/dd/yyyy from a Date, a timestamp or an ISO string', () => {
    const d = new Date(2026, 8, 6, 15, 4);
    expect(formatDate(d)).toBe('09/06/2026');
    expect(formatDate(d.getTime())).toBe('09/06/2026');
    expect(formatDate(d.toISOString())).toBe('09/06/2026');
  });

  it('reads a bare yyyy-mm-dd as that local calendar day', () => {
    expect(formatDate('2026-03-01')).toBe('03/01/2026');
  });

  it('blank or unreadable values give an empty string', () => {
    for (const v of [null, undefined, '', 'not a date', new Date('x')]) {
      expect(formatDate(v)).withContext(String(v)).toBe('');
      expect(formatDateTime(v)).withContext(String(v)).toBe('');
    }
  });

  it('formats time on a 12-hour clock with AM/PM', () => {
    expect(formatDateTime(new Date(2026, 0, 2, 0, 5))).toBe('01/02/2026 12:05 AM');
    expect(formatDateTime(new Date(2026, 0, 2, 12, 0))).toBe('01/02/2026 12:00 PM');
    expect(formatDateTime(new Date(2026, 0, 2, 15, 4))).toBe('01/02/2026 3:04 PM');
    expect(formatDateTime(new Date(2026, 0, 2, 11, 59))).toBe('01/02/2026 11:59 AM');
  });

  it('the pipes use the same formats', () => {
    const d = new Date(2026, 0, 2, 15, 4);
    expect(new AppDatePipe().transform(d)).toBe('01/02/2026');
    expect(new AppDateTimePipe().transform(d)).toBe('01/02/2026 3:04 PM');
  });
});
