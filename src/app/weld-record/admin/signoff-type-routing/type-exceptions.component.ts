/* Admin > Signoff Type to Routing: the Type Exceptions table (on a routing, one Type offered in place of
   another when a condition holds). */
import { Component, output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucidePlus, LucidePencil, LucideCheck, LucideX, LucideTrash2, LucideArrowUp, LucideArrowDown, LucideGripVertical } from '@lucide/angular';
import { typeSourceLabel } from '../../signoff-forms-logic/signoff-type-routing-rules';
import { getSignoffTypeRoutingRows, setSignoffTypeRoutingRows } from '../../../data/signoff-type-routing';
import { getSignoffTypes } from '../../../data/signoff-types';
import { getTemplates } from '../../routing-logic/routing-settings-rules';
import { ConditionEditorComponent } from '../../condition-editor/condition-editor.component';
import { catalogSections } from '../../catalogs/editor-sections';
import { ENABLE_WHEN_FIELDS } from '../../catalogs/field-choices';
import { NO_CONDITION, groupComplete, hasClauses, pruneConditionGroup } from '../../conditions-logic/condition-group';
import { TypeException, typeExceptionCondition } from '../../signoff-forms-logic/type-exceptions';
import { SETTINGS_JOINT_TYPE } from '../joint-type-settings/joint-type-settings';

interface ExceptionRow { id: number; routing: string; rule: TypeException; }

@Component({
  selector: 'app-type-exceptions', standalone: true,
  imports: [FormsModule, ConditionEditorComponent, LucidePlus, LucidePencil, LucideCheck, LucideX, LucideTrash2, LucideArrowUp, LucideArrowDown, LucideGripVertical],
  templateUrl: './type-exceptions.component.html',
})
export class TypeExceptionsComponent {
  /* the joint type whose settings table this page edits (Joint type select, the URL) */
  readonly jointType = inject(SETTINGS_JOINT_TYPE);
  saved = output<void>();
  types = getSignoffTypes(this.jointType);
  get routings() { return getTemplates(this.jointType).filter(t => getSignoffTypeRoutingRows(this.jointType).some(r => r.stepId === t.id)); }
  private seq = 0;
  rows: ExceptionRow[] = this.load();
  editing: number | null = null;
  private original?: ExceptionRow;
  dragId: number | null = null;
  message = '';
  condition = typeExceptionCondition;
  /* the fields an exception's condition can test: Joint Details and the returning inspection's Type */
  readonly sections = catalogSections(ENABLE_WHEN_FIELDS);
  readonly noCondition = NO_CONDITION;
  label(id: string) { return this.routings.find(r => r.id === id)?.label ?? id; }
  typeLabel(id: string) { return this.types.find(t => t.value === id)?.label ?? id; }
  routingSource(routing: string) {
    const row = getSignoffTypeRoutingRows(this.jointType).find(r => r.stepId === routing);
    return row ? typeSourceLabel(row.typeSource) : '';
  }
  private load(): ExceptionRow[] {
    return getSignoffTypeRoutingRows(this.jointType).flatMap(r => (r.typeExceptions ?? []).map(rule => ({ id: ++this.seq, routing: r.stepId, rule: structuredClone(rule) })));
  }
  add() {
    const row = { id: ++this.seq, routing: '', rule: { from: 'pt', to: '5x' } };
    this.rows = [row, ...this.rows]; this.editing = row.id; this.original = undefined;
  }
  edit(row: ExceptionRow) { this.original = structuredClone(row); this.editing = row.id; }
  cancel(row: ExceptionRow) {
    this.rows = this.original ? this.rows.map(r => r.id === row.id ? this.original! : r) : this.rows.filter(r => r.id !== row.id);
    this.editing = null; this.original = undefined; this.message = '';
  }
  save(row: ExceptionRow) {
    if (!this.routings.some(r => r.id === row.routing) || !this.types.some(t => t.value === row.rule.from) || !this.types.some(t => t.value === row.rule.to)) {
      this.message = 'Select a routing and existing original and replacement Types.'; return;
    }
    if (row.rule.when && !groupComplete(row.rule.when)) { this.message = 'Enter or select a value for every clause'; return; }
    const when = row.rule.when && pruneConditionGroup(row.rule.when);
    row.rule = { from: row.rule.from, to: row.rule.to, ...(hasClauses(when) ? { when } : {}) };
    this.editing = null; this.original = undefined; this.persist();
  }
  remove(row: ExceptionRow) { this.rows = this.rows.filter(r => r.id !== row.id); this.persist(); }
  siblings(row: ExceptionRow) { return this.rows.filter(r => r.routing === row.routing); }
  canMove(row: ExceptionRow, delta: number) {
    const siblings = this.siblings(row); const index = siblings.indexOf(row) + delta;
    return this.editing === null && index >= 0 && index < siblings.length;
  }
  move(row: ExceptionRow, delta: number) {
    if (!this.canMove(row, delta)) return;
    this.reorder(row, this.siblings(row)[this.siblings(row).indexOf(row) + delta]);
  }
  private reorder(row: ExceptionRow, target: ExceptionRow) {
    const from = this.rows.indexOf(row), to = this.rows.indexOf(target);
    this.rows.splice(from, 1); this.rows.splice(to, 0, row); this.persist();
  }
  startDrag(event: DragEvent, row: ExceptionRow) {
    if (this.editing !== null) { event.preventDefault(); return; }
    this.dragId = row.id; event.dataTransfer?.setData('text/plain', String(row.id));
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }
  dragOver(event: DragEvent, row: ExceptionRow) {
    if (this.dragId !== row.id && this.rows.some(r => r.id === this.dragId && r.routing === row.routing)) event.preventDefault();
  }
  drop(event: DragEvent, row: ExceptionRow) {
    event.preventDefault(); const from = this.rows.find(r => r.id === this.dragId);
    if (from && from !== row && from.routing === row.routing && this.editing === null) this.reorder(from, row);
    this.dragId = null;
  }
  private persist() {
    setSignoffTypeRoutingRows(this.jointType, getSignoffTypeRoutingRows(this.jointType).map(r => ({ ...r, typeExceptions: this.rows.filter(e => e.routing === r.stepId).map(e => structuredClone(e.rule)) })));
    this.message = 'Type exceptions saved'; this.saved.emit();
  }
}
