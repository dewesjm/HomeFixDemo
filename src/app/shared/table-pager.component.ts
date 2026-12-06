/* Pagination bar (rows-per-page + prev/next + range report) for TableState-backed tables. */
import { Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TableState } from './table-state';

@Component({
  selector: 'app-table-pager',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="flex items-center gap-3 py-2 pr-16 text-sm min-w-0">
      <span class="opacity-70 whitespace-nowrap">
        Showing {{ state().rangeStart() }} to {{ state().rangeEnd() }} of {{ state().total() }}
      </span>
      <div class="flex items-center gap-2 ml-auto">
        <select class="select select-sm select-bordered" aria-label="Rows per page"
                [ngModel]="state().pageSize()"
                (ngModelChange)="state().setPageSize($event)">
          @for (n of pageSizeOptions; track n) {
            <option [ngValue]="n">{{ n }} / page</option>
          }
        </select>
        <div class="join">
          <button type="button" class="btn btn-sm join-item" [disabled]="state().page() === 0"
                  aria-label="Previous page" title="Previous page" (click)="state().goToPage(state().page() - 1)">‹</button>
          <button type="button" class="btn btn-sm join-item pointer-events-none">
            {{ state().page() + 1 }} / {{ state().pageCount() }}
          </button>
          <button type="button" class="btn btn-sm join-item" [disabled]="state().page() >= state().pageCount() - 1"
                  aria-label="Next page" title="Next page" (click)="state().goToPage(state().page() + 1)">›</button>
        </div>
      </div>
    </div>
  `
})
export class TablePagerComponent {
  state = input.required<TableState<any>>();
  readonly pageSizeOptions = [10, 25, 50, 100];
}
