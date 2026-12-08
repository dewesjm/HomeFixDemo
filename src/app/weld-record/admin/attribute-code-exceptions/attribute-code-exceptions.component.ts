/* Admin > Attribute Code Exceptions: what each attribute code changes on a joint's routing
   (data/attribute-code-exceptions.ts); rows are added, edited and removed here */
import { Component, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucidePencil, LucideCheck, LucideX, LucideTrash2 } from '@lucide/angular';

import { ToastService } from '../../../shared/toast.service';
import { ConfirmService } from '../../../shared/confirm.service';
import { TableState } from '../../../shared/table-state';
import { TableToolbarComponent } from '../../../shared/table-toolbar.component';
import { SortHeaderComponent } from '../../../shared/sort-header.component';
import { downloadCsv } from '../../../shared/export-csv';
import { PROGRESSION_ATTRIBUTE_CODES } from '../../../data/attribute-codes';
import { getTemplates } from '../../routing-logic/routing-settings-rules';
import { ConditionGroup, NO_CONDITION, groupComplete, hasClauses, pruneConditionGroup } from '../../conditions-logic/condition-group';
import { ConditionEditorComponent } from '../../condition-editor/condition-editor.component';
import { catalogSections } from '../../catalogs/editor-sections';
import { getSignoffTypes } from '../../../data/signoff-types';
import { getSignoffTypeRoutingRows } from '../../../data/signoff-type-routing';
import { AttributeCodeException, getAttributeCodeExceptions, setAttributeCodeExceptions } from '../../../data/attribute-code-exceptions';
import { activeFormFields } from '../../catalogs/field-catalog';
import { EditorSection } from '../../conditions-logic/condition-fields';
import {
  appliesWhenText, asksText, exceptionConditionFields, minRtText, routingChangeText, typeAllowedConditionFields,
  typeAllowedText, typesText,
} from '../../attribute-codes-logic/exception-text';

interface ExceptionRow extends AttributeCodeException {
  uid: string;
  routingLabel: string;
  message: string;
}

@Component({
  selector: 'app-admin-attribute-code-exceptions',
  standalone: true,
  imports: [CommonModule, FormsModule, TableToolbarComponent, SortHeaderComponent, ConditionEditorComponent,
    LucidePencil, LucideCheck, LucideX, LucideTrash2],
  templateUrl: './attribute-code-exceptions.component.html',
})
export class AdminAttributeCodeExceptionsComponent {
  private messages = inject(ToastService);
  private confirm = inject(ConfirmService);
  private seq = 0;

  readonly codes = PROGRESSION_ATTRIBUTE_CODES;
  /* the routings a row can name: Routing Settings' numbered routings, NQC rows included. This page is shared
     by every joint type; its routings and Types are Pipe's for now. */
  readonly routings = getTemplates('pipe')
    .filter(t => t.classification !== 'added')
    .map(t => ({ id: t.id, label: t.label }));
  readonly typeChoices = getSignoffTypes('pipe');
  readonly conditionSections = catalogSections(exceptionConditionFields());
  readonly noCondition = NO_CONDITION;
  /* the fields a row can ask above the Type: active Signoff Form fields an ordinary form input draws */
  readonly askChoices = activeFormFields().filter(f => !f.ownComponent)
    .sort((a, b) => a.label.localeCompare(b.label));
  readonly text = { appliesWhenText, routingChangeText, typesText, asksText, typeAllowedText, minRtText };

  rows = signal<ExceptionRow[]>(getAttributeCodeExceptions().map(r => this.toRow(r)));
  editingUid = signal<string | null>(null);
  private cloned: Record<string, ExceptionRow> = {};
  table = new TableState<ExceptionRow>(['code', 'routingLabel', 'message']);

  constructor() {
    effect(() => this.table.setRows(this.rows()));
  }

  private toRow(r: AttributeCodeException): ExceptionRow {
    return { ...structuredClone(r), uid: `ace-${++this.seq}`, routingLabel: this.routingLabel(r.routing), message: this.message(r.code) };
  }

  private routingLabel(id: string): string {
    return !id ? '' : this.routings.find(r => r.id === id)?.label ?? `${id} (not in Routing Settings)`;
  }

  private message(code: string): string {
    return this.codes.find(c => c.code === code)?.description ?? '';
  }

  /* the Types a Type allowed when rule can name: the row's own and the routing's (Signoff Type to Routing) */
  allowedChoices(row: ExceptionRow): string[] {
    const configured = getSignoffTypeRoutingRows('pipe').find(r => r.stepId === row.routing)?.types.map(t => t.type) ?? [];
    return [...new Set([...(row.types ?? []), ...configured, ...(row.typeAllowedWhen ?? []).map(a => a.type)])];
  }

  /* what the row's Type allowed when conditions can read (its routing's answers, the asked field) */
  allowedSections(row: ExceptionRow): EditorSection[] {
    const key = `${row.routing}|${row.asks ?? ''}`;
    let sections = this.allowedSectionCache.get(key);
    if (!sections) this.allowedSectionCache.set(key, sections = catalogSections(typeAllowedConditionFields(row)));
    return sections;
  }
  /* one list per routing and asked field, so the editors get the same list on every check */
  private allowedSectionCache = new Map<string, EditorSection[]>();

  typeName(value: string): string {
    return this.typeChoices.find(t => t.value === value)?.label ?? value;
  }

  allowedWhenOf(row: ExceptionRow, type: string): ConditionGroup {
    return row.typeAllowedWhen?.find(a => a.type === type)?.when ?? NO_CONDITION;
  }

  setAllowedWhen(row: ExceptionRow, type: string, when: ConditionGroup) {
    const rest = (row.typeAllowedWhen ?? []).filter(a => a.type !== type);
    row.typeAllowedWhen = hasClauses(when) ? [...rest, { type, when }] : rest;
  }

  setAsks(row: ExceptionRow, key: string) {
    this.rows.update(r => r.map(x => x.uid === row.uid ? { ...x, asks: key || undefined, ...(key ? {} : { keepAnswer: false }) } : x));
  }

  hasType(row: ExceptionRow, value: string): boolean {
    return !!row.types?.includes(value);
  }

  toggleType(row: ExceptionRow, value: string, on: boolean) {
    row.types = on ? [...(row.types ?? []), value] : (row.types ?? []).filter(t => t !== value);
  }

  setCode(row: ExceptionRow, code: string) {
    this.rows.update(r => r.map(x => x.uid === row.uid ? { ...x, code, message: this.message(code) } : x));
  }

  setRouting(row: ExceptionRow, routing: string) {
    this.rows.update(r => r.map(x => x.uid === row.uid ? { ...x, routing, routingLabel: this.routingLabel(routing) } : x));
  }

  setWhen(row: ExceptionRow, when: ConditionGroup) {
    row.when = when;
  }

  exportCsv() {
    downloadCsv('attribute-code-exceptions', [
      { header: 'Code', value: (r: ExceptionRow) => r.code },
      { header: 'Message', value: (r: ExceptionRow) => r.message },
      { header: 'Routing', value: (r: ExceptionRow) => r.routingLabel },
      { header: 'Applies when', value: appliesWhenText },
      { header: 'Routing change', value: routingChangeText },
      { header: 'Types offered', value: typesText },
      { header: 'Asks before the Type', value: asksText },
      { header: 'Type allowed when', value: typeAllowedText },
      { header: 'Minimum RT', value: minRtText },
    ], this.table.sorted());
  }

  addRow() {
    const row = this.toRow({ code: '', routing: '' });
    this.table.clearFilters();
    this.rows.update(r => [row, ...r]);
    this.editingUid.set(row.uid);
  }

  startEdit(row: ExceptionRow) {
    this.cloned[row.uid] = structuredClone(row);
    this.editingUid.set(row.uid);
  }

  saveEdit(row: ExceptionRow) {
    const current = this.rows().find(r => r.uid === row.uid);
    if (!current?.code || !current.routing) {
      this.messages.add({ severity: 'warn', summary: 'Pick a code and a routing' });
      return;
    }
    if ([current.when, ...(current.typeAllowedWhen ?? []).map(a => a.when)].some(w => w && !groupComplete(w))) {
      this.messages.add({ severity: 'warn', summary: 'Enter or select a value for every clause' });
      return;
    }
    delete this.cloned[row.uid];
    this.editingUid.set(null);
    this.persist();
    this.messages.add({ severity: 'success', summary: 'Saved', detail: `${current.code} - ${current.routingLabel}` });
  }

  cancelEdit(row: ExceptionRow) {
    const original = this.cloned[row.uid];
    this.rows.update(r => original ? r.map(x => x.uid === row.uid ? original : x) : r.filter(x => x.uid !== row.uid));
    delete this.cloned[row.uid];
    this.editingUid.set(null);
  }

  deleteRow(row: ExceptionRow) {
    this.confirm.confirmDelete(`${row.code} - ${row.routingLabel}`, () => {
      this.rows.update(r => r.filter(x => x.uid !== row.uid));
      this.persist();
      this.messages.add({ severity: 'info', summary: 'Deleted', detail: `${row.code} - ${row.routingLabel}` });
    });
  }

  private persist() {
    const editing = this.editingUid();
    setAttributeCodeExceptions(this.rows().flatMap(r => {
      /* a row still being edited keeps its saved version; an unsaved new row isn't stored */
      const saved = r.uid === editing ? this.cloned[r.uid] : r;
      if (!saved?.code || !saved.routing) return [];
      const { uid: _uid, routingLabel: _label, message: _message, ...row } = saved;
      return [{
        code: row.code, routing: row.routing,
        ...(hasClauses(row.when) ? { when: pruneConditionGroup(row.when) } : {}),
        ...(row.routingChange ? { routingChange: row.routingChange } : {}),
        ...(row.typesMode && row.types?.length ? { typesMode: row.typesMode, types: row.types } : {}),
        ...(row.asks ? { asks: row.asks, ...(row.keepAnswer ? { keepAnswer: true } : {}) } : {}),
        ...(row.typeAllowedWhen?.length ? { typeAllowedWhen: row.typeAllowedWhen.map(a => ({ type: a.type, when: pruneConditionGroup(a.when) })) } : {}),
        ...(row.minRt ? { minRt: Number(row.minRt) } : {}),
      }];
    }));
  }
}
