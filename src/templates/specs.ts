// Scene templates: the form each one shows, its defaults and how many reveal steps it has.
// Pure data, used by the app, the server (AI checks) and the renderer.
import {BINARY_OPS, type BitOp, type MatrixOp} from './math.ts';

type Base = {key: string; label: string; help?: string};
export type Column = {key: string; label: string; type: 'text' | 'number' | 'tex'};
export type Field = Base & (
  | {type: 'text' | 'longtext' | 'code' | 'tex'; placeholder?: string}
  | {type: 'number'; min?: number; max?: number; step?: number}
  | {type: 'select'; options: {value: string; label: string}[]}
  | {type: 'list'; max?: number}
  | {type: 'numbers'}
  | {type: 'matrix'}
  | {type: 'rows'; columns: Column[]; max?: number}
  | {type: 'image'}
  | {type: 'toggle'}
);

export type Category = 'Basics' | 'Code & Math' | 'AI & ML';

export type TemplateSpec = {
  id: string;
  name: string;
  category: Category;
  description: string;
  /** lucide-react icon name */
  icon: string;
  fields: Field[];
  defaults: Record<string, unknown>;
  /** Example narration for a new scene. `|` marks reveal points. */
  narration: string;
  /** Number of reveal steps for these props. */
  steps: (props: any) => number;
  /** What each step shows, for the editor. */
  stepNames: (props: any) => string[];
  host: {side: 'left' | 'right'; scale: number; mood: 'idle' | 'happy'};
  hidden?: boolean;
};

const LANGS = ['python', 'javascript', 'cpp', 'c', 'rust'].map((value) => ({value, label: value}));
const list = (items: unknown) => (Array.isArray(items) ? items : []);
const named = (prefix: string, n: number) => Array.from({length: n}, (_, i) => `${prefix} ${i + 1}`);

export const TEMPLATES: TemplateSpec[] = [
  {
    id: 'title',
    name: 'Title',
    category: 'Basics',
    description: 'Big title with an optional subtitle. Good for the opening.',
    icon: 'Heading1',
    fields: [
      {key: 'title', label: 'Title', type: 'text'},
      {key: 'subtitle', label: 'Subtitle', type: 'text'},
    ],
    defaults: {title: 'My Video', subtitle: 'Explained simply'},
    narration: 'Hi there! Today we will learn something new. | Let us get started.',
    steps: (p) => (p.subtitle ? 1 : 0),
    stepNames: (p) => (p.subtitle ? ['Subtitle'] : []),
    host: {side: 'left', scale: 1.15, mood: 'happy'},
  },
  {
    id: 'talk',
    name: 'Host talks',
    category: 'Basics',
    description: 'The host speaks next to a speech bubble with the key message.',
    icon: 'MessageCircle',
    fields: [
      {key: 'text', label: 'Key message', type: 'longtext'},
      {key: 'note', label: 'Small note', type: 'text', help: 'Optional, appears after the message'},
    ],
    defaults: {text: 'Computers only understand numbers.', note: ''},
    narration: 'Here is the big idea. | Computers only understand numbers.',
    steps: (p) => (p.note ? 2 : 1),
    stepNames: (p) => (p.note ? ['Message', 'Note'] : ['Message']),
    host: {side: 'left', scale: 1.25, mood: 'idle'},
  },
  {
    id: 'bullets',
    name: 'Bullet points',
    category: 'Basics',
    description: 'A heading and up to 6 points that appear one by one.',
    icon: 'List',
    fields: [
      {key: 'title', label: 'Heading', type: 'text'},
      {key: 'items', label: 'Points', type: 'list', max: 6},
    ],
    defaults: {title: 'Three key ideas', items: ['First idea', 'Second idea', 'Third idea']},
    narration: 'There are three key ideas. | First, this one. | Second, that one. | And third, the last one.',
    steps: (p) => list(p.items).length,
    stepNames: (p) => named('Point', list(p.items).length),
    host: {side: 'right', scale: 0.8, mood: 'idle'},
  },
  {
    id: 'flow',
    name: 'Process steps',
    category: 'Basics',
    description: 'Up to 5 boxes joined by arrows, for a process or pipeline.',
    icon: 'Workflow',
    fields: [
      {key: 'title', label: 'Heading', type: 'text'},
      {key: 'items', label: 'Steps', type: 'list', max: 5},
    ],
    defaults: {title: 'How it works', items: ['Input', 'Process', 'Output']},
    narration: 'It works in three steps. | We take the input, | process it, | and produce the output.',
    steps: (p) => list(p.items).length,
    stepNames: (p) => named('Step', list(p.items).length),
    host: {side: 'right', scale: 0.8, mood: 'idle'},
  },
  {
    id: 'compare',
    name: 'Compare',
    category: 'Basics',
    description: 'Two columns side by side, such as before and after, or A versus B.',
    icon: 'Columns2',
    fields: [
      {key: 'title', label: 'Heading', type: 'text'},
      {key: 'leftTitle', label: 'Left title', type: 'text'},
      {key: 'leftItems', label: 'Left points', type: 'list', max: 5},
      {key: 'rightTitle', label: 'Right title', type: 'text'},
      {key: 'rightItems', label: 'Right points', type: 'list', max: 5},
    ],
    defaults: {
      title: 'List vs Array',
      leftTitle: 'List', leftItems: ['Grows easily', 'Slower access'],
      rightTitle: 'Array', rightItems: ['Fixed size', 'Fast access'],
    },
    narration: 'Let us compare. | A list grows easily, but access is slower. | An array has a fixed size, but access is fast.',
    steps: () => 2,
    stepNames: () => ['Left column', 'Right column'],
    host: {side: 'right', scale: 0.75, mood: 'idle'},
  },
  {
    id: 'image',
    name: 'Image',
    category: 'Basics',
    description: 'A picture or screenshot from your library, with a caption.',
    icon: 'Image',
    fields: [
      {key: 'src', label: 'Image', type: 'image'},
      {key: 'caption', label: 'Caption', type: 'text'},
    ],
    defaults: {src: '', caption: ''},
    narration: 'Take a look at this picture. | Notice the details.',
    steps: (p) => (p.caption ? 1 : 0),
    stepNames: (p) => (p.caption ? ['Caption'] : []),
    host: {side: 'right', scale: 0.75, mood: 'idle'},
  },
  {
    id: 'code',
    name: 'Code walkthrough',
    category: 'Code & Math',
    description: 'A code panel that highlights lines at each reveal point.',
    icon: 'Code',
    fields: [
      {key: 'title', label: 'Heading', type: 'text'},
      {key: 'lang', label: 'Language', type: 'select', options: LANGS},
      {key: 'code', label: 'Code', type: 'code'},
      {key: 'highlights', label: 'Highlight at each reveal', type: 'list', max: 8,
        help: 'Line numbers per reveal, such as 2 or 3-5'},
    ],
    defaults: {title: 'A tiny function', lang: 'python', code: 'def square(x):\n    return x * x\n\nprint(square(4))', highlights: ['1', '2', '4']},
    narration: 'Here is a tiny function. | We define square, | it returns x times x, | and printing square of four gives sixteen.',
    steps: (p) => list(p.highlights).length,
    stepNames: (p) => list(p.highlights).map((h) => `Lines ${h}`),
    host: {side: 'right', scale: 0.75, mood: 'idle'},
  },
  {
    id: 'equation',
    name: 'Equation',
    category: 'Code & Math',
    description: 'Up to 4 equations (LaTeX), each with an optional note.',
    icon: 'Sigma',
    fields: [
      {key: 'title', label: 'Heading', type: 'text'},
      {key: 'lines', label: 'Equations', type: 'rows', max: 4,
        columns: [{key: 'tex', label: 'LaTeX', type: 'tex'}, {key: 'note', label: 'Note', type: 'text'}]},
    ],
    defaults: {title: 'The area of a circle', lines: [{tex: 'A = \\pi r^2', note: 'r is the radius'}, {tex: 'A = \\pi \\cdot 3^2 \\approx 28.3', note: 'for r = 3'}]},
    narration: 'The area of a circle | is pi times r squared. | For a radius of three, | that is about twenty eight point three.',
    steps: (p) => list(p.lines).length,
    stepNames: (p) => named('Equation', list(p.lines).length),
    host: {side: 'right', scale: 0.75, mood: 'idle'},
  },
  {
    id: 'chart',
    name: 'Bar chart',
    category: 'Code & Math',
    description: 'Bars that grow, with an optional highlight on the largest one.',
    icon: 'ChartColumn',
    fields: [
      {key: 'title', label: 'Heading', type: 'text'},
      {key: 'unit', label: 'Unit', type: 'text', placeholder: 'e.g. ms or %'},
      {key: 'bars', label: 'Bars', type: 'rows', max: 8,
        columns: [{key: 'label', label: 'Label', type: 'text'}, {key: 'value', label: 'Value', type: 'number'}]},
      {key: 'highlightMax', label: 'Highlight the largest bar', type: 'toggle'},
    ],
    defaults: {title: 'Speed comparison', unit: 'ms', highlightMax: true,
      bars: [{label: 'Python', value: 120}, {label: 'Java', value: 45}, {label: 'C', value: 12}]},
    narration: 'Here is how long each language took. | Python was by far the slowest.',
    steps: (p) => (p.highlightMax ? 2 : 1),
    stepNames: (p) => (p.highlightMax ? ['Bars grow', 'Highlight'] : ['Bars grow']),
    host: {side: 'right', scale: 0.75, mood: 'idle'},
  },
  {
    id: 'bits',
    name: 'Bits',
    category: 'Code & Math',
    description: 'A number as 3D bits, with an optional bitwise operation.',
    icon: 'Binary',
    fields: [
      {key: 'value', label: 'Number', type: 'number', min: 0, max: 65535},
      {key: 'width', label: 'Bits', type: 'select', options: ['4', '8', '16'].map((v) => ({value: v, label: `${v} bits`}))},
      {key: 'op', label: 'Operation', type: 'select', options: [
        {value: 'show', label: 'Just show'}, {value: 'shl', label: 'Shift left <<'}, {value: 'shr', label: 'Shift right >>'},
        {value: 'and', label: 'AND &'}, {value: 'or', label: 'OR |'}, {value: 'xor', label: 'XOR ^'}, {value: 'not', label: 'NOT ~'},
      ]},
      {key: 'operand', label: 'Second number / shift amount', type: 'number', min: 0, max: 65535},
    ],
    defaults: {value: 5, width: '8', op: 'shl', operand: 1},
    narration: 'Here is five in binary. | Shift it left by one, | and you get ten.',
    steps: (p) => (p.op === 'show' ? 1 : 3),
    stepNames: (p) => (p.op === 'show' ? ['Bits'] : ['Bits', 'Operation', 'Result']),
    host: {side: 'right', scale: 0.7, mood: 'idle'},
  },
  {
    id: 'matrix',
    name: 'Matrix',
    category: 'AI & ML',
    description: 'Matrices as 3D blocks, with multiply, add, transpose, softmax or ReLU computed for you.',
    icon: 'Grid3x3',
    fields: [
      {key: 'title', label: 'Heading', type: 'text'},
      {key: 'a', label: 'Matrix A', type: 'matrix', help: 'One row per line, numbers separated by spaces or commas'},
      {key: 'op', label: 'Operation', type: 'select', options: [
        {value: 'none', label: 'Just show A'}, {value: 'multiply', label: 'A × B'}, {value: 'add', label: 'A + B'},
        {value: 'subtract', label: 'A − B'}, {value: 'transpose', label: 'Transpose A'},
        {value: 'softmax', label: 'Softmax of each row'}, {value: 'relu', label: 'ReLU'},
      ]},
      {key: 'b', label: 'Matrix B', type: 'matrix'},
    ],
    defaults: {title: 'Matrix multiplication', a: [[1, 2], [3, 4]], op: 'multiply', b: [[5, 6], [7, 8]]},
    narration: 'Take matrix A. | Multiply it by matrix B, | and each result cell is a row times a column.',
    steps: (p) => (p.op === 'none' ? 1 : BINARY_OPS.includes(p.op as MatrixOp) ? 3 : 2),
    stepNames: (p) => (p.op === 'none' ? ['A'] : BINARY_OPS.includes(p.op as MatrixOp) ? ['A', 'B', 'Result'] : ['A', 'Result']),
    host: {side: 'left', scale: 0.7, mood: 'idle'},
  },
  {
    id: 'network',
    name: 'Neural network',
    category: 'AI & ML',
    description: 'Layers of neurons, with a signal flowing from input to output.',
    icon: 'Network',
    fields: [
      {key: 'title', label: 'Heading', type: 'text'},
      {key: 'layers', label: 'Neurons per layer', type: 'numbers', help: 'For example: 3, 5, 4, 2'},
      {key: 'inputLabel', label: 'Input label', type: 'text'},
      {key: 'outputLabel', label: 'Output label', type: 'text'},
    ],
    defaults: {title: 'A small neural network', layers: [3, 5, 4, 2], inputLabel: 'Pixels', outputLabel: 'Cat or dog?'},
    narration: 'A neural network is made of layers. | Data flows in from the left, through every layer, to the answer.',
    steps: () => 2,
    stepNames: () => ['Network', 'Signal'],
    host: {side: 'left', scale: 0.7, mood: 'idle'},
  },
  {
    id: 'attention',
    name: 'Attention',
    category: 'AI & ML',
    description: 'A sentence with attention links from one word, weighted by softmax of your scores.',
    icon: 'Spline',
    fields: [
      {key: 'sentence', label: 'Sentence', type: 'text'},
      {key: 'focus', label: 'Word that looks around', type: 'text'},
      {key: 'scores', label: 'Score per word', type: 'numbers', help: 'One per word. Leave empty for equal attention'},
      {key: 'showPercent', label: 'Show percentages', type: 'toggle'},
    ],
    defaults: {sentence: 'The cat sat because it was tired', focus: 'it', scores: [0, 4, 1, 0, 1, 0, 2], showPercent: true},
    narration: 'The word it looks at every other word. | Most of its attention goes to cat.',
    steps: (p) => (p.showPercent ? 2 : 1),
    stepNames: (p) => (p.showPercent ? ['Links', 'Percentages'] : ['Links']),
    host: {side: 'left', scale: 0.7, mood: 'idle'},
  },
  {
    id: 'outro',
    name: 'Recap & outro',
    category: 'Basics',
    description: 'Summary points, then a thank-you message.',
    icon: 'Flag',
    fields: [
      {key: 'title', label: 'Heading', type: 'text'},
      {key: 'items', label: 'Recap points', type: 'list', max: 4},
      {key: 'thanks', label: 'Closing message', type: 'text'},
    ],
    defaults: {title: 'Recap', items: ['First takeaway', 'Second takeaway'], thanks: 'Thanks for watching!'},
    narration: 'Let us recap. | First takeaway. | Second takeaway. | Thanks for watching!',
    steps: (p) => list(p.items).length + 1,
    stepNames: (p) => [...named('Point', list(p.items).length), 'Closing message'],
    host: {side: 'right', scale: 1.05, mood: 'happy'},
  },
  {
    id: 'custom',
    name: 'Custom code',
    category: 'Basics',
    description: 'A hand-coded scene from src/videos/<video>/index.tsx.',
    icon: 'FileCode',
    fields: [],
    defaults: {},
    narration: '',
    steps: () => 0,
    stepNames: () => [],
    host: {side: 'right', scale: 0.75, mood: 'idle'},
    hidden: true,
  },
];

export const templateById = (id: string) => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES.find((t) => t.id === 'talk')!;

const toNumber = (v: unknown, fallback: number) => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').trim());
  return Number.isFinite(n) ? n : fallback;
};

const splitNumbers = (v: unknown): number[] =>
  (Array.isArray(v) ? v : String(v ?? '').split(/[\s,;]+/))
    .map((x) => (typeof x === 'number' ? x : Number(String(x).trim())))
    .filter((x) => String(x) !== '' && Number.isFinite(x));

/** Coerce any input (from the form, an old file or an AI) into valid props for the template. */
export const normalizeProps = (templateId: string, raw: Record<string, unknown> = {}) => {
  const spec = templateById(templateId);
  if (spec.id === 'custom') return {...raw};
  const out: Record<string, unknown> = {};
  for (const field of spec.fields) {
    const v = raw[field.key];
    const fallback = spec.defaults[field.key];
    switch (field.type) {
      case 'text': case 'longtext': case 'code': case 'tex': case 'image':
        out[field.key] = v === undefined || v === null ? fallback ?? '' : String(v);
        break;
      case 'number': {
        let n = toNumber(v, fallback as number ?? 0);
        if (field.min !== undefined) n = Math.max(field.min, n);
        if (field.max !== undefined) n = Math.min(field.max, n);
        out[field.key] = n;
        break;
      }
      case 'select': {
        const value = String(v ?? '');
        out[field.key] = field.options.some((o) => o.value === value) ? value : fallback;
        break;
      }
      case 'toggle':
        out[field.key] = v === undefined ? Boolean(fallback) : v === true || v === 'true';
        break;
      case 'list': {
        const items = (Array.isArray(v) ? v : typeof v === 'string' ? v.split('\n') : (fallback as unknown[]) ?? [])
          .map((x) => String(x ?? '')).filter((x, i, all) => x.trim() || i < all.length - 1);
        out[field.key] = items.slice(0, field.max ?? 20);
        break;
      }
      case 'numbers':
        out[field.key] = v === undefined ? fallback : splitNumbers(v);
        break;
      case 'matrix': {
        const rows = Array.isArray(v) ? v : typeof v === 'string' ? v.split('\n') : (fallback as unknown[]) ?? [];
        const m = rows.map((r) => splitNumbers(r)).filter((r) => r.length).slice(0, 8).map((r) => r.slice(0, 8));
        const cols = Math.max(0, ...m.map((r) => r.length));
        out[field.key] = m.map((r) => [...r, ...Array(cols - r.length).fill(0)]);
        break;
      }
      case 'rows': {
        const rows = Array.isArray(v) ? v : (fallback as unknown[]) ?? [];
        out[field.key] = rows.slice(0, field.max ?? 10).map((r) => {
          const row = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>;
          return Object.fromEntries(field.columns.map((c) =>
            [c.key, c.type === 'number' ? toNumber(row[c.key], 0) : String(row[c.key] ?? '')]));
        });
        break;
      }
    }
  }
  return out;
};

/** Parse "3-5" or "2, 4" into line numbers. */
export const parseLines = (text: string) =>
  String(text).split(/[\s,]+/).flatMap((part) => {
    const [a, b] = part.split('-').map(Number);
    if (!Number.isFinite(a)) return [];
    if (!Number.isFinite(b)) return [a];
    return Array.from({length: Math.max(0, b - a + 1)}, (_, i) => a + i);
  });

export type {BitOp, MatrixOp};
