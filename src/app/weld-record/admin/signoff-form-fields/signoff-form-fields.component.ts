/* Admin > Signoff Form Fields: every field a signoff form can show, with its default rules (read-only) */
import { Component } from '@angular/core';

import { formFields } from '../../catalogs/field-catalog';
import { TableState } from '../../../shared/table-state';
import { TableToolbarComponent } from '../../../shared/table-toolbar.component';
import { SortHeaderComponent } from '../../../shared/sort-header.component';
import { downloadCsv } from '../../../shared/export-csv';
import { SignoffFormFieldRow, signoffFormFieldRow } from './rules/field-rows';

@Component({
  selector: 'app-admin-signoff-form-fields',
  standalone: true,
  imports: [TableToolbarComponent, SortHeaderComponent],
  templateUrl: './signoff-form-fields.component.html'
})
export class AdminSignoffFormFieldsComponent {
  table = new TableState<SignoffFormFieldRow>(['label', 'key', 'typeLabel', 'optionsFrom']);

  constructor() {
    this.table.setRows(formFields().map(signoffFormFieldRow));
  }

  exportCsv() {
    downloadCsv('signoff-form-fields', [
      { header: 'Label', value: (r: SignoffFormFieldRow) => r.label },
      { header: 'Key', value: r => r.key },
      { header: 'Type', value: r => r.typeLabel },
      { header: 'Options from', value: r => r.optionsFrom },
      { header: 'Format', value: r => r.format },
      { header: 'Default rules', value: r => r.rules.join('; ') },
    ], this.table.sorted());
  }
}
