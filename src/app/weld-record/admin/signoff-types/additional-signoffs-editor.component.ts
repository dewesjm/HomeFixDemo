/* Admin > Signoff Types: a Type's "Additional routing to sign" rules (which other routing it signs, as
   which Type, and when). The When is the shared condition editor (condition-editor/) on the fields of
   any form, the joint and every routing's answers (catalogs/form-condition-sections.ts). */
import { Component, input, output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdditionalSignoff, getSignoffTypes } from '../../../data/signoff-types';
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
  add() { this.changed.emit([...this.rules(), { stepId: '', type: '', when: NO_CONDITION }]); }
  remove(index: number) { this.changed.emit(this.rules().filter((_, i) => i !== index)); }
}
