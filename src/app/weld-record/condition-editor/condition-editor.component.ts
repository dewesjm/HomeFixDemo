/* The condition editor every admin page uses (conditions-logic/condition-group.ts): an AND/OR group of
   clauses and nested groups, which render this same editor. A clause is a field, a comparison and one
   value: a droplist for a field with a set list, a text box otherwise (and for contains / does not
   contain); is blank / is not blank take none. The page passes the fields it offers (conditions-logic/
   condition-fields.ts) and the words for an empty condition. Edits are emitted as a new group. */
import { Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideX } from '@lucide/angular';
import {
  CLAUSE_OPS, ClauseOp, ConditionGroup, GroupClause, GroupItem, clauseComplete, clauseWithOp, clauseWithValue, isGroup,
  newClause, newNestedGroup, takesText, takesValue, withAdded, withItem, withOp, withoutItem,
} from '../conditions-logic/condition-group';
import { ConditionOption, EditorField, EditorSection } from '../conditions-logic/condition-fields';

@Component({
  selector: 'app-condition-editor',
  standalone: true,
  imports: [FormsModule, LucideX],
  templateUrl: './condition-editor.component.html'
})
export class ConditionEditorComponent {
  group = input.required<ConditionGroup>();
  sections = input.required<EditorSection[]>();
  nested = input(false);
  /* shown under the top group while it has no clauses, e.g. "Always" */
  emptyText = input('');
  changed = output<ConditionGroup>();
  removed = output<void>();

  readonly ops = CLAUSE_OPS;
  readonly takesValue = takesValue;
  readonly complete = clauseComplete;

  private fields = computed(() => new Map(this.sections().flatMap(s => s.fields).map(f => [f.key, f])));
  /* a new clause starts on the first field offered anywhere */
  private firstField = computed(() => this.sections().flatMap(s => s.fields).find(f => !f.hidden && !f.alone)?.key ?? '');

  field(key: string): EditorField | undefined {
    return this.fields().get(key);
  }

  /* the top group's only clause is on an "alone" field: just that clause, compared with "is" */
  aloneRow(): boolean {
    const [t] = this.group().items;
    return !this.nested() && this.group().items.length === 1 && !isGroup(t) && !!this.field(t.field)?.alone;
  }

  /* hidden fields, and alone fields anywhere but the top group's only clause, are offered only to a
     clause already on one; a field no longer listed shows its stored key */
  sectionsFor(current: string): EditorSection[] {
    const aloneOk = !this.nested() && this.group().items.length === 1;
    const out = this.sections()
      .map(s => ({ ...s, fields: s.fields.filter(f => f.key === current || (!f.hidden && (!f.alone || aloneOk))) }))
      .filter(s => s.fields.length);
    return this.field(current) || !current ? out : [{ name: 'Not available', fields: [{ key: current, label: current }] }, ...out];
  }

  asGroup(t: GroupItem): ConditionGroup | null {
    return isGroup(t) ? t : null;
  }

  asClause(t: GroupItem): GroupClause {
    return isGroup(t) ? newClause('') : t;
  }

  /* a saved value no longer listed still shows, rather than a blank box */
  options(c: GroupClause): ConditionOption[] {
    const list = this.field(c.field)?.options ?? [];
    return !c.value || list.some(o => o.value === c.value) ? list : [{ value: c.value, label: c.value }, ...list];
  }

  /* contains / does not contain, or a field with no set list, takes typed text */
  typed(c: GroupClause): boolean {
    return takesText(c.op) || !this.field(c.field)?.options?.length;
  }

  setOp(op: 'all' | 'any') {
    this.changed.emit(withOp(this.group(), op));
  }

  addClause() {
    this.changed.emit(withAdded(this.group(), newClause(this.firstField())));
  }

  addGroup() {
    this.changed.emit(withAdded(this.group(), newNestedGroup(this.group(), this.firstField())));
  }

  /* a new field starts over on "is"; an alone field starts on its first value */
  setField(i: number, key: string) {
    const f = this.field(key);
    this.setItem(i, f?.alone ? { field: key, op: 'is', value: f.options?.[0]?.value ?? '' } : newClause(key));
  }

  setComparison(i: number, op: ClauseOp) {
    const c = this.asClause(this.group().items[i]);
    this.setItem(i, clauseWithOp(c, op, !this.field(c.field)?.options?.length));
  }

  setValue(i: number, value: string) {
    this.setItem(i, clauseWithValue(this.asClause(this.group().items[i]), value));
  }

  setItem(i: number, t: GroupItem) {
    this.changed.emit(withItem(this.group(), i, t));
  }

  removeItem(i: number) {
    this.changed.emit(withoutItem(this.group(), i));
  }
}
