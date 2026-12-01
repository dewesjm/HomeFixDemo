/* The panel under a field on Admin > Signoff Type Forms while one of its rules is open: the
   condition (an AND/OR group, condition-group-editor), and for a Prepopulated from rule the one list
   of fields it can copy and Move up (earlier in the order). Changes are emitted; the page writes them to the field (definition-edits.ts). */
import { Component, computed, input, output } from '@angular/core';
import { WorkGroup } from './rules/condition-work';
import { CondKind, FillChoice, fillChoiceId } from './rules/definition-edits';
import { ConditionGroupEditorComponent, StepFieldChoice } from './condition-group-editor.component';
import { ChoiceSelectComponent } from './choice-select.component';

@Component({
  selector: 'app-field-condition-editor',
  standalone: true,
  imports: [ConditionGroupEditorComponent, ChoiceSelectComponent],
  templateUrl: './field-condition-editor.component.html',
})
export class FieldConditionEditorComponent {
  kind = input.required<CondKind>();
  group = input.required<WorkGroup>();
  stepFields = input.required<StepFieldChoice[]>();
  /* Prepopulated from only: which rule (its place in the order) of how many saved, the chosen
     source and field, and what can be picked */
  fillIndex = input(0);
  fillCount = input(0);
  fillStepId = input('');
  fillFieldKey = input('');
  fillChoices = input<FillChoice[]>([]);
  groupChange = output<WorkGroup>();
  fillSourceChange = output<{ fillStepId: string; fillFieldKey: string }>();
  moveUp = output<void>();

  selectedChoiceId = computed(() => this.fillStepId() && this.fillFieldKey() ? fillChoiceId(this.fillStepId(), this.fillFieldKey()) : '');

  /* Nothing, or an entry of the list */
  pick(id: string) {
    const choice = this.fillChoices().find(c => c.id === id);
    this.fillSourceChange.emit({ fillStepId: choice?.stepId ?? '', fillFieldKey: choice?.key ?? '' });
  }
}
