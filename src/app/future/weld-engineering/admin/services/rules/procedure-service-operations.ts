/* Weld Engineering's procedure service calls as service tester operations. example: a procedure the
   inputs start filled in with, so each call answers something the first time it's run. fields: every
   field key (section-service.ts getProcedureFields), for the Filter and Fields droplists. */
import { PROCEDURE_STATUS_OPTIONS, type ProcedureStatus } from '../../../../../data/procedures';
import { sent, type ParamChoice, type ServiceOperation } from '../../../../../shared/service-tester-panel/service-operation';
import { getBaseMaterialCodes, getProcedureFillerMetalTypes, getProcedureFillerMetalSizes, getWeldPositions } from '../../../procedure-service/procedure-catalog-service';
import type { FieldDefinition } from '../../../procedure-service/section-service';
import type { FilterMatch } from '../../../procedure-service/procedure-filter';
import {
  getProcedure, getProcedurePdf, findProcedures, searchProcedures, getProcedureSearchFields, updateProcedureFields, createProcedure, updateProcedure, deleteProcedure, importProcedures,
} from '../../../procedure-service/procedure-service';
import type { ProcedureKey } from '../../../procedure-service/procedure-record';
import type { ProcedureFilter } from '../../../procedure-service/procedure-filter';
import { SEARCH_COLUMNS, type ProcedureSearch } from '../../../procedure-service/procedure-search';

import { exportProcedures, getLoadTemplate } from '../../../procedure-service/procedure-file-service';

const STATUSES = PROCEDURE_STATUS_OPTIONS.map(o => o.value);
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const keyOf = (a: Record<string, unknown>): ProcedureKey => ({ gwp: str(a['gwp']), wtn: str(a['wtn']) });
const fieldsOf = (a: Record<string, unknown>) => a['fields'] as string[] | undefined;
const statusOf = (a: Record<string, unknown>) => a['status'] as ProcedureStatus | undefined;

const keyParams = (example: ProcedureKey) => [
  { name: 'gwp', label: 'GWP', type: 'text' as const, required: true, example: example.gwp },
  { name: 'wtn', label: 'WTN', type: 'text' as const, required: true, example: example.wtn },
];
const FILTER_HINTS: Record<FilterMatch, string> = {
  equals: 'Value', contains: 'One of its values', inRange: 'A number', namesQual: 'A qualification',
};

/* a field as a droplist entry, under its section ('Header' for header fields) */
function fieldChoice(f: FieldDefinition): ParamChoice {
  const example = f.choices?.length ? `, e.g. ${f.choices[0]}` : '';
  return {
    value: f.key, label: `${f.label} (${f.key})`,
    group: f.section ? `${f.section.number}. ${f.section.name}` : 'Header',
    hint: f.filter ? `${FILTER_HINTS[f.filter]}${example}` : 'Value',
  };
}

const fieldsParam = (fields: FieldDefinition[]) => ({
  name: 'fields', label: 'Fields', type: 'picks' as const, choices: fields.filter(f => f.askable).map(fieldChoice),
  help: 'Pick the fields to answer with. Leave empty for every field.',
});
const revisionNoteParam = { name: 'revisionNote', label: 'Revision note', type: 'text' as const, placeholder: 'What changed and why' };
/* by: who the Revision Record names for a change made here */
const BY = 'Services page';
const statusParam = { name: 'status', label: 'Status', type: 'select' as const, options: STATUSES, help: 'Default: active.' };

export function procedureServiceOperations(example: ProcedureKey, fields: FieldDefinition[]): ServiceOperation[] {
  return [
    {
      name: 'getProcedure',
      signature: 'getProcedure({ gwp, wtn }, { fields?, status?, revision? })',
      description: 'One procedure (WTN): its header and sections, or only the fields asked for. Fields it doesn\'t have are listed under missing.',
      writes: false,
      important: true,
      params: [
        ...keyParams(example), fieldsParam(fields), statusParam,
        { name: 'revision', label: 'Revision', type: 'text', help: 'Default: the current revision. Older revisions aren\'t stored in this demo.' },
      ],
      call: a => [keyOf(a), sent({ fields: fieldsOf(a), status: statusOf(a), revision: str(a['revision']) || undefined })],
      fn: getProcedure,
    },
    {
      name: 'exportProcedures',
      signature: 'exportProcedures({ text?, filters?, conditions?, sort? })',
      description: 'Downloads the Manage Procedures CSV for every procedure matching a searchProcedures query, in its sort order. Every status unless filtered; no paging.',
      writes: false,
      important: true,
      params: [{
        name: 'query', label: 'Query', type: 'json',
        help: `The searchProcedures query without page or pageSize. Columns: ${SEARCH_COLUMNS.join(', ')}. Leave blank for every procedure.`,
        example: '{ "text": "steel", "filters": { "status": ["active"] }, "sort": { "by": "gwp", "order": "asc" } }',
      }],
      call: a => [(a['query'] ?? {}) as ProcedureSearch],
      fn: exportProcedures,
    },
    {
      name: 'getLoadTemplate',
      signature: 'getLoadTemplate()',
      description: 'Downloads the blank Load Procedures Excel template with columns for the current section fields.',
      writes: false,
      important: true,
      params: [],
      call: () => [],
      fn: getLoadTemplate,
    },
    {
      name: 'findProcedures',
      signature: 'findProcedures(filter, { fields?, status? })',
      description: 'For another system\'s logic: every procedure matching all the filter\'s conditions, on any header or section field. Answers headers only unless fields are asked for, with values tagged by kind. No search text, sort or paging (that\'s searchProcedures).',
      writes: false,
      important: true,
      params: [
        {
          name: 'filter', label: 'Filter', type: 'conditions', example: '{ "baseMetal1Type": "02-CS", "fillerMetalTypes": "mil-70s-6" }',
          choices: fields.filter(f => f.filter).map(fieldChoice),
          help: 'Every condition must hold. A list field matches when it has the value, a range when it includes the number, a qualification requirement when it names the qual.',
        },
        fieldsParam(fields), statusParam,
      ],
      call: a => [(a['filter'] ?? {}) as ProcedureFilter, sent({ fields: fieldsOf(a), status: statusOf(a) })],
      fn: findProcedures,
    },
    {
      name: 'searchProcedures',
      signature: 'searchProcedures({ text?, filters?, conditions?, fields?, sort?, page?, pageSize? })',
      description: 'For a list screen (Procedure Lookup): search text, filters on its columns, stacked conditions on any searchable field (getProcedureSearchFields), extra fields returned as text, sort, and paging when page and pageSize are sent. Answers flat rows and the total matched.',
      writes: false,
      important: true,
      params: [{
        name: 'query', label: 'Query', type: 'json',
        example: '{ "conditions": { "grooveAngle": [{ "op": "between", "value": "40", "to": "60" }], "amperageRange": [{ "op": "includes", "value": "150" }], "requiredQuals": [{ "op": "is", "values": ["WELD412"] }] }, "fields": ["grooveAngle", "amperageRange"], "sort": { "by": "grooveAngle", "order": "asc" } }',
        help: `Columns: ${SEARCH_COLUMNS.join(', ')}. Status is active unless filtered. conditions: field key to a list of { op, value?, to?, values? }; ops by kind: text contains / notContains / is / isNot / startsWith / blank / notBlank, list is / isNot (values) / contains / notContains / blank / notBlank, number and date between (value, to) / gt / lt, range includes / blank / notBlank, qualifications is (requires) / isNot / blank / notBlank. Leave blank for every Active procedure.`,
      }],
      call: a => [(a['query'] ?? {}) as ProcedureSearch],
      fn: searchProcedures,
    },
    {
      name: 'getProcedureSearchFields',
      signature: 'getProcedureSearchFields()',
      description: 'The fields searchProcedures\' conditions and fields can name: header fields, then every searchable section field, each with its kind, section and fixed choices. Images and Override Requirements can\'t be searched.',
      writes: false,
      important: true,
      params: [],
      call: () => [],
      fn: getProcedureSearchFields,
    },
    {
      name: 'getProcedurePdf',
      signature: 'getProcedurePdf({ gwp, wtn }, { status?, revision? })',
      description: 'One procedure\'s official PDF, the same document every system gets. Answers the file name, type and the file base64 encoded.',
      writes: false,
      important: true,
      params: [
        ...keyParams(example), statusParam,
        { name: 'revision', label: 'Revision', type: 'text', help: 'Default: the current revision. Older revisions aren\'t stored in this demo.' },
      ],
      call: a => [keyOf(a), sent({ status: statusOf(a), revision: str(a['revision']) || undefined })],
      fn: getProcedurePdf,
    },
    {
      name: 'updateProcedureFields',
      signature: 'updateProcedureFields({ gwp, wtn }, values, revisionNote?, by?)',
      description: 'Changes section values with the edit form\'s checks. An Active procedure needs a revision note, added to its Revision Record. In real life only people with access could call it.',
      writes: true,
      params: [
        ...keyParams(example),
        {
          name: 'values', label: 'Values', type: 'json', required: true, example: '{ "phMin": "100", "gasFlowRate": 30 }',
          help: 'Field key: new value. null clears a field. Lists are ["a", "b"], ranges { "min": 1, "max": 2 }, grids a list of rows [{ "column key": value }], images [{ "id": "img-...", "caption": "..." }] (ids from uploadProcedureImage).',
        },
        revisionNoteParam,
      ],
      call: a => [keyOf(a), a['values'] ?? {}, str(a['revisionNote']), BY],
      fn: updateProcedureFields,
    },
    {
      name: 'updateProcedure',
      signature: 'updateProcedure({ gwp, wtn }, changes, revisionNote?, by?)',
      description: 'Changes the header, section ticks, rules, conditions or section values (extraFields replaces them all), with the edit form\'s checks. GWP and WTN can be changed too. An Active procedure needs a revision note.',
      writes: true,
      params: [
        ...keyParams(example),
        {
          name: 'changes', label: 'Changes', type: 'json', required: true, example: '{ "title": "GTAW procedure for process piping" }',
          help: 'Property: new value. Allowed: gwp, wtn, title, status, revision, effectiveDate, weldProcess, processType, application, rules, conditions, sectionIds, extraFields.',
        },
        revisionNoteParam,
      ],
      call: a => [keyOf(a), a['changes'] ?? {}, str(a['revisionNote']), BY],
      fn: updateProcedure,
    },
    {
      name: 'createProcedure',
      signature: 'createProcedure(procedure, by?)',
      description: 'A new procedure. Anything not sent starts blank (Draft) with every section ticked. Runs the edit form\'s checks.',
      writes: true,
      params: [{
        name: 'procedure', label: 'Procedure', type: 'json', required: true,
        example: '{ "gwp": "W-999", "wtn": "01.1-1", "title": "Test procedure", "extraFields": { "baseMetal1Type": "02-CS", "baseMetal2Type": "02-CS" } }',
        help: 'gwp and wtn are required; the other properties are the same as updateProcedure\'s.',
      }],
      call: a => [a['procedure'] ?? {}, BY],
      fn: createProcedure,
    },
    {
      name: 'importProcedures',
      signature: 'importProcedures(rows, revisionNote?, by?)',
      description: 'Many procedures at once (Load Procedures). Each row saves or is refused on its own: an existing GWP + WTN is updated, any other is created. Answers how each row went.',
      writes: true,
      params: [
        {
          name: 'rows', label: 'Rows', type: 'json', required: true,
          example: '[{ "gwp": "W-999", "wtn": "01.1-1", "title": "Test procedure" }, { "gwp": "W-999", "wtn": "01.1-2", "title": "Second" }]',
          help: 'A list of procedures, each with gwp and wtn and the same properties as createProcedure.',
        },
        { ...revisionNoteParam, help: 'Added to each updated Active procedure. Load Procedures sends "Loaded from file".' },
      ],
      call: a => [a['rows'] ?? [], str(a['revisionNote']), BY],
      fn: importProcedures,
    },
    {
      name: 'deleteProcedure',
      signature: 'deleteProcedure({ gwp, wtn })',
      description: 'Deletes the procedure. It can\'t be undone.',
      writes: true,
      params: keyParams(example),
      call: a => [keyOf(a)],
      fn: deleteProcedure,
    },
    {
      name: 'getBaseMaterialCodes',
      signature: 'getBaseMaterialCodes()',
      description: 'Lists the base-material codes available for procedures.',
      writes: false, important: true, params: [], call: () => [], fn: getBaseMaterialCodes,
    },
    {
      name: 'getWeldPositions',
      signature: 'getWeldPositions()',
      description: 'Lists the weld position codes and descriptions (Weld Record shows this source as Navwald).',
      writes: false, important: true, params: [], call: () => [], fn: getWeldPositions,
    },
    {
      name: 'getProcedureFillerMetalTypes',
      signature: 'getProcedureFillerMetalTypes()',
      description: 'Lists the filler-metal types available for procedures with their labels and stored values.',
      writes: false, important: true, params: [], call: () => [], fn: getProcedureFillerMetalTypes,
    },
    {
      name: 'getProcedureFillerMetalSizes',
      signature: 'getProcedureFillerMetalSizes()',
      description: 'Lists the filler-metal sizes available for procedures with their labels and stored values.',
      writes: false, important: true, params: [], call: () => [], fn: getProcedureFillerMetalSizes,
    },
  ];
}
