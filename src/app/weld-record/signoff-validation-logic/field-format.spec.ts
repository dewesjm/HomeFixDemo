import { formatError, numberStep } from './field-format';

type Rules = Parameters<typeof formatError>[0];

describe('field Format checks', () => {
  it('checks a Text field\'s max length', () => {
    const f: Rules = { label: 'Heat Number', type: 'text', maxLength: 4 };
    expect(formatError(f, 'ABCD')).toBe('');
    expect(formatError(f, 'ABCDE')).toBe('Heat Number must be 4 characters or fewer');
    expect(formatError({ ...f, maxLength: undefined }, 'ABCDEFGH')).toBe('');
  });

  it('checks a Number field\'s decimals and lowest/highest allowed', () => {
    const f: Rules = { label: 'Thickness', type: 'number', decimals: 3, min: 0, max: 2 };
    expect(formatError(f, '1.250')).toBe('');
    expect(formatError(f, '1.2505')).toBe('Thickness can have at most 3 decimal places');
    expect(formatError(f, '-1')).toBe('Thickness must be at least 0');
    expect(formatError(f, '2.5')).toBe('Thickness must be at most 2');
    expect(formatError({ label: 'Count', type: 'number', decimals: 0 }, '1.5')).toBe('Count must be a whole number');
    expect(formatError({ label: 'Count', type: 'number', decimals: 1 }, '1.25')).toBe('Count can have at most 1 decimal place');
  });

  it('checks a Number or NC field: a number or NC, then like a Number', () => {
    const f: Rules = { label: 'PH Min', type: 'text', textFormat: 'numberOrNc', decimals: 0, min: 10 };
    expect(formatError(f, 'NC')).toBe('');
    expect(formatError(f, 'nc')).toBe('');
    expect(formatError(f, '150')).toBe('');
    expect(formatError(f, 'abc')).toBe('PH Min must be a number or NC');
    expect(formatError(f, '5')).toBe('PH Min must be at least 10');
    expect(formatError(f, '12.5')).toBe('PH Min must be a whole number');
  });

  it('leaves blank and other field types to the other checks', () => {
    const f: Rules = { label: 'Count', type: 'number', min: 10 };
    expect(formatError(f, '')).toBe('');
    expect(formatError({ label: 'PH Min', type: 'text', textFormat: 'numberOrNc' }, '')).toBe('');
    expect(formatError({ label: 'Pick', type: 'select', maxLength: 1 }, 'long-value')).toBe('');
  });

  it('gives the number box a step only when decimals are set', () => {
    expect(numberStep(undefined)).toBeNull();
    expect(numberStep(0)).toBe('1');
    expect(numberStep(2)).toBe('0.01');
  });
});
