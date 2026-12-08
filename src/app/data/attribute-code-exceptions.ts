/* Admin > Attribute Code Exceptions: what each attribute code changes on a joint's routing, applied
   after the normal routing is built (Routing Settings, Signoff Type to Routing). One row per code
   and routing. A regular routing and its NQC row are separate routings with separate rows. The model,
   the starting rows, load and save (localStorage). The rules that apply them are in
   weld-record/attribute-codes-logic/exception-effects.ts. */
import { STORAGE } from './storage-keys';
import { SHIPBOARD_FIELD } from '../weld-record/catalogs/field-catalog';
import { ConditionGroup } from '../weld-record/conditions-logic/condition-group';
import { all, is, isNot, mapClauses } from '../weld-record/conditions-logic/condition-builders';
import { NQC_SPLIT_STEP_IDS, nqcStepId } from './welding-step-ids';

/* a Type the signer may pick only while its condition matches */
export interface TypeAllowedWhen {
  type: string;
  when: ConditionGroup;
}

export interface AttributeCodeException {
  code: string;
  /* the Routing Settings routing's id; an NQC row ('nqc-<id>') has its own rows */
  routing: string;
  /* extra conditions on top of the code being on the joint; none = always */
  when?: ConditionGroup;
  routingChange?: 'add' | 'drop';
  /* only = the routing offers just these Types; add = these Types are offered as well */
  typesMode?: 'only' | 'add';
  types?: string[];
  /* a Signoff Form field asked, required, above the Type on the routing's signoff */
  asks?: string;
  /* the asked field's answer stays when the signer changes the Type (the rest of the form clears) */
  keepAnswer?: boolean;
  /* Types the signer may pick only while their condition matches; it can read this routing's answers
     ('self.<key>'), such as the asked field */
  typeAllowedWhen?: TypeAllowedWhen[];
  /* an RT signoff needs at least this Degree of RT Performed */
  minRt?: number;
}

/* Field condition clause ids the Applies when editor offers beyond Joint Details */
export const ROOT_WELD_PROCESS = 'step.root-weld.weldProcess';
export const FINAL_WELD_PROCESS = 'step.final-weld.weldProcess';

const rtTaken = (field: 'rtRoot' | 'rtFinal') => all(isNot(field, '', 'NA'));
/* the routing was signed with "ID is accessible" Yes */
const signedAccessible = (routing: string) => all(is(`step.${routing}.idAccessible`, 'Yes'));
/* "ID is accessible" asked above the Type and kept when the Type changes */
const ASKS_ACCESSIBLE = { asks: 'idAccessible', keepAnswer: true } as const;
/* the Type may be picked only with "ID is accessible" Yes on the same signoff */
const accessibleYes = (type: string): TypeAllowedWhen => ({ type, when: all(is('self.idAccessible', 'yes')) });
const notMtPt = (field: string) => all(isNot(field, 'MT', 'PT', 'MT/PT'));
const shop = (field: 'rtRoot' | 'rtFinal') => all(is(SHIPBOARD_FIELD, 'No'), isNot(field, '', 'NA'));
const gtaw = (field: string) => all(is(field, 'gtaw'));

/* a seed row's copy for the routing's NQC row, reading the NQC rows' answers */
function withNqcCopy(row: AttributeCodeException): AttributeCodeException[] {
  if (!NQC_SPLIT_STEP_IDS.includes(row.routing)) return [row];
  const field = (f: string) => f.replace(/^step\.([^.]+)\./, (m, id) => NQC_SPLIT_STEP_IDS.includes(id) ? `step.${nqcStepId(id)}.` : m);
  const when = row.when && mapClauses(row.when, c => ({ ...c, field: field(c.field) }));
  return [row, { ...row, routing: nqcStepId(row.routing), ...(when ? { when } : {}) }];
}

/* the demo's reading of each code (docs/ATTRIBUTE-CODES-PLAN.md); every row is an assumption to confirm */
const REGULAR_SEEDS: AttributeCodeException[] = [
  /* PR, confirmed 2026-10-27: Final PT of the weld root from the inside replaces Final RT */
  { code: 'PR', routing: 'final-ndt-mtpt', ...ASKS_ACCESSIBLE },
  { code: 'PR', routing: 'final-ndt-utrt', when: signedAccessible('final-ndt-mtpt'), routingChange: 'drop' },
  { code: 'PM', routing: 'final-ndt-mtpt', typesMode: 'add', types: ['pt'] },
  ...['FC', 'BJ'].flatMap((code): AttributeCodeException[] => [
    { code, routing: 'final-ndt-vt5x', routingChange: 'add', typesMode: 'only', types: ['vt'] },
    { code, routing: 'final-ndt-mtpt', routingChange: 'drop' },
    { code, routing: 'final-ndt-utrt', routingChange: 'drop' },
  ]),
  { code: 'PU', routing: 'final-ndt-mtpt', routingChange: 'add', typesMode: 'only', types: ['pt'] },
  { code: 'PU', routing: 'final-ndt-utrt', routingChange: 'add', typesMode: 'only', types: ['ut'] },
  ...(['root', 'final'] as const).map((phase): AttributeCodeException => ({
    code: 'SI', routing: `${phase}-ndt-utrt`, when: shop(phase === 'root' ? 'rtRoot' : 'rtFinal'),
    typesMode: 'add', types: ['vt'], ...ASKS_ACCESSIBLE, typeAllowedWhen: [accessibleYes('vt')],
  })),
  { code: 'RX', routing: 'root-ndt-mtpt', routingChange: 'add', typesMode: 'only', types: ['pt'] },
  { code: 'RX', routing: 'final-ndt-utrt', routingChange: 'add', typesMode: 'only', types: ['rt'] },
  ...([['root', 'ndtRoot'], ['layer', 'ndtEach'], ['final', 'ndtFinal']] as const).map(([phase, field]): AttributeCodeException => ({
    code: 'IA', routing: `${phase}-ndt-mtpt`, when: notMtPt(field), routingChange: 'add',
    typesMode: 'only', types: ['pt', 'mt'], ...ASKS_ACCESSIBLE,
  })),
  ...(['root', 'final'] as const).map((phase): AttributeCodeException => ({
    code: 'IR', routing: `${phase}-ndt-utrt`, when: rtTaken(phase === 'root' ? 'rtRoot' : 'rtFinal'),
    typesMode: 'add', types: ['pt', 'mt'], ...ASKS_ACCESSIBLE, typeAllowedWhen: [accessibleYes('pt'), accessibleYes('mt')],
  })),
  { code: 'LR', routing: 'layer-ndt-mtpt', when: all(is('ndtEach', 'PT', 'MT/PT')),
    typesMode: 'add', types: ['rt'], minRt: 60 },
  { code: 'GV', routing: 'root-ndt-vt5x', when: gtaw(ROOT_WELD_PROCESS), routingChange: 'add', typesMode: 'only', types: ['5x'] },
  { code: 'GV', routing: 'root-ndt-mtpt', when: gtaw(ROOT_WELD_PROCESS), routingChange: 'drop' },
  { code: 'GV', routing: 'root-ndt-utrt', when: gtaw(ROOT_WELD_PROCESS), routingChange: 'drop' },
  { code: 'GV', routing: 'final-ndt-vt5x', when: gtaw(FINAL_WELD_PROCESS), routingChange: 'add', typesMode: 'only', types: ['vt'] },
  { code: 'GV', routing: 'final-ndt-mtpt', when: gtaw(FINAL_WELD_PROCESS), routingChange: 'drop' },
  { code: 'GV', routing: 'final-ndt-utrt', when: gtaw(FINAL_WELD_PROCESS), routingChange: 'drop' },
  { code: 'RI', routing: 'final-ndt-utrt', routingChange: 'add', typesMode: 'only', types: ['rt', 'pt'],
    ...ASKS_ACCESSIBLE, typeAllowedWhen: [accessibleYes('pt')], minRt: 60 },
  { code: 'BP', routing: 'root-ndt-vt5x', routingChange: 'add', typesMode: 'only', types: ['5x'] },
  { code: 'BP', routing: 'root-ndt-mtpt', routingChange: 'add', typesMode: 'add', types: ['pt', 'mt'] },
];
export const SEED_EXCEPTIONS: AttributeCodeException[] = REGULAR_SEEDS.flatMap(withNqcCopy);

export function getAttributeCodeExceptions(): AttributeCodeException[] {
  try {
    const raw = localStorage.getItem(STORAGE.attributeCodeExceptions);
    return raw ? JSON.parse(raw) : SEED_EXCEPTIONS;
  } catch { return SEED_EXCEPTIONS; }
}

export function setAttributeCodeExceptions(rows: AttributeCodeException[]) {
  localStorage.setItem(STORAGE.attributeCodeExceptions, JSON.stringify(rows));
}
