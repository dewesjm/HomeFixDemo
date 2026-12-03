/* A field's Checks on Admin > Signoff Type Forms, in the field's rules column: each check's rule,
   what it's compared with, its When (opens the page's condition editor) and its error message.
   Edits are emitted as the new list; the page writes them to the field (check-edits.ts). */
import { Component, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucidePlus, LucideX, LucideChevronDown, LucideChevronRight } from '@lucide/angular';
import { CheckOperand, CheckRule, FieldCheck } from '../../../data/signoff-type-forms';
import { CHECK_RULES, checkWhenText, standardCheckMessage } from '../../signoff-validation-logic/field-checks';
import { blankCheck, operandFromId, operandId } from './rules/check-edits';
import { Choice, ChoiceSelectComponent } from './choice-select.component';

@Component({
  selector: 'app-field-checks-box',
  standalone: true,
  imports: [FormsModule, NgTemplateOutlet, ChoiceSelectComponent, LucidePlus, LucideX, LucideChevronDown, LucideChevronRight],
  template: `
    <div class="flex flex-col items-end gap-1 px-2 py-1 border border-base-300 rounded-box">
      <span class="text-xs">Checks</span>
      @for (c of checks(); track $index; let i = $index) {
        <div class="flex flex-col items-end gap-1 w-full" [class.border-t]="i > 0" [class.border-base-300]="i > 0" [class.pt-1]="i > 0">
          <div class="flex flex-wrap items-center justify-end gap-1">
            <select class="select select-bordered select-xs w-auto" aria-label="Check rule"
                    [ngModel]="c.rule" (ngModelChange)="setRule(i, $event)">
              @for (r of rules; track r.value) { <option [value]="r.value">{{ r.label }}</option> }
            </select>
            <ng-container *ngTemplateOutlet="operand; context: { i, o: c.value, high: false }"></ng-container>
            @if (c.rule === 'between') {
              <span class="text-xs">and</span>
              <ng-container *ngTemplateOutlet="operand; context: { i, o: c.high, high: true }"></ng-container>
            }
            <button type="button" class="btn btn-ghost btn-xs text-error" title="Remove check" (click)="remove(i)">
              <svg lucideX class="size-3"></svg>
            </button>
          </div>
          <button type="button" class="btn btn-ghost btn-xs gap-1 h-auto min-h-6 py-1 justify-end text-right" (click)="toggleWhen.emit(i)">
            @if (openIndex() === i) { <svg lucideChevronDown class="size-3 shrink-0"></svg> } @else { <svg lucideChevronRight class="size-3 shrink-0"></svg> }
            <span class="text-xs font-normal">{{ whenLabel(c) }}</span>
          </button>
          <!-- blank = the standard wording, shown as the placeholder -->
          <label class="flex items-center gap-1 text-xs w-full">
            <span class="shrink-0">Error message</span>
            <input type="text" class="input input-bordered input-xs flex-1 min-w-0"
                   [placeholder]="placeholder(c)" [ngModel]="c.message ?? ''"
                   (blur)="setMessage(i, $any($event.target).value)" />
          </label>
        </div>
      }
      <button type="button" class="btn btn-ghost btn-xs" (click)="add()">
        <svg lucidePlus class="size-3"></svg> Add check
      </button>
    </div>

    <!-- Compared to: a droplist, and a number box when it's A number -->
    <ng-template #operand let-i="i" let-o="o" let-high="high">
      <app-choice-select [name]="high ? 'Compared to (high end)' : 'Compared to'" emptyLabel="Compared to…" [emptyPickable]="false"
                         [choices]="choices()" [value]="id(o)" (picked)="setOperand(i, high, $event)" />
      @if (o?.from === 'number') {
        <input type="text" inputmode="decimal" class="input input-bordered input-xs w-20" placeholder="Number"
               [attr.aria-label]="high ? 'High end number' : 'Number'" [ngModel]="o.value"
               (blur)="setNumber(i, high, $any($event.target).value)" />
      }
    </ng-template>
  `,
})
export class FieldChecksBoxComponent {
  checks = input.required<FieldCheck[]>();
  choices = input.required<Choice[]>();
  fieldLabel = input.required<string>();
  /* the check whose When is open in the page's condition editor (null = none) */
  openIndex = input<number | null>(null);
  checksChange = output<FieldCheck[]>();
  toggleWhen = output<number>();

  readonly rules = CHECK_RULES;
  readonly id = operandId;

  whenLabel(c: FieldCheck): string {
    const when = checkWhenText(c);
    return when ? `Checked when ${when}` : 'Always checked';
  }

  placeholder(c: FieldCheck): string {
    return standardCheckMessage(c, this.fieldLabel());
  }

  private update(i: number, change: (c: FieldCheck) => FieldCheck) {
    this.checksChange.emit(this.checks().map((c, j) => j === i ? change(c) : c));
  }

  /* between gets a high end (a number to start); other rules drop it */
  setRule(i: number, rule: CheckRule) {
    this.update(i, c => {
      const { high, ...rest } = c;
      return rule === 'between' ? { ...rest, rule, high: high ?? { from: 'number', value: '' } } : { ...rest, rule };
    });
  }

  setOperand(i: number, high: boolean, pickedId: string) {
    this.update(i, c => {
      const o = operandFromId(pickedId, high ? c.high : c.value);
      if (!o) return c;
      return high ? { ...c, high: o } : { ...c, value: o };
    });
  }

  setNumber(i: number, high: boolean, value: string) {
    const o: CheckOperand = { from: 'number', value: value.trim() };
    this.update(i, c => high ? { ...c, high: o } : { ...c, value: o });
  }

  setMessage(i: number, message: string) {
    this.update(i, c => {
      const { message: _old, ...rest } = c;
      return message.trim() ? { ...rest, message: message.trim() } : rest;
    });
  }

  add() {
    this.checksChange.emit([...this.checks(), blankCheck()]);
  }

  remove(i: number) {
    this.checksChange.emit(this.checks().filter((_, j) => j !== i));
  }

}
