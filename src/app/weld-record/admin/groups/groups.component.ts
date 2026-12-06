/* Admin → Groups: one row per AD group with its description and the permissions it allows; edited in the row.
   The Joint type select picks which joint type's joint permissions are shown and edited; personas and the
   Access and Administration permissions apply to every joint type. Change History below lists every saved
   change (GroupsStore.history), newest first. */
import { Component, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucidePencil, LucideCheck, LucideX, LucideTrash2 } from '@lucide/angular';

import { ToastService } from '../../../shared/toast.service';
import { ConfirmService } from '../../../shared/confirm.service';
import { TableState } from '../../../shared/table-state';
import { TableToolbarComponent } from '../../../shared/table-toolbar.component';
import { SortHeaderComponent } from '../../../shared/sort-header.component';
import { AdminGroup, API_ACCESS_PERMISSION, PERMISSION_CATEGORIES, isJointTypeCategory, isPrivilegedGroup, permissionSummary, permissionsIn } from '../../../data/admin-groups';
import { JOINT_TYPE_LABELS } from '../../../data/jobs';
import { SETTINGS_JOINT_TYPE } from '../joint-type-settings/joint-type-settings';
import { JointTypeSelectComponent } from '../joint-type-settings/joint-type-select.component';

import { ROUTING_PERSONAS } from '../../../data/roles';
import type { GroupChange } from '../../../data/admin-group-history';
import { AppDateTimePipe } from '../../../shared/date-format';
import { GroupsStore } from '../../access-logic/groups.store';

@Component({
  selector: 'app-admin-groups',
  standalone: true,
  imports: [CommonModule, FormsModule, TableToolbarComponent, SortHeaderComponent, JointTypeSelectComponent,
    LucidePencil, LucideCheck, LucideX, LucideTrash2, AppDateTimePipe],
  templateUrl: './groups.component.html',
})
export class AdminGroupsComponent {
  private messages = inject(ToastService);
  private confirm = inject(ConfirmService);
  private store = inject(GroupsStore);

  readonly jointType = inject(SETTINGS_JOINT_TYPE);
  categories = PERMISSION_CATEGORIES;
  permissionsIn = (category: string) => permissionsIn(category, this.jointType);
  summary = (allowed: readonly string[]) => permissionSummary(allowed, this.jointType);
  /* a joint-type category's heading names the joint type shown: "Routing (Structural)" */
  categoryHeading = (category: string) =>
    isJointTypeCategory(category) ? `${category} (${JOINT_TYPE_LABELS[this.jointType]})` : category;

  isPrivilegedGroup = isPrivilegedGroup;
  personas = ROUTING_PERSONAS;
  draft = signal<AdminGroup | null>(null);
  groups = computed(() => {
    const draft = this.draft();
    const groups = this.store.groups();
    if (!draft) return groups;
    return groups.some(row => row.id === draft.id)
      ? groups.map(row => row.id === draft.id ? draft : row)
      : [draft, ...groups];
  });
  table = new TableState<AdminGroup>(['name', 'description']);
  history = new TableState<GroupChange>(['who', 'group', 'action', 'changes']);

  constructor() {
    effect(() => this.table.setRows(this.groups()));
    effect(() => this.history.setRows(this.store.history()));
    this.history.sortField.set('when');
    this.history.sortOrder.set(-1);
  }

  addRow() {
    if (this.draft()) return;
    this.table.clearFilters();
    this.draft.set({ id: crypto.randomUUID(), name: '', description: '', personas: [], allowed: [] });
  }

  deleteRow(row: AdminGroup) {
    this.confirm.confirmDelete(row.name, () => {
      this.store.remove(row.id);
      this.messages.add({ severity: 'info', summary: 'Deleted', life: 3000 });
    });
  }

  startEdit(row: AdminGroup) {
    this.draft.set(row);
  }

  saveEdit(row: AdminGroup) {
    const name = row.name.trim();
    if (!name) {
      this.messages.add({ severity: 'warn', summary: 'Enter a group name.', life: 3000 });
      return;
    }
    /* group names are unique, ignoring upper and lower case */
    if (this.store.groups().some(group => group.id !== row.id && group.name.trim().toLowerCase() === name.toLowerCase())) {
      this.messages.add({ severity: 'warn', summary: 'Group already exists', life: 3000 });
      return;
    }
    this.store.save({ ...row, name, description: row.description.trim() });
    this.draft.set(null);
    this.messages.add({ severity: 'success', summary: 'Saved', detail: name, life: 3000 });
  }

  updateField(field: 'name' | 'description', value: string) {
    this.updateDraft({ [field]: value });
  }

  readonly apiAccessPermission = API_ACCESS_PERMISSION;

  togglePermission(row: AdminGroup, key: string, on: boolean) {
    if (key === API_ACCESS_PERMISSION) return;
    this.updateDraft({ allowed: on ? [...row.allowed, key] : row.allowed.filter(value => value !== key) });
  }

  togglePersona(row: AdminGroup, persona: AdminGroup['personas'][number], on: boolean) {
    this.updateDraft({ personas: on ? [...row.personas, persona] : row.personas.filter(value => value !== persona) });
  }

  private updateDraft(changes: Partial<AdminGroup>) {
    this.draft.update(draft => draft && { ...draft, ...changes });
  }
}
