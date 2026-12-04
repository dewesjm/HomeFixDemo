/* The panel under a field on Admin > Signoff Type Forms while one of its rules is open: the
   condition (the shared condition editor, condition-editor/), and for a Prepopulated from rule the one
   list of fields it can copy and Move up (earlier in the order). Changes are emitted; the page writes
   them to the field (definition-edits.ts). */
import { Component, computed, inject, input, output } from '@angular/core';
import { ConditionGroup } from '../../conditions-logic/condition-group';
import { EditorField } from '../../conditions-logic/condition-fields';
import { formConditionSections } from '../../catalogs/form-condition-sections';
import { CondKind, FillChoice, fillChoiceId } from './rules/definition-edits';
import { ConditionEditorComponent } from '../../condition-editor/condition-editor.component';
import { ChoiceSelectComponent } from './choice-select.component';
import { SETTINGS_JOINT_TYPE } from '../joint-type-settings/joint-type-settings';

/* each rule's heading, and what it means with no clauses */
const KIND_TEXT: Record<CondKind, { heading: string; empty: string }> = {
  show: { heading: 'Show when', empty: 'Always shown' },
  required: { heading: 'Required when', empty: 'Always required' },
  check: { heading: 'Check when', empty: 'Always checked' },
  disabled: { heading: 'Disabled when', empty: 'Never disabled' },
  fill: { heading: "when this form's fields match", empty: 'Always' },
};

@Component({
  selector: 'app-field-condition-editor',
  standalone: true,
  imports: [ConditionEditorComponent, ChoiceSelectComponent],
  templateUrl: './field-condition-editor.component.html',
})
export class FieldConditionEditorComponent {
  /* the joint type whose settings table this page edits (its routings' answers are offered) */
  readonly jointType = inject(SETTINGS_JOINT_TYPE);
  kind = input.required<CondKind>();
  group = input.required<ConditionGroup>();
  /* this form's fields a clause can test */
  stepFields = input.required<EditorField[]>();
  /* Prepopulated from only: which rule (its place in the order) of how many saved, the chosen
     source and field, and what can be picked */
  fillIndex = input(0);
  fillCount = input(0);
  fillStepId = input('');
  fillFieldKey = input('');
  fillChoices = input<FillChoice[]>([]);
  groupChange = output<ConditionGroup>();
  fillSourceChange = output<{ fillStepId: string; fillFieldKey: string }>();
  moveUp = output<void>();

  selectedChoiceId = computed(() => this.fillStepId() && this.fillFieldKey() ? fillChoiceId(this.fillStepId(), this.fillFieldKey()) : '');
  /* a Prepopulated from rule reads only the step itself */
  sections = computed(() => formConditionSections(this.stepFields(), this.kind() === 'fill', this.jointType));
  text = computed(() => KIND_TEXT[this.kind()]);

  /* Nothing, or an entry of the list */
  pick(id: string) {
    const choice = this.fillChoices().find(c => c.id === id);
    this.fillSourceChange.emit({ fillStepId: choice?.stepId ?? '', fillFieldKey: choice?.key ?? '' });
  }
}
