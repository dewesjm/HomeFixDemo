/* Admin > Signoff Types: a Type's "Additional routing to sign" rules (which other routing it signs, as
   which Type, the values it records there, and when). The When is the shared condition editor
   (condition-editor/) on the fields of any form, the joint and every routing's answers
   (catalogs/form-condition-sections.ts). */
import { Component, input, output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdditionalSignoff, RecordedValue, getSignoffTypes } from '../../../data/signoff-types';
import { FieldOption } from '../../../data/signoff-form-fields';
import { activeFormFields } from '../../catalogs/field-catalog';
import { formConditionSections, formEditorField } from '../../catalogs/form-condition-sections';
import { ConditionEditorComponent } from '../../condition-editor/condition-editor.component';
import { ConditionGroup, NO_CONDITION } from '../../conditions-logic/condition-group';
import { SETTINGS_JOINT_TYPE } from '../joint-type-settings/joint-type-settings';

@Component({
  selector: 'app-additional-signoffs-editor', standalone: true,
  imports: [FormsModule, ConditionEditorComponent],
  template: `
    @for (rule of rules(); track $index; let i = $index) {
      <div class="border border-base-300 rounded p-2 mb-2">
        <label>Additional routing to sign
          <select class="select select-sm select-bordered" [ngModel]="rule.stepId" (ngModelChange)="patch(i, { stepId: $event })">
            <option value="">Select routing…</option>
            @for (routing of routings(); track routing.id) { <option [value]="routing.id">{{ routing.label }}</option> }
          </select>
        </label>
        <label>As Type
          <select class="select select-sm select-bordered" [ngModel]="rule.type" (ngModelChange)="patch(i, { type: $event })">
            <option value="">Select Type…</option>
            @for (type of types; track type.value) { <option [value]="type.value">{{ type.label }}</option> }
          </select>
        </label>
        <div class="mt-2">Records</div>
        @for (rec of rule.records ?? []; track $index; let r = $index) {
          <div class="flex flex-wrap items-center gap-2 mb-1">
            <select class="select select-sm select-bordered" aria-label="Field" [ngModel]="rec.fieldKey" (ngModelChange)="setRecord(i, r, { fieldKey: $event, value: '' })">
              <option value="">Select field…</option>
              @for (f of recordFields; track f.key) { <option [value]="f.key">{{ f.label }}</option> }
            </select>
            @let choices = optionsFor(rec.fieldKey);
            @if (choices.length) {
              <select class="select select-sm select-bordered" aria-label="Value" [ngModel]="rec.value" (ngModelChange)="setRecord(i, r, { value: $event })">
                <option value="">Select value…</option>
                @for (o of choices; track o.value) { <option [value]="o.value">{{ o.label }}</option> }
              </select>
            } @else {
              <input class="input input-sm input-bordered" aria-label="Value" [ngModel]="rec.value" (ngModelChange)="setRecord(i, r, { value: $event })" />
            }
            <button type="button" class="btn btn-ghost btn-xs" (click)="removeRecord(i, r)">Remove</button>
          </div>
        }
        <button type="button" class="btn btn-outline btn-xs" (click)="addRecord(i)">Add value</button>
        <div class="mt-2">When</div>
        <app-condition-editor [group]="rule.when" [sections]="sections" emptyText="Always" (changed)="setWhen(i, $event)" />
        <button type="button" class="btn btn-ghost btn-xs" (click)="remove(i)">Remove rule</button>
      </div>
    }
    <button type="button" class="btn btn-outline btn-xs" (click)="add()">Add routing to sign</button>
  `,
})
export class AdditionalSignoffsEditorComponent {
  /* the joint type whose settings table this page edits (Joint type select, the URL) */
  readonly jointType = inject(SETTINGS_JOINT_TYPE);
  rules = input<AdditionalSignoff[]>([]);
  routings = input.required<{ id: string; label: string }[]>();
  changed = output<AdditionalSignoff[]>();
  types = getSignoffTypes(this.jointType);
  sections = formConditionSections(activeFormFields().filter(f => !f.ownComponent).map(formEditorField), false, this.jointType);
  patch(index: number, patch: Partial<AdditionalSignoff>) { this.changed.emit(this.rules().map((r, i) => i === index ? { ...r, ...patch } : r)); }
  setWhen(index: number, when: ConditionGroup) { this.patch(index, { when }); }
  /* fields a rule can record a value for: every active form field typed on a form */
  recordFields = activeFormFields().filter(f => !f.ownComponent && !f.disabled);
  optionsFor(key: string): FieldOption[] { return this.recordFields.find(f => f.key === key)?.options ?? []; }
  private records(index: number): RecordedValue[] { return this.rules()[index].records ?? []; }
  addRecord(index: number) { this.patch(index, { records: [...this.records(index), { fieldKey: '', value: '' }] }); }
  setRecord(index: number, at: number, patch: Partial<RecordedValue>) {
    this.patch(index, { records: this.records(index).map((r, i) => i === at ? { ...r, ...patch } : r) });
  }
  removeRecord(index: number, at: number) { this.patch(index, { records: this.records(index).filter((_, i) => i !== at) }); }
  add() { this.changed.emit([...this.rules(), { stepId: '', type: '', when: NO_CONDITION }]); }
  remove(index: number) { this.changed.emit(this.rules().filter((_, i) => i !== index)); }
}
