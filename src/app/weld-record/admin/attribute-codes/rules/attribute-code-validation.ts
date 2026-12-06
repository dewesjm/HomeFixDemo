/* Admin > Attribute Codes row check: the message for a missing Code or Description, or a Code already listed
   (case ignored); '' when the row can be saved. */
import { AttributeCode } from '../../../../data/attribute-codes';

export function attributeCodeError(row: AttributeCode, others: AttributeCode[]): string {
  const code = row.code.trim();
  if (!code || !row.description.trim()) return 'Enter a Code and a Description';
  if (others.some(o => o.code.trim().toLowerCase() === code.toLowerCase())) return 'Attribute code already exists';
  return '';
}
