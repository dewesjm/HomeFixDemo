import {
  ConditionGroup, GroupClause, clauseMatches, clauseWithOp, clauseWithValue, clauseWords, groupComplete,
  groupMatches, groupText, hasClauses, newNestedGroup, pruneGroup, withAdded, withItem, withoutItem,
} from './condition-group';
import { conditionsMatch } from './joint-conditions';
import { evaluateCondition } from './form-conditions';
import { whenMatches } from '../qualifications-logic/qual-when';

describe('condition group', () => {
  const c = (field: string, op: GroupClause['op'], value?: string): GroupClause => value === undefined ? { field, op } : { field, op, value };
  const reader = (values: Record<string, string | string[]>) => (field: string) => values[field];

  describe('clauses', () => {
    it('is / is not ignore case and outer spaces', () => {
      expect(clauseMatches(c('f', 'is', ' straw '), 'STRAW')).toBeTrue();
      expect(clauseMatches(c('f', 'is', 'straw'), 'Blue')).toBeFalse();
      expect(clauseMatches(c('f', 'isNot', 'straw'), 'Straw')).toBeFalse();
      expect(clauseMatches(c('f', 'isNot', 'straw'), 'Blue')).toBeTrue();
    });

    it('contains / does not contain look for the text anywhere, any case; blank text never matches', () => {
      expect(clauseMatches(c('f', 'contains', 'ab'), 'xABy')).toBeTrue();
      expect(clauseMatches(c('f', 'contains', 'zz'), 'xABy')).toBeFalse();
      expect(clauseMatches(c('f', 'notContains', 'zz'), 'xABy')).toBeTrue();
      expect(clauseMatches(c('f', 'notContains', 'ab'), 'xABy')).toBeFalse();
      expect(clauseMatches(c('f', 'contains', ' '), 'x')).toBeFalse();
      expect(clauseMatches(c('f', 'notContains', ''), 'x')).toBeFalse();
    });

    it('is blank / is not blank', () => {
      expect(clauseMatches(c('f', 'blank'), '  ')).toBeTrue();
      expect(clauseMatches(c('f', 'blank'), 'x')).toBeFalse();
      expect(clauseMatches(c('f', 'notBlank'), 'x')).toBeTrue();
      expect(clauseMatches(c('f', 'notBlank'), '')).toBeFalse();
    });

    it('a list (attribute codes) matches when any value does', () => {
      expect(clauseMatches(c('codes', 'is', 'b1'), ['A1', 'B1'])).toBeTrue();
      expect(clauseMatches(c('codes', 'isNot', 'b1'), ['A1', 'B1'])).toBeFalse();
      expect(clauseMatches(c('codes', 'isNot', 'C1'), ['A1', 'B1'])).toBeTrue();
      expect(clauseMatches(c('codes', 'blank'), [])).toBeTrue();
      expect(clauseMatches(c('codes', 'notBlank'), [])).toBeFalse();
    });

    it('a field that cannot be read matches no comparison', () => {
      for (const op of ['is', 'isNot', 'contains', 'notContains', 'blank', 'notBlank'] as const) {
        expect(clauseMatches(c('f', op, 'x'), undefined)).withContext(op).toBeFalse();
      }
    });

    it('a clause with no value yet never matches', () => {
      expect(clauseMatches(c('f', 'is'), 'x')).toBeFalse();
      expect(clauseMatches(c('f', 'isNot'), 'x')).toBeFalse();
    });
  });

  describe('groups', () => {
    const g: ConditionGroup = { op: 'all', items: [c('type', 'is', 'VT'), { op: 'any', items: [c('color', 'is', 'Straw'), c('color', 'is', 'Light Blue')] }] };

    it('nests AND and OR', () => {
      expect(groupMatches(g, reader({ type: 'vt', color: 'light blue' }))).toBeTrue();
      expect(groupMatches(g, reader({ type: 'VT', color: 'Blue' }))).toBeFalse();
      expect(groupMatches(g, reader({ type: 'PT', color: 'Straw' }))).toBeFalse();
    });

    it('an empty group means what the place says', () => {
      expect(groupMatches({ op: 'all', items: [] }, reader({}))).toBeTrue();
      expect(groupMatches({ op: 'any', items: [] }, reader({}), false)).toBeFalse();
    });

    it('reads in words, with parentheses round nested groups', () => {
      const words = (x: GroupClause) => clauseWords(x, x.field);
      expect(groupText(g, words)).toBe('type is VT AND (color is Straw OR color is Light Blue)');
      expect(clauseWords(c('Remarks', 'blank'), 'Remarks')).toBe('Remarks is blank');
      expect(clauseWords(c('Joint', 'notContains', 'A'), 'Joint')).toBe('Joint does not contain "A"');
      expect(clauseWords(c('Weld', 'is', 'y'), 'Weld', v => v === 'y' ? 'Yes' : v)).toBe('Weld is Yes');
    });

    it('prunes empty nested groups, knows complete and empty', () => {
      const empty: ConditionGroup = { op: 'all', items: [{ op: 'any', items: [] }] };
      expect(hasClauses(empty)).toBeFalse();
      expect(pruneGroup(empty)).toEqual({ op: 'all', items: [] });
      expect(groupComplete(g)).toBeTrue();
      expect(groupComplete({ op: 'all', items: [c('f', 'is'), c('f', 'blank')] })).toBeFalse();
      expect(groupComplete({ op: 'all', items: [c('f', 'blank')] })).toBeTrue();
    });

    it('edits return new groups', () => {
      const added = withAdded(g, newNestedGroup(g, 'f'));
      expect(added.items.length).toBe(3);
      expect((added.items[2] as ConditionGroup).op).toBe('any');
      expect(withoutItem(added, 0).items.length).toBe(2);
      expect(withItem(g, 0, c('type', 'is', 'PT')).items[0]).toEqual(c('type', 'is', 'PT'));
      expect(g.items[0]).toEqual(c('type', 'is', 'VT'));
    });

    it('a new comparison keeps the value only while it takes the same kind', () => {
      expect(clauseWithOp(c('f', 'is', 'A'), 'isNot', false)).toEqual(c('f', 'isNot', 'A'));
      expect(clauseWithOp(c('f', 'is', 'A'), 'contains', false)).toEqual(c('f', 'contains'));
      expect(clauseWithOp(c('f', 'is', 'A'), 'contains', true)).toEqual(c('f', 'contains', 'A'));
      expect(clauseWithOp(c('f', 'is', 'A'), 'blank', true)).toEqual(c('f', 'blank'));
      expect(clauseWithValue(c('f', 'is', 'A'), '  ')).toEqual(c('f', 'is'));
    });
  });

  describe('old shapes through the shared checker', () => {
    const job = { jointType: 'pipe', nInd: '1' } as never;

    it('Routing Settings rules: is A or B, is not A or B', () => {
      expect(conditionsMatch([[{ field: 'self.color', op: 'is', values: ['straw', 'blue'] }]], job, [],
        { inputs: { color: 'Blue' }, signoffInputs: {} } as never)).toBeTrue();
      expect(conditionsMatch([[{ field: 'self.color', op: 'isNot', values: ['straw', 'blue'] }]], job, [],
        { inputs: { color: 'Blue' }, signoffInputs: {} } as never)).toBeFalse();
      expect(conditionsMatch([], job)).toBeTrue();
    });

    it('Qualifications: an empty When matches nothing; a value that cannot be read matches nothing', () => {
      expect(whenMatches({ op: 'all', items: [] }, () => 'x')).toBeFalse();
      expect(whenMatches({ op: 'all', items: [{ field: 'f', op: 'isNot', values: ['x'] }] }, () => undefined)).toBeFalse();
      expect(whenMatches({ op: 'all', items: [{ field: 'attributeCodes', op: 'is', values: ['b1'] }] }, () => 'A1,B1')).toBeTrue();
    });

    it('Signoff Type Forms compare any case', () => {
      const ctx = { stageId: 'root-weld', inputs: { color: 'STRAW' }, jointDetail: () => '', stageProperty: () => '', priorInput: () => '' };
      expect(evaluateCondition({ all: [{ source: 'field', key: 'color', equals: 'straw' }] }, ctx)).toBeTrue();
      expect(evaluateCondition({ all: [{ source: 'field', key: 'color', anyOf: ['blue', 'Straw'] }] }, ctx)).toBeTrue();
      expect(evaluateCondition({ all: [{ source: 'field', key: 'color' }] }, ctx)).toBeTrue();
      expect(evaluateCondition({ all: [{ source: 'stepId', matches: '^root' }] }, ctx)).toBeTrue();
      expect(evaluateCondition({ all: [{ source: 'stepId', matches: '^fit' }] }, ctx)).toBeFalse();
      expect(evaluateCondition({ any: [] }, ctx)).toBeTrue();
    });
  });
});
