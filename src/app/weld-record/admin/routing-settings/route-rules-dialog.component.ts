/* The Reject rules and Then go to dialog on Admin > Routing Settings: a routing's ordered rules, each a
   condition and where it routes to (the first that matches wins), plus for reject rules the Rejected when
   condition (what makes a signoff a rejection) and the Otherwise destination. Edits a copy; Save writes the
   routing's settings and emits the Otherwise destination so the page can refresh its row. */
import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideArrowDown, LucideArrowUp, LucideCheck, LucidePlus, LucideTrash2 } from '@lucide/angular';
import { ConditionGroup, groupComplete, hasClauses, newClause, pruneConditionGroup } from '../../conditions-logic/condition-group';
import { EditorSection } from '../../conditions-logic/condition-fields';
import { ConditionEditorComponent } from '../../condition-editor/condition-editor.component';
import { RouteToRule } from '../../routing-logic/route-to-rules';
import { getTemplates, updateStageTemplate } from '../../routing-logic/routing-settings-rules';
import { insertionConfigurationErrors } from '../../routing-logic/inserted-routing/insertion-validation';
import { SETTINGS_JOINT_TYPE } from '../joint-type-settings/joint-type-settings';
import { swapped } from '../../../shared/swap-items';

/* what the page opens the dialog with */
export interface RouteRulesDialogState {
  mode: 'reject' | 'then';
  routingId: string;
  /* the routing's name, in the heading */
  routingName: string;
  /* the routing's saved Otherwise reject destination */
  rejectToStage: string;
  /* the routing's saved Rejected when, copied (no clauses = never rejected) */
  rejectedWhen: ConditionGroup;
  /* where a rule (and Otherwise) can route to */
  targets: { id: string; label: string }[];
  /* the fields a rule's condition can test */
  sections: EditorSection[];
  /* the saved rules, copied */
  rules: RouteToRule[];
}

@Component({
  selector: 'app-route-rules-dialog',
  standalone: true,
  imports: [FormsModule, ConditionEditorComponent, LucideArrowUp, LucideArrowDown, LucideTrash2, LucidePlus, LucideCheck],
  templateUrl: './route-rules-dialog.component.html',
})
export class RouteRulesDialogComponent implements OnInit {
  /* the joint type whose settings table this page edits */
  readonly jointType = inject(SETTINGS_JOINT_TYPE);
  state = input.required<RouteRulesDialogState>();
  /* Save: the Otherwise reject destination saved (unchanged for Then go to) */
  saved = output<string>();
  closed = output<void>();

  rules = signal<RouteToRule[]>([]);
  defaultTarget = signal('');
  rejectedWhen = signal<ConditionGroup>({ op: 'all', items: [] });

  ngOnInit() {
    this.rules.set(this.state().rules);
    this.defaultTarget.set(this.state().rejectToStage);
    this.rejectedWhen.set(this.state().rejectedWhen);
  }

  addRule() {
    const s = this.state();
    const to = (s.mode === 'then' ? s.routingId : s.rejectToStage) || s.targets[0]?.id || '';
    const first = s.sections[0]?.fields[0]?.key ?? '';
    this.rules.update(r => [...r, { when: { op: 'all', items: [newClause(first)] }, to }]);
  }
  removeRule(ri: number) {
    this.rules.update(r => r.filter((_, i) => i !== ri));
  }
  moveRule(ri: number, delta: number) {
    this.rules.update(r => swapped(r, ri, ri + delta));
  }
  setTo(ri: number, to: string) {
    this.rules.update(r => r.map((x, i) => i === ri ? { ...x, to } : x));
  }
  setWhen(ri: number, when: ConditionGroup) {
    this.rules.update(r => r.map((x, i) => i === ri ? { ...x, when } : x));
  }

  configurationError(): string {
    const s = this.state();
    const patch = s.mode === 'then' ? { thenRules: this.rules() } : { rejectRules: this.rules(), rejectToStage: this.defaultTarget() };
    return insertionConfigurationErrors(getTemplates(this.jointType).map(t => t.id === s.routingId ? { ...t, ...patch } : t)).join(' ');
  }

  valid = computed(() => !this.configurationError() && this.rules().every(r => !!r.to && groupComplete(r.when))
    && (this.state().mode === 'then' || groupComplete(this.rejectedWhen())));

  /* the rules as saved: groups left empty while editing are dropped */
  private prunedRules(): RouteToRule[] {
    return this.rules().map(r => ({ to: r.to, when: pruneConditionGroup(r.when) }));
  }

  save() {
    if (!this.valid()) return;
    const s = this.state();
    if (s.mode === 'then') {
      updateStageTemplate(this.jointType, s.routingId, { thenRules: this.prunedRules() });
      this.saved.emit(s.rejectToStage);
      return;
    }
    const rejectedWhen = pruneConditionGroup(this.rejectedWhen());
    updateStageTemplate(this.jointType, s.routingId, { rejectRules: this.prunedRules(), rejectRulesEdited: true, rejectToStage: this.defaultTarget(),
      rejectedWhen: hasClauses(rejectedWhen) ? rejectedWhen : undefined });
    this.saved.emit(this.defaultTarget());
  }
}
