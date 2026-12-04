/* Ordered Joint Details rules selecting a routing's persona, with its base persona as fallback. */
import { Component, input, output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ROLES } from '../../../data/roles';
import { StageTemplate } from '../../model/stage-template';
import { getTemplates, updateStageTemplate } from '../../routing-logic/routing-settings-rules';
import { describeConditions } from '../../conditions-logic/condition-text';
import { ConditionGroup, cloneConditionGroup, groupComplete, newClause, pruneConditionGroup } from '../../conditions-logic/condition-group';
import { ConditionEditorComponent } from '../../condition-editor/condition-editor.component';
import { catalogSections } from '../../catalogs/editor-sections';
import type { JointType } from '../../../data/jobs';
import { JOINT_DETAIL_FIELDS } from '../../catalogs/field-choices';
import { SETTINGS_JOINT_TYPE } from '../joint-type-settings/joint-type-settings';

@Component({
  selector: 'app-persona-rules', standalone: true, imports: [FormsModule, ConditionEditorComponent],
  template: `
    <dialog class="modal modal-open" (close)="closed.emit()" aria-labelledby="persona-rules-title">
      <div class="modal-box max-w-3xl">
        <h3 id="persona-rules-title" class="text-lg font-semibold">Persona: {{ routing().label }}</h3>

        @for (rule of rules; track $index; let ri = $index) {
          <div class="border border-base-300 rounded-box p-3 mb-3">
            <div class="flex gap-2 items-center mb-2">
              <span>Rule {{ ri + 1 }}</span>
              <button class="btn btn-xs" (click)="move(ri, -1)" [disabled]="ri === 0" aria-label="Check persona rule earlier">Up</button>
              <button class="btn btn-xs" (click)="move(ri, 1)" [disabled]="ri === rules.length - 1" aria-label="Check persona rule later">Down</button>
              <button class="btn btn-xs" (click)="rules.splice(ri, 1)" aria-label="Remove persona rule">Remove</button>
            </div>
            <app-condition-editor [group]="rule.when" [sections]="sections" emptyText="Always" (changed)="rule.when = $event" />
            <label class="flex gap-2 items-center mt-3">Persona
              <select class="select select-sm" aria-label="Rule persona" [(ngModel)]="rule.persona">
                @for (persona of personas; track persona) { <option [value]="persona">{{ persona }}</option> }
              </select>
            </label>
          </div>
        }
        <label class="flex gap-2 items-center my-3">Otherwise
          <select class="select select-sm" aria-label="Otherwise persona" [(ngModel)]="fallbackPersona">
            @for (persona of personas; track persona) { <option [value]="persona">{{ persona }}</option> }
          </select>
        </label>
        <button class="btn btn-sm mt-2" (click)="add()">Add condition</button>
        <div class="modal-action">
          <button class="btn btn-ghost" (click)="closed.emit()">Cancel</button>
          <button class="btn btn-primary" [disabled]="!valid()" (click)="save()">Save persona</button>
        </div>
      </div>
      <form method="dialog" class="modal-backdrop"><button type="button" (click)="closed.emit()">Close</button></form>
    </dialog>
  `,
})
export class PersonaRulesComponent {
  /* the joint type whose settings table this page edits (Joint type select, the URL) */
  readonly jointType = inject(SETTINGS_JOINT_TYPE);
  routing = input.required<StageTemplate>();
  closed = output<void>();
  saved = output<void>();
  /* decided as the routing is built, so only Joint Details (and Calculated rows that read only the joint) */
  readonly sections = catalogSections(JOINT_DETAIL_FIELDS);
  personas: string[] = [...ROLES];
  rules: NonNullable<StageTemplate['personaRules']> = [];
  fallbackPersona = '';
  ngOnInit() {
    this.fallbackPersona = this.routing().persona ?? '';
    this.rules = (this.routing().personaRules ?? []).map(rule => ({ ...rule, when: cloneConditionGroup(rule.when) }));
    this.personas = [...new Set([...this.personas, ...getTemplates(this.jointType).flatMap(row => [row.persona ?? '', ...(row.personaRules ?? []).map(rule => rule.persona)])])].filter(Boolean).sort();
  }
  valid() { return !!this.fallbackPersona && this.rules.every(rule => !!rule.persona && groupComplete(rule.when)); }
  add() {
    const when: ConditionGroup = { op: 'all', items: [newClause(this.sections[0]?.fields[0]?.key ?? '')] };
    this.rules.push({ when, persona: this.routing().persona ?? 'Inspector' });
  }
  move(index: number, delta: number) {
    const target = index + delta;
    if (target >= 0 && target < this.rules.length) [this.rules[index], this.rules[target]] = [this.rules[target], this.rules[index]];
  }
  save() {
    if (!this.valid()) return;
    updateStageTemplate(this.jointType, this.routing().id, { persona: this.fallbackPersona, personaRules: this.rules.map(rule => ({ ...rule, when: pruneConditionGroup(rule.when) })) });
    this.saved.emit();
    this.closed.emit();
  }
}

export function personaRuleSummary(jointType: JointType, template: StageTemplate): string {
  if (!template.personaRules?.length) return template.persona ?? '';
  return [...(template.personaRules ?? []).map(rule => `${describeConditions(rule.when, jointType)} → ${rule.persona}`), `Otherwise: ${template.persona ?? ''}`].join('; ');
}
