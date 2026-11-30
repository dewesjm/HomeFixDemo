import {
  procedures, addProcedure, updateProcedure, getProcedure, BASE_METAL_1_TYPES, BASE_METAL_2_TYPES, type Procedure
} from '../../../data/procedures';
import {
  getAllGwpOptions, getGwpOptions, getWtnOptions, getGwpDescription,
  getFillerMetalTypeOptions, getFillerMetalSizeOptions, hasProcedure, getProcedureOverride, getRequiredQuals,
  getWtnFillValue, getGwpDetails, getWtnDescription,
} from './procedure-usage';
import { SEEDED_SECTION_IDS, procedureSections, changeSections, withFieldMoved } from '../procedure-sections';
import { moveField, renameField, renameSection, shiftField, addSection } from './section-service';
import { deleteProcedure } from '../../../data/procedures';
import { keepProcedureStores } from '../testing/procedure-test-state';
import { textValue } from '../procedure-field-values';

const val = (p: Procedure, key: string) => textValue(p, key, procedureSections());

const blankProcedure = (gwp: string, wtn = '01.1-1'): Omit<Procedure, 'createdAt' | 'updatedAt'> => ({
  title: 'Test procedure', status: 'draft',
  wtn, weldProcess: 'GTAW',
  gwp, revision: '0', effectiveDate: '',
  processType: '', application: '',
  rules: [], conditions: [],
  extraFields: {},
  sectionIds: [...SEEDED_SECTION_IDS],
  revisionHistory: [],
  createdBy: 'Test',
});

describe('procedure usage service', () => {
  keepProcedureStores();

  describe('GWP/WTN cascade', () => {
    it('getAllGwpOptions lists each distinct GWP once', () => {
      addProcedure(blankProcedure('TEST-GWP-CASCADE', '01.1-1'));
      addProcedure(blankProcedure('TEST-GWP-CASCADE', '01.1-2'));

      const opts = getAllGwpOptions();
      const matching = opts.filter(o => o.value === 'TEST-GWP-CASCADE');
      expect(matching.length).toBe(1);
    });

    it('getWtnOptions only returns WTNs under that GWP', () => {
      addProcedure(blankProcedure('TEST-GWP-A', '02.2-1'));
      addProcedure(blankProcedure('TEST-GWP-B', '03.3-1'));

      const wtnsForA = getWtnOptions('TEST-GWP-A').map(o => o.value);
      expect(wtnsForA).toContain('02.2-1');
      expect(wtnsForA).not.toContain('03.3-1');
    });

    it('getWtnOptions returns an empty list for an empty GWP', () => {
      expect(getWtnOptions('')).toEqual([]);
    });

    it('getProcedure finds the exact procedure for a GWP+WTN pair', () => {
      addProcedure(blankProcedure('TEST-GWP-LOOKUP', '04.4-1'));
      const found = getProcedure('TEST-GWP-LOOKUP', '04.4-1');
      expect(found?.wtn).toBe('04.4-1');
      expect(getProcedure('TEST-GWP-LOOKUP', 'no-such-wtn')).toBeUndefined();
    });
  });

  describe('base metals are per WTN, matched against a job\'s Material Type 1/2', () => {
    it('seeds 11 GWPs, W-101 to W-111, each covering several base metal pairs', () => {
      const seeded = procedures().filter(p => /^W-\d+$/.test(p.gwp));
      const gwps = [...new Set(seeded.map(p => p.gwp))].sort();
      expect(gwps).toEqual(Array.from({ length: 11 }, (_, i) => `W-${101 + i}`));
      for (const gwp of gwps) {
        const pairs = new Set(seeded.filter(p => p.gwp === gwp).map(p => `${val(p, 'baseMetal1Type')}::${val(p, 'baseMetal2Type')}`));
        expect(pairs.size).withContext(gwp).toBeGreaterThan(1);
      }
    });

    it('lists only the GWP\'s WTNs for the joint\'s pair, or all of them when it has none for it', () => {
      const p = procedures().find(x => x.gwp === 'W-101')!;
      const m1 = val(p, 'baseMetal1Type'), m2 = val(p, 'baseMetal2Type');
      const forPair = getWtnOptions('W-101', m1, m2).map(o => o.value);
      expect(forPair).toContain(p.wtn);
      expect(forPair.length).toBeLessThan(getWtnOptions('W-101').length);
      expect(getWtnOptions('W-101', 'none', 'none').length).toBe(getWtnOptions('W-101').length);
    });

    it('covers every Material Type 1/2 combination with at least one GWP', () => {
      const seeded = procedures().filter(p => /^W-\d+$/.test(p.gwp));
      for (const m1 of BASE_METAL_1_TYPES) {
        for (const m2 of BASE_METAL_2_TYPES) {
          const match = seeded.find(p => val(p, 'baseMetal1Type') === m1 && val(p, 'baseMetal2Type') === m2);
          expect(match).withContext(`${m1} / ${m2}`).toBeTruthy();
        }
      }
    });

    it('every seeded GWP has at least one WTN with override values populated', () => {
      const seeded = procedures().filter(p => /^W-\d+$/.test(p.gwp));
      for (const gwp of new Set(seeded.map(p => p.gwp))) {
        expect(seeded.some(p => p.gwp === gwp && !!getProcedureOverride(p.gwp, p.wtn))).withContext(gwp).toBeTrue();
      }
    });

    it('getGwpOptions only returns GWPs matching that base metal pair', () => {
      addProcedure(blankProcedure('TEST-GWP-MAT-A', '06.6-1'));
      updateProcedure('TEST-GWP-MAT-A', '06.6-1', { extraFields: { baseMetal1Type: '02-CS', baseMetal2Type: '13-SS316' } });
      addProcedure(blankProcedure('TEST-GWP-MAT-B', '07.7-1'));
      updateProcedure('TEST-GWP-MAT-B', '07.7-1', { extraFields: { baseMetal1Type: '12-SS304', baseMetal2Type: '12-SS304' } });

      const opts = getGwpOptions('02-CS', '13-SS316').map(o => o.value);
      expect(opts).toContain('TEST-GWP-MAT-A');
      expect(opts).not.toContain('TEST-GWP-MAT-B');
    });

    it('some material pairs have more than one GWP to choose from', () => {
      const seeded = procedures().filter(p => /^W-\d+$/.test(p.gwp));
      const gwpsByPair = new Map<string, Set<string>>();
      for (const p of seeded) {
        const pair = `${val(p, 'baseMetal1Type')}::${val(p, 'baseMetal2Type')}`;
        gwpsByPair.set(pair, (gwpsByPair.get(pair) ?? new Set()).add(p.gwp));
      }
      expect([...gwpsByPair.values()].some(g => g.size > 1)).toBeTrue();
    });

    it('describes a WTN with its base metals and filler, and the GWP without them', () => {
      const gwp = 'TEST-DESC-1';
      const wtn = '01.1-1';
      const p = { ...blankProcedure(gwp, wtn), processType: 'Semiautomatic',
        extraFields: { baseMetal1Type: '02-CS', baseMetal2Type: '13-SS316', fillerMetalClassification: 'MIL-70S-6' },
        application: 'Surface Structure' };
      addProcedure(p);
      expect(getWtnDescription(gwp, wtn)).toBe('Semiautomatic GTAW of 02-CS and 13-SS316 using MIL-70S-6 for Surface Structure');
      expect(getGwpDescription(gwp)).toBe('Semiautomatic GTAW for Surface Structure');

      updateProcedure(gwp, wtn, { processType: '', application: '' });
      expect(getWtnDescription(gwp, wtn)).toBe('GTAW of 02-CS and 13-SS316 using MIL-70S-6');

      updateProcedure(gwp, wtn, { sectionIds: SEEDED_SECTION_IDS.filter(id => id !== 'sec-base-metal') });
      expect(getWtnDescription(gwp, wtn)).toBe('GTAW using MIL-70S-6');
    });

    it('getGwpOptions returns an empty list when either material is blank', () => {
      expect(getGwpOptions('', '13-SS316')).toEqual([]);
      expect(getGwpOptions('02-CS', '')).toEqual([]);
    });
  });

  describe('Filler Metal Type/Size cascade', () => {
    it('getFillerMetalTypeOptions only returns that WTN\'s valid types',() => {
      addProcedure(blankProcedure('TEST-GWP-FILLER', '08.8-1'));
      updateProcedure('TEST-GWP-FILLER', '08.8-1', { extraFields: { fillerMetalTypes: ['mil-70s-3', 'mil-80s-50'] } });
      const opts = getFillerMetalTypeOptions('TEST-GWP-FILLER', '08.8-1').map(o => o.value);
      expect(opts).toEqual(['mil-70s-3', 'mil-80s-50']);
    });

    it('getFillerMetalSizeOptions only returns that WTN\'s valid sizes',() => {
      addProcedure(blankProcedure('TEST-GWP-FILLER-2', '09.9-1'));
      updateProcedure('TEST-GWP-FILLER-2', '09.9-1', { extraFields: { fillerMetalSizes: ['1/16', '3/32'] } });
      const opts = getFillerMetalSizeOptions('TEST-GWP-FILLER-2', '09.9-1').map(o => o.value);
      expect(opts).toEqual(['1/16', '3/32']);
    });

    it('returns an empty list when the GWP+WTN matches no procedure', () => {
      expect(getFillerMetalTypeOptions('NO-SUCH-GWP', '01.1-1')).toEqual([]);
      expect(getFillerMetalSizeOptions('NO-SUCH-GWP', '01.1-1')).toEqual([]);
    });
  });

  describe('Welder Qualifications', () => {
    it('getRequiredQuals gives the WTN\'s required quals, or an empty group when it matches none', () => {
      addProcedure(blankProcedure('TEST-GWP-QUALS', '11.1-1'));
      updateProcedure('TEST-GWP-QUALS', '11.1-1', { extraFields: { requiredQuals: { op: 'any', items: ['WELD427', 'WELD403'] } } });
      expect(getRequiredQuals('TEST-GWP-QUALS', '11.1-1')).toEqual({ op: 'any', items: ['WELD427', 'WELD403'] });
      expect(getRequiredQuals('TEST-GWP-QUALS', 'no-such-wtn')).toEqual({ op: 'all', items: [] });
    });

    it('seeds Welder Qualifications on some WTNs and none on others', () => {
      const seeded = procedures().filter(p => /^W-\d+$/.test(p.gwp));
      const required = seeded.map(p => getRequiredQuals(p.gwp, p.wtn).items.length);
      expect(required.some(n => n > 0)).toBeTrue();
      expect(required.some(n => n === 0)).toBeTrue();
    });
  });

  describe('Override values', () => {
    it('getProcedureOverride gives a WTN\'s override values, or null when it has none', () => {
      addProcedure(blankProcedure('TEST-GWP-OV', '10.1-1'));
      expect(hasProcedure('TEST-GWP-OV', '10.1-1')).toBeTrue();
      expect(getProcedureOverride('TEST-GWP-OV', '10.1-1')).toBeNull();
      updateProcedure('TEST-GWP-OV', '10.1-1', { extraFields: { override: { phMin: '50', phMax: '', ipMin: '', ipMax: '', note: 'Thin wall' } } });
      expect(getProcedureOverride('TEST-GWP-OV', '10.1-1')).toEqual({
        overridePhMin: '50', overridePhMax: '', overrideIpMin: '', overrideIpMax: '', overrideNote: 'Thin wall',
      });
      expect(getProcedureOverride('TEST-GWP-OV', 'no-such-wtn')).toBeNull();
      updateProcedure('TEST-GWP-OV', '10.1-1', { sectionIds: [] });
      expect(getProcedureOverride('TEST-GWP-OV', '10.1-1')).toBeNull();
      expect(hasProcedure('TEST-GWP-OV', 'no-such-wtn')).toBeFalse();
    });
  });

  describe('changes made in Weld Engineering reach Weld Record and Weld Planning', () => {
    const add = (extraFields: Procedure['extraFields']) =>
      addProcedure({ ...blankProcedure('TEST-GWP-CHG', '20.1-1'), processType: 'Manual', application: 'Piping', extraFields });

    beforeEach(() => add({
      baseMetal1Type: '02-CS', baseMetal2Type: '02-CS', fillerMetalTypes: ['mil-70s-3'], fillerMetalSizes: ['3/32'],
      phMin: '100', phMax: '300', requiredQuals: { op: 'all', items: ['WELD412'] },
    }));

    it('an edited procedure changes the droplists, filled values, required quals and Weld Planning details', () => {
      updateProcedure('TEST-GWP-CHG', '20.1-1', { weldProcess: 'FCAW', extraFields: {
        baseMetal1Type: '04-AS', baseMetal2Type: '04-AS', fillerMetalTypes: ['mil-80s-50'], fillerMetalSizes: ['1/8'],
        phMin: 'NC', phMax: '350', requiredQuals: { op: 'all', items: ['WELD427'] },
      } });
      expect(getGwpOptions('02-CS', '02-CS').map(o => o.value)).not.toContain('TEST-GWP-CHG');
      expect(getGwpOptions('04-AS', '04-AS').map(o => o.value)).toContain('TEST-GWP-CHG');
      expect(getFillerMetalTypeOptions('TEST-GWP-CHG', '20.1-1').map(o => o.value)).toEqual(['mil-80s-50']);
      expect(getFillerMetalSizeOptions('TEST-GWP-CHG', '20.1-1').map(o => o.value)).toEqual(['1/8']);
      expect(getWtnFillValue('TEST-GWP-CHG', '20.1-1', 'phMin')).toBe('NC');
      expect(getWtnFillValue('TEST-GWP-CHG', '20.1-1', 'weldProcess')).toBe('fcaw');
      expect(getRequiredQuals('TEST-GWP-CHG', '20.1-1')).toEqual({ op: 'all', items: ['WELD427'] });
      expect(getGwpDetails('TEST-GWP-CHG')).toEqual(jasmine.objectContaining({ weldProcess: 'FCAW', baseMetal1Type: ['04-AS'], fillerMetalTypes: ['mil-80s-50'] }));
    });

    it('unticking a section blanks its values for Weld Record and Weld Planning', () => {
      updateProcedure('TEST-GWP-CHG', '20.1-1', { sectionIds: SEEDED_SECTION_IDS.filter(id => id !== 'sec-preheat-interpass' && id !== 'sec-filler-metal') });
      expect(getWtnFillValue('TEST-GWP-CHG', '20.1-1', 'phMin')).toBe('');
      expect(getFillerMetalTypeOptions('TEST-GWP-CHG', '20.1-1')).toEqual([]);
      expect(getGwpDetails('TEST-GWP-CHG')!.fillerMetalTypes).toEqual([]);
      expect(getWtnFillValue('TEST-GWP-CHG', '20.1-1', 'weldProcess')).toBe('gtaw');
    });

    it('renaming, reordering or moving locked fields and sections changes nothing other systems read', () => {
      const before = [getWtnFillValue('TEST-GWP-CHG', '20.1-1', 'phMin'), getFillerMetalTypeOptions('TEST-GWP-CHG', '20.1-1'), getWtnDescription('TEST-GWP-CHG', '20.1-1')];
      renameField('phMin', 'Preheat Minimum');
      renameSection('sec-filler-metal', 'Consumables');
      shiftField('phMin', 1);
      moveField('fillerMetalTypes', 'sec-base-metal');
      expect([getWtnFillValue('TEST-GWP-CHG', '20.1-1', 'phMin'), getFillerMetalTypeOptions('TEST-GWP-CHG', '20.1-1'), getWtnDescription('TEST-GWP-CHG', '20.1-1')])
        .toEqual(before);
    });

    it('a locked field moved into a section the procedure has not ticked reads as blank', () => {
      addSection('Extra');
      const extra = procedureSections().at(-1)!;
      /* straight to the store: the section service refuses a move that hides a value */
      changeSections(l => withFieldMoved(l, 'phMin', extra.id));
      expect(getWtnFillValue('TEST-GWP-CHG', '20.1-1', 'phMin')).toBe('');
      updateProcedure('TEST-GWP-CHG', '20.1-1', { sectionIds: [...SEEDED_SECTION_IDS, extra.id] });
      expect(getWtnFillValue('TEST-GWP-CHG', '20.1-1', 'phMin')).toBe('100');
    });

    it('a deleted procedure leaves the GWP/WTN droplists and fills nothing', () => {
      deleteProcedure('TEST-GWP-CHG', '20.1-1');
      expect(hasProcedure('TEST-GWP-CHG', '20.1-1')).toBeFalse();
      expect(getAllGwpOptions().map(o => o.value)).not.toContain('TEST-GWP-CHG');
      expect(getWtnOptions('TEST-GWP-CHG')).toEqual([]);
      expect(getWtnFillValue('TEST-GWP-CHG', '20.1-1', 'phMin')).toBe('');
      expect(getRequiredQuals('TEST-GWP-CHG', '20.1-1')).toEqual({ op: 'all', items: [] });
      expect(getGwpDetails('TEST-GWP-CHG')).toBeNull();
    });
  });
});
