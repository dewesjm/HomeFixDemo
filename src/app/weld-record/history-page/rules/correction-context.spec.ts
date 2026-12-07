import { TestBed } from '@angular/core/testing';
import { JOBS } from '../../../data/jobs';
import { TYPE_KEY } from '../../../data/signoff-type-forms';
import { WorkflowStage } from '../../model/workflow-types';
import { setRoutingFrom } from '../../routing-logic/current-routing';
import { SignoffService } from '../../services/signoff.service';
import { WorkflowStore } from '../../services/workflow-store.service';
import { DefinitionFormComponent } from '../../signoff-panel/definition-form.component';
import { CorrectionSource, correctionContext, draftChanges, draftCorrectable } from './correction-context';

describe('Correct window form context', () => {
  const job = JOBS.find(j => j.xrefid)!;
  let src: CorrectionSource;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    const workflow = TestBed.inject(WorkflowStore).workflowFor(job);
    workflow.update(wf => ({
      ...wf,
      stages: setRoutingFrom(wf.stages.map(s => s.id === 'fit' ? { ...s, required: true, signed: false } : s), 'fit'),
    }));
    expect(TestBed.inject(SignoffService).signStage(job, 'fit')).toBeTrue();
    const original = () => workflow().stages.find(s => s.id === 'fit')!;
    let draft: WorkflowStage = { ...original(), inputs: { ...original().inputs }, signoffInputs: { ...original().signoffInputs } };
    src = { job, wf: () => workflow(), original, draft: () => draft, setDraft: d => { draft = d; } };
  });

  afterEach(() => localStorage.clear());

  it('keeps routing-driving values, Type and Inspection Results fixed, and correctable fields open', () => {
    const ctx = correctionContext(src, () => []);
    const fit = src.draft();
    expect(ctx.correcting).toBeTrue();
    expect(ctx.fixed(fit, 'deferTack')).toBeTrue();
    expect(ctx.fixed(fit, TYPE_KEY)).toBeTrue();
    expect(ctx.fixed(fit, 'affectedItem')).toBeTrue();
    const open = [...draftCorrectable(src).inputs, ...draftCorrectable(src).signoffInputs];
    expect(open.length).toBeGreaterThan(0);
    for (const f of open) expect(ctx.fixed(fit, f.key)).withContext(f.key).toBeFalse();
  });

  it('writes edits to the draft only and reports them as changes', () => {
    const ctx = correctionContext(src, () => []);
    const field = [...draftCorrectable(src).inputs, ...draftCorrectable(src).signoffInputs].find(f => f.type === 'text' || f.type === 'number')!;
    const group = draftCorrectable(src).inputs.includes(field) ? 'inputs' : 'signoffInputs';
    const value = field.type === 'number' ? '7' : 'Corrected';
    if (group === 'inputs') ctx.stageInputBlur(src.draft(), field, value);
    else ctx.blurSignoffField(src.draft(), field, value);
    expect(src.draft()[group][field.key]).toBe(value);
    expect(src.original()[group][field.key] ?? '').not.toBe(value);
    expect(draftChanges(src)[group]).toEqual({ [field.key]: value });
    /* a fixed value changed in place (as some controls do) is not a change */
    src.draft().signoffInputs['deferTack'] = src.original().signoffInputs['deferTack'] === 'yes' ? '' : 'yes';
    expect(Object.keys(draftChanges(src).signoffInputs)).not.toContain('deferTack');
  });

  it('draws Signoff History on a signed Records Review without Deprogress or Correct', () => {
    const workflow = TestBed.inject(WorkflowStore).workflowFor(job);
    const review = workflow().stages.find(s => s.id === 'review-o63');
    if (!review) { pending('this joint has no O63 Records Review'); return; }
    workflow.update(wf => ({ ...wf, stages: setRoutingFrom(wf.stages.map(s => s.id === 'review-o63' ? { ...s, required: true, signed: false } : s), 'review-o63') }));
    expect(TestBed.inject(SignoffService).signStage(job, 'review-o63')).toBeTrue();
    const original = () => workflow().stages.find(s => s.id === 'review-o63')!;
    let draft: WorkflowStage = { ...original(), inputs: { ...original().inputs }, signoffInputs: { ...original().signoffInputs } };
    const reviewSrc: CorrectionSource = { job, wf: () => workflow(), original, draft: () => draft, setDraft: d => { draft = d; } };
    const fixture = TestBed.createComponent(DefinitionFormComponent);
    fixture.componentRef.setInput('ctx', correctionContext(reviewSrc, () => []));
    fixture.componentRef.setInput('stage', draft);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-signoff-history')).toBeTruthy();
    const headings = Array.from(host.querySelectorAll('th')).map(th => th.textContent?.trim());
    expect(headings).not.toContain('Deprogress');
    expect(headings).not.toContain('Correct');
    expect(host.querySelector('app-correct-stage-dialog')).toBeNull();
    fixture.destroy();
  });
});
