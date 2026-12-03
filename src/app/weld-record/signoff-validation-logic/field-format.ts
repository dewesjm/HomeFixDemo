/* A field's Format from Admin > Signoff Form Fields, checked against a typed value: a Text field's
   max length, and a Number field's decimal places and lowest and highest allowed. A Text field with
   the Number or NC format (PH/IP) must be a number or NC, then is checked like a Number. Blank is
   left to the required check. */
import { isNumberOrNc, SignoffFormField } from '../../data/signoff-form-fields';

type FormatRules = Pick<SignoffFormField, 'label' | 'type' | 'textFormat' | 'maxLength' | 'decimals' | 'min' | 'max'>;

/* how many digits a number has after the decimal point ("2.50" has 2) */
function decimalPlaces(text: string): number {
  const dot = text.indexOf('.');
  return dot < 0 ? 0 : text.length - dot - 1;
}

/* what's wrong with `raw` for this field's Format ('' = nothing) */
export function formatError(f: FormatRules, raw: string | undefined): string {
  const value = String(raw ?? '').trim();
  if (!value) return '';
  const numberOrNc = isNumberOrNc(f);
  if (f.type === 'text' && !numberOrNc) {
    return f.maxLength !== undefined && value.length > f.maxLength ? `${f.label} must be ${f.maxLength} characters or fewer` : '';
  }
  if ((f.type !== 'number' && !numberOrNc) || value.toUpperCase() === 'NC') return '';
  const n = Number(value);
  if (!Number.isFinite(n)) return numberOrNc ? `${f.label} must be a number or NC` : '';
  if (f.decimals === 0 && !Number.isInteger(n)) return `${f.label} must be a whole number`;
  if (f.decimals !== undefined && decimalPlaces(value) > f.decimals) {
    return `${f.label} can have at most ${f.decimals} ${f.decimals === 1 ? 'decimal place' : 'decimal places'}`;
  }
  if (f.min !== undefined && n < f.min) return `${f.label} must be at least ${f.min}`;
  if (f.max !== undefined && n > f.max) return `${f.label} must be at most ${f.max}`;
  return '';
}

/* the number box's step attribute: 1 for whole numbers, 0.01 for two decimals; none when not set */
export function numberStep(decimals: number | undefined): string | null {
  return decimals === undefined ? null : decimals === 0 ? '1' : (1 / 10 ** decimals).toFixed(decimals);
}
