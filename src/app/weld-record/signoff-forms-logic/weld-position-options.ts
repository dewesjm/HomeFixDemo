/* Weld Position choices for the joint page, EWACC's mock and the field catalog. The list comes from
   Weld Engineering (shown as "Navwald" in admin); Weld Record saves the code in lower case. */
import { getWeldPositions } from '../../future/weld-engineering/procedure-service/procedure-catalog-service';

export function weldPositionOptions(): { label: string; value: string }[] {
  return getWeldPositions().map(p => ({ label: `${p.code} - ${p.description}`, value: p.code.toLowerCase() }));
}
