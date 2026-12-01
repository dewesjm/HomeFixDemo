/* mock Job model + seeded generator, stands in for a backend */
import { getBaseMaterialCodes } from '../future/weld-engineering/procedure-service/procedure-catalog-service';
import { TECHNICIAN_NAMES } from './people';
import { ndtForAttributeCodes, seedAttributeCodes } from './seed-attribute-codes';
import { attributeDemoJobs } from './attribute-demo-jobs';
import { JOINT_DESIGN_LABELS } from './joint-design-seed';

/* which joint set a record comes from; in real life pipe and structural are separate sources */
export type JointType = 'pipe' | 'structural';
export const JOINT_TYPES: JointType[] = ['pipe', 'structural'];
export const JOINT_TYPE_LABELS: Record<JointType, string> = { pipe: 'Pipe', structural: 'Structural' };

export interface Job {
  jointType: JointType;  /* internal, never shown; with id, it names the joint's saved workflow */
  id: string;          /* internal key, always present — never shown; the real (sometimes-missing) source
                           identifier users see is xrefid, below */
  xrefid: string;       /* XREFID as captured from the source system; blank ~25% of the time, same
                           imperfect-data pattern as My Assignments and Weld Planning. When blank,
                           serialNumber is blank too, since neither was captured for that record. */
  ship: string;         /* 3-digit ship number, e.g. '692'; stable per hull, same idea as hull below */
  hull: string;        /* S, T, D or N + 4 digits, e.g. S7234; not unique, many jobs share a hull */
  technician: string;
  drawing: string;           /* drawing number */
  drawingRev: string;        /* drawing revision */
  joint: string;             /* joint reference */
  jointDesign: string;       /* e.g. Butt, Fillet, Lap */
  weldType: string;          /* one of WELD_TYPES, e.g. Butt, Fillet, Socket */
  pipeSize: string;          /* pipe size */
  wallThickness: string;     /* wall thickness */
  materialType1: string;     /* one of getBaseMaterialCodes(), the base material on one side of the joint */
  materialType2: string;     /* one of getBaseMaterialCodes(), the other side; same or different */
  mcl1: string;              /* MCL 1 */
  mcl2: string;              /* MCL 2 */
  joiningItem: string;       /* joining item */
  joinToItem: string;        /* join to item */
  /* Structural only, blank on pipe joints: Structural's Joint Details shows Material 1/2/3 (MCL, Material
     Type, Item, Thickness), Material 1 and 2 being the fields above; a third material is optional */
  mcl3: string;
  materialType3: string;
  item3: string;
  thickness1: string;
  thickness2: string;
  thickness3: string;
  sequenceNumber: string;    /* sequence # */
  engineeringNotes: string;  /* engineering notes */
  ndt: string;               /* Non-Destructive Examination requirement */
  pwht: string;              /* Post Weld Heat Treatment */
  nInd: string;              /* Nuclear Indicator: 1, 2, or 3 */
  /* NDT data */
  rtRoot: string;
  rtFinal: string;
  ndtRoot: string;
  ndtEach: string;
  ndtFinal: string;
  ut: string;
  /* Structural only, blank on pipe joints: shown and searchable, no routing rule reads them yet */
  etRoot: string;
  etFinal: string;
  /* additional data (show more) */
  order: string;
  workPackage: string;
  workPermit: string;
  waff: string;
  serialNumber: string;
  refitNumber: string;
  repairNumber: string;
  ss: string;               /* NS (no), SS or HI */
  sfff: string;
  dssAaa: string;           /* F (yes) or N (no) */
  er1: string;
  er2: string;
  er3: string;
  er4: string;
  attributeCode1: string;
  attributeCode2: string;
  attributeCode3: string;
  attributeCode4: string;
  estimatedHours: number;    /* labor hours */
  _fresh?: boolean;  /* skip seeded mid-stream stages, start at beginning */
}


/* welding-specific seed pools */
/* letter + 3 digits, dash, 4 digits, e.g. H711-1234 */
const DRAWINGS = ['H711-1234', 'H711-1235', 'S720-4518', 'S720-4519', 'H731-5002', 'S731-5003', 'H742-2871', 'S753-0116', 'H753-0117'];
const DRAWING_REVS = ['A', 'B', 'C', 'D', 'E', 'A-2', 'B-1'];
/* joint = system-joint, e.g. ST-10005. Not unique in real data, but for the demo each joint number
   only repeats a couple of times (1-3 records each) instead of 8 numbers shared by every record, so
   searching one joint number turns up a short list. Exported so Weld Planning's seed uses the same. */
const JOINT_SYSTEMS = ['ST', 'SW', 'FW', 'FO', 'LO', 'HV'];
export function jointNumbers(count: number, seed: number): string[] {
  const rand = seeded(seed);
  const out: string[] = [];
  for (let n = 0; out.length < count; n++) {
    const joint = `${JOINT_SYSTEMS[Math.floor(rand() * JOINT_SYSTEMS.length)]}-${10001 + n * 7}`;
    const copies = 1 + Math.floor(rand() * 3);
    for (let c = 0; c < copies && out.length < count; c++) out.push(joint);
  }
  /* shuffle so a joint's copies don't sit next to each other */
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
const JOINT_DESIGNS = JOINT_DESIGN_LABELS;
export const WELD_TYPES = ['Attachment', 'Butt', 'Build-up', 'Fillet', 'Seal', 'Transition', 'Overlay', 'Boss', 'Socket'];
/* exported so Weld Planning's Create Joint offers the same options */
export const PIPE_SIZES = ['0.5"', '0.75"', '1"', '1.25"', '1.5"', '2"', '2.5"', '3"', '4"', '6"', '8"', '10"', '12"', '14"', '16"'];
export const WALL_THICKNESSES = ['0.065"', '0.083"', '0.109"', '0.120"', '0.134"', '0.154"', '0.188"', '0.219"', '0.250"', '0.280"', '0.322"', '0.375"'];
/* valid MCL 1 / MCL 2 values; MC-I requires traceability, STD doesn't (mcl-traceability.ts) */
export const MCL_POOL = ['STD', 'MC-I'];
/* a structural material's thickness */
export const PLATE_THICKNESSES = ['0.250"', '0.313"', '0.375"', '0.500"', '0.625"', '0.750"', '1.000"'];
/* item codes: 1 letter + 8 digits + hyphen + 2 digits, e.g. S12341001-14. The leading letter
   varies (invented, no real area-code scheme specified). */
export const JOINING_ITEMS = [
  'S12341001-14', 'H98761234-02', 'M55512345-09', 'A20983456-03',
  'F77123890-11', 'D40456789-06', 'P66234567-08', 'S30987654-12',
  'H12398765-05', 'M84512345-01', 'A55678901-15', 'F19283746-07',
  'D77654321-10', 'P23456789-04', 'S65432109-13', 'H91234567-16',
];
const NDT_POOL = ['Visual only', 'VT + UT', 'VT + RT', 'VT + MT', 'VT + PT', 'VT + 5X', 'VT + UT + RT', 'VT + MT + 5X', 'UT + RT + 5X', 'PT + 5X'];
const PWHT_POOL = ['None', 'Required - 600°C/2hr', 'Required - 620°C/1hr', 'Pending review'];
export const N_IND_POOL = ['1', '2', '3'];

/* SS: NS means no, SS and HI both mean yes */
export const SS_VALUES = ['NS', 'SS', 'HI'];
/* seeded SS: every 8th joint is SS or HI (alternating), the rest NS */
export const ssFor = (i: number) => i % 8 !== 0 ? 'NS' : i % 16 === 0 ? 'SS' : 'HI';

/* DSS-SOC: F means yes, N means no; seeded F on every 10th joint */
export const DSS_VALUES = ['N', 'F'];
export const dssFor = (i: number) => i % 10 === 0 ? 'F' : 'N';
/* what each Nuclear Indicator code means; the raw digit alone isn't self-explanatory */
export const N_IND_MEANINGS: Record<string, string> = {
  '1': 'N 250-1500-1',
  '2': 'N TP278',
  '3': 'Non',
};
const NDT_RESULTS = ['SAT', 'UNSAT', 'N/A', ''];
/* NDT Root / NDT Each (Layer) / NDT Final: each phase's NDT requirement (see routing inclusion conditions and Type enable conditions in
   weld-record/conditions-logic/joint-conditions.ts and data/signoff-type-routing.ts). Blank and NA aren't valid. */
export const NDT_REQUIREMENT_VALUES = ['5X', 'MT', 'MT/PT', 'PT', 'UT', 'VT'];
/* NDT Each Layer has no UT: Layer has no RT/UT routing */
export const NDT_EACH_VALUES = NDT_REQUIREMENT_VALUES.filter(v => v !== 'UT');
/* Degree of RT: NA, or a number of degrees, in number order. The values of RT Degree Root/Final
   (required) and of the Degree of RT Performed signoff field, which must be at least the required one
   before its RT NDT routing can be signed (signProblems() in weld-record/signoff-validation-logic/sign-validation.ts). */
export const RT_DEGREE_OPTIONS: { label: string; value: string }[] =
  ['NA', '10', '60', '75', '100', '360'].map(v => ({ label: v, value: v }));
/* RT Degree Root/Final seeds, with real-data proportions (other valid degrees exist but aren't used in practice):
   Root is only NA/360/60, mostly NA or 360; Final is mostly 360/60/NA with a rare 10. */
export const RT_ROOT_WEIGHTS: [string, number][] = [['NA', 45], ['360', 40], ['60', 15]];
export const RT_FINAL_WEIGHTS: [string, number][] = [['360', 38], ['60', 30], ['NA', 29], ['10', 3]];
/* work package = Hull-Compartment-Detail, e.g. S7234-FWD-D03 */
const COMPARTMENTS = ['FWD', 'MID', 'AFT', 'ENG', 'CGO', 'HAB'];
const workPackageFor = (hull: string, i: number) =>
  `${hull}-${COMPARTMENTS[(i * 7) % COMPARTMENTS.length]}-D${String(1 + (i * 13) % 12).padStart(2, '0')}`;

function seeded(n: number) {
  let s = n * 9301 + 49297;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

/* stable 5-char code from id: random alphanumeric jumble */
const ID_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function makeJobId(seed: number): string {
  const rand = seeded(seed * 31 + 7);
  let code = '';
  for (let j = 0; j < 5; j++) {
    code += ID_CHARS[Math.floor(rand() * ID_CHARS.length)];
  }
  return code;
}

/* stable hull number: S, T, D or N + 4 digits, e.g. S7234 */
const LETTERS = 'STDN';
function makeHull(seed: number): string {
  const rand = seeded(seed * 53 + 11);
  const letter = LETTERS[Math.floor(rand() * LETTERS.length)];
  const digits = String(1000 + Math.floor(rand() * 9000));
  return letter + digits;
}

/* stable 3-digit ship number, e.g. '692' -- one per hull, same jobs that share a hull share a ship */
function makeShip(seed: number): string {
  const rand = seeded(seed * 71 + 29);
  return String(100 + Math.floor(rand() * 900));
}

/* Hulls repeat across many jobs. A job is identified by its internal id (always populated, never
   shown) or by the unique combination of hull + drawing + joint, which generateJobs guarantees
   are both unique; the user-facing xrefid is a display-only copy of id that can be blank. */
const HULL_COUNT = 48;
/* exported so Weld Planning's Create Joint offers the same hulls, with the same ship per hull */
export const HULLS = [...new Set(Array.from({ length: HULL_COUNT }, (_, k) => makeHull(k + 1)))];
export const SHIP_BY_HULL = new Map(HULLS.map((h, k) => [h, makeShip(k + 1)]));

/* another joint set (Structural Welding's) passes its own seed, id offset and joint type, so its values
   and internal ids differ from Pipe Welding's */
export interface JobSeedOptions { seed: number; idOffset: number; jointType: JointType }

export function generateJobs(count = 480, { seed, idOffset, jointType }: JobSeedOptions = { seed: 42, idOffset: 0, jointType: 'pipe' }): Job[] {
  const rand = seeded(seed);
  const codeRand = seeded(seed === 42 ? 7 : seed + 1);   /* attribute codes and the NDT they bring, apart so other values don't shift */
  const out: Job[] = [];
  const usedIdentity = new Set<string>();
  const joints = jointNumbers(count, seed === 42 ? 7 : seed + 2);
  for (let i = 0; i < count; i++) {
    const technician = TECHNICIAN_NAMES[Math.floor(rand() * TECHNICIAN_NAMES.length)];
    rand();   /* a draw no field uses, kept so every seeded joint keeps its values */
    const estimatedHours = Math.round((0.5 + rand() * 39.5) * 10) / 10;
    rand();   /* likewise */

    const pick = <T>(arr: T[]): T => arr[Math.floor(rand() * arr.length)];
    const pickWeighted = (weights: [string, number][]): string => {
      let r = rand() * weights.reduce((sum, [, w]) => sum + w, 0);
      for (const [v, w] of weights) if ((r -= w) < 0) return v;
      return weights[weights.length - 1][0];
    };

    const joint = joints[i];
    let hull: string, drawing: string;
    do {
      hull = pick(HULLS); drawing = pick(DRAWINGS);
    } while (usedIdentity.has(`${hull}|${drawing}|${joint}`));
    usedIdentity.add(`${hull}|${drawing}|${joint}`);

    const id = makeJobId(i + 1 + idOffset);
    const xrefidBlank = i % 4 === 0;
    /* placeholder until real engineering notes text is wired up: a couple of "SEE NOTE ####" references */
    /* real data never has UT alongside an RT degree for the same phase */
    const ndtRoot = pick(NDT_REQUIREMENT_VALUES);
    const ndtFinal = pick(NDT_REQUIREMENT_VALUES);
    const rtRoot = ndtRoot === 'UT' ? '' : pickWeighted(RT_ROOT_WEIGHTS);
    const rtFinal = ndtFinal === 'UT' ? '' : pickWeighted(RT_FINAL_WEIGHTS);
    /* half the joints have no NDT Each Layer, so they have no layer NDT steps */
    const ndtEachBlank = i % 4 === 1 || i % 4 === 2;
    const codes = seedAttributeCodes(codeRand);
    const engineeringNotes = i % 3 === 0
      ? Array.from({ length: 2 + Math.floor(rand() * 2) }, () => `SEE NOTE ${1000 + Math.floor(rand() * 9000)}`).join(', ')
      : '';

    out.push({
      jointType,
      id,
      xrefid: xrefidBlank ? '' : id,
      ship: SHIP_BY_HULL.get(hull)!,
      hull,
      technician,
      drawing,
      drawingRev: pick(DRAWING_REVS),
      joint,
      jointDesign: pick(JOINT_DESIGNS),
      weldType: pick(WELD_TYPES),
      pipeSize: pick(PIPE_SIZES),
      wallThickness: pick(WALL_THICKNESSES),
      materialType1: pick(getBaseMaterialCodes()),
      materialType2: pick(getBaseMaterialCodes()),
      mcl1: pick(MCL_POOL),
      mcl2: pick(MCL_POOL),
      joiningItem: pick(JOINING_ITEMS),
      joinToItem: pick(JOINING_ITEMS),
      mcl3: '', materialType3: '', item3: '', thickness1: '', thickness2: '', thickness3: '',
      sequenceNumber: '1',
      engineeringNotes,
      ndt: (rand(), pick(NDT_POOL)),   /* rand(): the draw of a removed field, so later seeded values don't shift */
      pwht: pick(PWHT_POOL),
      nInd: pick(N_IND_POOL),
      rtRoot,
      rtFinal,
      ndtRoot,
      ndtEach: ((v: string) => ndtEachBlank ? '' : v)(pick(NDT_EACH_VALUES)),   /* always picks, so later seeded values don't shift */
      ndtFinal,
      ut: pick(NDT_RESULTS),
      etRoot: '', etFinal: '',
      order: `${i % 2 === 0 ? '2' : '5'}${String(i * 7919 % 100000000).padStart(8, '0')}`,
      workPackage: workPackageFor(hull, i),
      workPermit: i % 4 === 0 ? `WP-${2000 + i}` : '',
      waff: '',   /* blank on every seeded joint for now */
      serialNumber: xrefidBlank ? '' : `${(i % 2 === 0 ? 1 : 2)}${String((i * 7919 * 104729) % 100000000).padStart(8, '0')}A`,   /* 9 digits starting with 1 or 2, then A */
      refitNumber: '00',
      repairNumber: '00',
      ss: ssFor(i),
      sfff: i % 9 === 0 ? 'Yes' : '',
      dssAaa: dssFor(i),
      er1: i % 3 === 0 ? `ER-${6000 + i}` : '',
      er2: i % 4 === 0 ? `ER-${7000 + i}` : '',
      er3: i % 5 === 0 ? `ER-${8000 + i}` : '',
      er4: i % 6 === 0 ? `ER-${9000 + i}` : '',
      attributeCode1: codes[0],
      attributeCode2: codes[1],
      attributeCode3: codes[2],
      attributeCode4: codes[3],
      estimatedHours,
    });
    const job = out[out.length - 1];
    Object.assign(job, ndtForAttributeCodes(codes, job, codeRand));
  }
  if (jointType === 'structural') out.forEach(structuralValues(seeded(seed + 3)));
  return out;
}

/* a structural joint's own values, from their own draws so the shared ones don't shift: no pipe size or
   wall thickness, a thickness per material, a third material on about a quarter, ET on some */
function structuralValues(rand: () => number) {
  const pick = <T>(arr: T[]): T => arr[Math.floor(rand() * arr.length)];
  const yesNo = (chance: number) => rand() < chance ? 'Yes' : 'No';
  return (job: Job) => {
    const third = rand() < 0.25;
    Object.assign(job, {
      pipeSize: '', wallThickness: '',
      thickness1: pick(PLATE_THICKNESSES), thickness2: pick(PLATE_THICKNESSES),
      mcl3: third ? pick(MCL_POOL) : '', materialType3: third ? pick(getBaseMaterialCodes()) : '',
      item3: third ? pick(JOINING_ITEMS) : '', thickness3: third ? pick(PLATE_THICKNESSES) : '',
      etRoot: yesNo(0.2), etFinal: yesNo(0.3),
    });
  };
}

export const JOBS: Job[] = generateJobs();
JOBS.push(...attributeDemoJobs(JOBS[0]));

