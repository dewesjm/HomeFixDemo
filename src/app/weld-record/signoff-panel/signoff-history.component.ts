/* Signoff History on a step whose definition lists it (Records Review): the joint's History with the
   History screen's sort and column filters, every entry, no pager; in Correct, without Deprogress and Correct */
import { Component, computed, effect, forwardRef, input } from '@angular/core';
import { HistoryTableComponent } from '../history-page/history-table.component';
import { HistoryTableState } from '../history-page/history-table-state';
import { SignoffContext } from './signoff-context';
import { lookupCatalogField } from '../catalogs/field-catalog';

@Component({
  selector: 'app-signoff-history',
  standalone: true,
  /* forwardRef: Correct window -> sign-off form -> Signoff History -> History table -> Correct window import each other */
  imports: [forwardRef(() => HistoryTableComponent)],
  host: { class: 'block' },
  template: `
    <div class="flex items-center justify-between mb-1">
      <div class="font-semibold text-sm">{{ label() }}</div>
      @if (table.expandableKeys().length) {
        <button type="button" class="btn btn-ghost btn-xs" (click)="table.toggleAll()">
          @if (table.allExpanded()) { Collapse all } @else { Expand all }
        </button>
      }
    </div>
    <app-history-table [table]="table" [oneJoint]="true" [actions]="!ctx().correcting" [emptyText]="emptyText()"
                       (deprogress)="ctx().deprogress($event.reason)" />
  `
})
export class SignoffHistoryComponent {
  ctx = input.required<SignoffContext>();
  /* its name from Admin > Signoff Form Fields */
  label = () => lookupCatalogField('signoffHistory')?.label ?? 'Signoff History';

  table = new HistoryTableState();
  emptyText = computed(() => this.table.hasRows() ? 'No activity matches your filters.' : 'No signoff history yet.');

  constructor() {
    this.table.setPageSize(Number.MAX_SAFE_INTEGER);
    effect(() => this.table.setRows(this.ctx().history()));
  }
}
