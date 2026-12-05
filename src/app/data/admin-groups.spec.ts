import { jointPermission, permissionLabel, permissionSummary, permissionsIn } from './admin-groups';

describe('permissionSummary', () => {
  it('lists allowed permissions by category in permission-list order', () => {
    expect(permissionSummary(['pipe:force-routing', 'view', 'pipe:edit-fabrication'], 'pipe')).toEqual([
      { category: 'Access', labels: ['Search records'] },
      { category: 'Routing', labels: ['Routing Override'] },
      { category: 'Data Entry', labels: ['Edit fabrication fields'] },
    ]);
  });

  it('shows only the joint type asked for, plus the shared permissions', () => {
    expect(permissionSummary(['view', 'structural:deprogress'], 'pipe')).toEqual([{ category: 'Access', labels: ['Search records'] }]);
    expect(permissionSummary(['view', 'structural:deprogress'], 'structural')).toEqual([
      { category: 'Access', labels: ['Search records'] },
      { category: 'Routing', labels: ['Deprogress'] },
    ]);
  });

  it('is empty when nothing is allowed', () => {
    expect(permissionSummary([], 'pipe')).toEqual([]);
  });
});

describe('joint-type permissions', () => {
  it('keys a joint category by joint type and leaves Access shared', () => {
    expect(permissionsIn('Routing', 'structural').map(p => p.key)).toContain(jointPermission('structural', 'deprogress'));
    expect(permissionsIn('Access', 'structural').map(p => p.key)).toContain('view');
  });

  it("lists each joint type's own Signoff Types", () => {
    const pipe = permissionsIn('Signoff Types', 'pipe').map(p => p.label);
    const structural = permissionsIn('Signoff Types', 'structural').map(p => p.label);
    expect(pipe).toContain('Sign Tack');
    expect(structural).not.toContain('Sign Tack');
    expect(structural).toContain('Sign ET');
  });

  it('names a joint-type permission with its joint type in Change History', () => {
    expect(permissionLabel('structural:deprogress')).toBe('Structural: Deprogress');
    expect(permissionLabel('view')).toBe('Search records');
  });
});
