/* A step's form, drawn from its Signoff Type Form: its fields in definition order, on the lines
   and under the headings and boxes the definition sets (layoutSections()), each field at most the
   width the definition gives it. In Correct, References is left out (the window has its own). Type, Inspecting, Comments, References, Inspection Results and Pre-Fit/Fit's
   sign-off fields go where the Layout list places them too, each as its Show when says; Comments,
   Inspection Results and the sign-off fields only while the step is required. The verify-grid rows are drawn
   together as one grid where the first of them is listed. A routing without a Type form has no fields. */
import { FormField } from '../catalogs/field-catalog';
import { Component, forwardRef, input } from '@angular/core';
import { DECISION_KEY, FieldActivation, TYPE_KEY } from '../../data/signoff-type-forms';
import { getActivationForStep } from '../signoff-forms-logic/signoff-type-form-rules';
import { LayoutSection, layoutSections } from '../signoff-forms-logic/definition-layout';
import { WorkflowStage } from '../model/workflow-types';
import { formReader } from '../signoff-forms-logic/condition-context';
import { drawnFieldRule, shownInspecting } from '../signoff-forms-logic/shown-fields';
import { INSPECTING_KEY } from '../signoff-forms-logic/inspecting';
import { isVerifyRow, lookupCatalogField } from '../catalogs/field-catalog';
import { showsType } from '../signoff-forms-logic/stage-rules';
import { ReferencesPanelComponent } from '../references-panel/references-panel.component';
import { AffectedItemComponent } from './affected-item.component';
import { DefinitionFieldComponent } from './definition-field.component';
import { SignoffContext } from './signoff-context';
import { SignoffHistoryComponent } from './signoff-history.component';
import { SignoffTypeComponent } from './signoff-type.component';
import { StageDecisionComponent } from './stage-decision.component';
import { VerifyGridComponent } from './verify-grid.component';
import { ewaccChoices } from '../signoff-forms-logic/field-fill';

/* what a key on the form draws: a step field, a sign-off field (Comments is one), Weld Build-Up's
   Affected Item, Inspection Results, the verify grid's rows, the joint's Signoff History, Type, Inspecting
   (read-only), or the joint's References */
type Cell = { kind: 'stage'; field: FormField } | { kind: 'signoff'; field: FormField } | { kind: 'affectedItem' }
  | { kind: 'decision' } | { kind: 'verifyGrid'; rows: FormField[] } | { kind: 'history' } | { kind: 'type' }
  | { kind: 'inspecting'; value: string } | { kind: 'references' };

@Component({
  selector: 'app-definition-form',
  standalone: true,
  /* forwardRef: Correct window -> sign-off form -> Signoff History -> History table -> Correct window import each other */
  imports: [AffectedItemComponent, DefinitionFieldComponent, ReferencesPanelComponent, forwardRef(() => SignoffHistoryComponent), SignoffTypeComponent,
    StageDecisionComponent, VerifyGridComponent],
  host: { class: 'block' },
  template: `
    @let st = stage();
    @let cells = cellMap();
    @let widths = widthMap();
    <div class="flex flex-col gap-3">
      @for (sec of sections(cells); track $index) {
        <div class="flex flex-col gap-2" [class.signoff-card]="sec.box">
          @if (sec.title) { <div class="signoff-card-title !mb-0">{{ sec.title }}</div> }
          @for (part of sec.parts; track $index) {
            @if (part.kind === 'heading') {
              <div class="font-semibold text-sm -mb-1">{{ part.text }}</div>
            } @else {
              @if (prepopulatedNoteKey(); as noteKey) {
                @if (part.keys.includes(noteKey)) {
                  <div class="text-sm italic -mb-1"><span class="font-semibold">Demo Only -</span> Prepopulated from eWACC #{{ st.ewacc?.ewaccNumber }}</div>
                }
              }
              <!-- fields on a line share its width, a field with a width up to that much; a checkbox
                   takes only what it needs, level with the boxes beside it -->
              @let mixed = hasCheckboxAndBox(part.keys, cells);
              <div class="flex flex-wrap items-start gap-x-4 gap-y-2">
                @for (key of part.keys; track key) {
                  @let cell = cells.get(key)!;
                  @let width = widths.get(key);
                  @if (cell.kind === 'affectedItem') {
                    <app-affected-item class="w-full" [ctx]="ctx()" [stage]="st" />
                  } @else if (cell.kind === 'decision') {
                    <app-stage-decision class="w-full" [ctx]="ctx()" [stage]="st" />
                  } @else if (cell.kind === 'verifyGrid') {
                    <app-verify-grid class="w-full" [ctx]="ctx()" [stage]="st" [rows]="cell.rows" />
                  } @else if (cell.kind === 'history') {
                    <app-signoff-history class="w-full" [ctx]="ctx()" />
                  } @else if (cell.kind === 'references') {
                    <app-references-panel class="w-full" [card]="true" [title]="referencesLabel()" [references]="ctx().references()" [disabled]="ctx().jobComplete() || referencesDisabled()"
                                    (add)="ctx().addReferences($event); ctx().clearFieldError(st.id, 'references')" (remove)="ctx().removeReference($event)" />
                    @if (ctx().fieldError(st.id, 'references'); as err) { <div class="field-error w-full">{{ err }}</div> }
                  } @else if (cell.kind === 'inspecting') {
                    <div class="stage-field flex-1" [class.min-w-40]="!width"
                         [style.max-width.px]="width" [style.min-width.px]="width && minWidth(width)">
                      <span class="stage-field-label">{{ inspectingLabel() }}</span>
                      <div class="stage-readonly-value">{{ cell.value }}</div>
                    </div>
                  } @else if (cell.kind === 'type') {
                    <app-signoff-type class="flex-1" [class.min-w-40]="!width"
                                      [style.max-width.px]="width" [style.min-width.px]="width && minWidth(width)"
                                      [ctx]="ctx()" [stage]="st" />
                  } @else if (cell.field.type === 'checkbox') {
                    <app-definition-field [class]="mixed ? 'flex-none flex items-center min-h-10 mt-6' : 'flex-none'"
                                          [ctx]="ctx()" [stage]="st" [field]="cell.field" [signoff]="cell.kind === 'signoff'" />
                  } @else {
                    <app-definition-field class="flex-1" [class.min-w-40]="!width"
                                          [style.max-width.px]="width" [style.min-width.px]="width && minWidth(width)"
                                          [ctx]="ctx()" [stage]="st" [field]="cell.field" [signoff]="cell.kind === 'signoff'" />
                  }
                }
              </div>
            }
          }
        </div>
      }
    </div>
  `
})
export class DefinitionFormComponent {
  ctx = input.required<SignoffContext>();
  stage = input.required<WorkflowStage>();
  /* every key the form draws right now; a key not in it is hidden by its rules or drawn elsewhere */
  cellMap(): Map<string, Cell> {
    const st = this.stage();
    const cells = new Map<string, Cell>();
    const fields = this.ctx().visibleFields(st);
    const rows = fields.filter(f => isVerifyRow(f.key));
    for (const field of fields) {
      if (!isVerifyRow(field.key)) cells.set(field.key, { kind: 'stage', field });
      else if (field === rows[0]) cells.set(field.key, { kind: 'verifyGrid', rows });
    }
    if (st.required) for (const field of this.ctx().visibleSignoffFields(st)) cells.set(field.key, { kind: 'signoff', field });
    const shown = (key: string) => this.rule(key).shown;
    if (shown('affectedItem')) cells.set('affectedItem', { kind: 'affectedItem' });
    if (shown('signoffHistory')) cells.set('signoffHistory', { kind: 'history' });
    if (st.required && shown(DECISION_KEY)) cells.set(DECISION_KEY, { kind: 'decision' });
    if (showsType(st)) cells.set(TYPE_KEY, { kind: 'type' });
    if (shown('references') && !this.ctx().correcting) cells.set('references', { kind: 'references' });
    const wf = this.ctx().wf();
    const inspecting = shownInspecting(st, this.ctx().job, wf.stages, wf.fabricationData);
    if (inspecting) cells.set(INSPECTING_KEY, { kind: 'inspecting', value: inspecting });
    return cells;
  }

  private rule(key: string) {
    const wf = this.ctx().wf();
    return drawnFieldRule(this.stage(), formReader(this.stage(), this.ctx().job, wf.stages, wf.fabricationData), key);
  }

  /* demo only: says where the step's values came from while EWACC's values fill or list a
     field (not on an engineering override step, under a Foreman Override, or once signed). The note
     goes above the line of the first such field; '' = no note. */
  prepopulatedNoteKey(): string {
    const st = this.stage();
    if (st.signed || !st.ewacc || this.ctx().offListUnlocked(st)) return '';
    return getActivationForStep(st).fields.map(a => a.key).find(k => ewaccChoices(st, { key: k, optionsFrom: lookupCatalogField(k)?.optionsFrom }) !== undefined) ?? '';
  }

  /* the Inspecting field's label (Admin > Signoff Form Fields) */
  inspectingLabel(): string {
    return lookupCatalogField(INSPECTING_KEY)?.label ?? 'Inspecting';
  }

  /* the References field's label (Admin > Signoff Form Fields) */
  referencesLabel(): string {
    return lookupCatalogField('references')?.label ?? 'References';
  }

  referencesDisabled(): boolean {
    return this.rule('references').disabled || this.ctx().qualLocked(this.stage())
      || (!this.ctx().canEditReferences() && !this.ctx().editable(this.stage()));
  }

  /* the widths the definition gives its fields */
  widthMap(): Map<string, number> {
    return new Map(this.items().flatMap(a => a.width ? [[a.key, a.width] as const] : []));
  }

  /* a field with a width narrows to it, or to 10rem when that's smaller, before the line wraps */
  minWidth(width: number): number {
    return Math.min(width, 160);
  }

  hasCheckboxAndBox(keys: string[], cells: Map<string, Cell>): boolean {
    const types = keys.map(k => { const c = cells.get(k)!; return c.kind === 'stage' || c.kind === 'signoff' ? c.field.type : ''; });
    return types.includes('checkbox') && types.some(t => t && t !== 'checkbox');
  }

  sections(cells: Map<string, Cell>): LayoutSection[] {
    const items = this.items();
    return layoutSections(items, key => cells.has(key));
  }

  private items(): FieldActivation[] {
    return getActivationForStep(this.stage()).fields;
  }
}
