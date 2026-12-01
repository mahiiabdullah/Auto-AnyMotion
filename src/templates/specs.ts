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

export type Category = 'Basics' | 'Code & Math' | 'AI & ML' | 'Talking video';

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
  /** 'talking': a flat graphic drawn beside a real speaker (talking videos only). */
  kind?: 'talking';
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

// ---------- talking videos: flat graphics beside a real speaker ----------

const tv = (spec: Omit<TemplateSpec, 'category' | 'narration' | 'host' | 'kind'>): TemplateSpec =>
  ({...spec, category: 'Talking video', narration: '', host: {side: 'left', scale: 1, mood: 'idle'}, kind: 'talking'});

const rowsOf = (p: any) => list(p.items);

export const TALKING_TEMPLATES: TemplateSpec[] = [
  tv({
    id: 'tv-none', name: 'Speaker only', icon: 'User', description: 'Just the speaker, no graphic. Good for personal moments.',
    fields: [], defaults: {}, steps: () => 0, stepNames: () => [],
  }),
  tv({
    id: 'tv-headline', name: 'Headline', icon: 'Type',
    description: 'A big headline. Wrap words in *stars* to color them. Optional small label above and subtitle below.',
    fields: [
      {key: 'kicker', label: 'Small label above', type: 'text'},
      {key: 'title', label: 'Headline', type: 'text', help: 'Wrap words in *stars* to color them'},
      {key: 'subtitle', label: 'Subtitle', type: 'text', help: 'Appears at the first reveal point'},
    ],
    defaults: {kicker: '', title: 'Everything starts with *one idea*', subtitle: ''},
    steps: (p) => (p.subtitle ? 1 : 0), stepNames: (p) => (p.subtitle ? ['Subtitle'] : []),
  }),
  tv({
    id: 'tv-cards', name: 'Icon cards', icon: 'LayoutGrid',
    description: 'A grid of 2 to 6 cards, each with an icon and a short label; one card per reveal step.',
    fields: [
      {key: 'heading', label: 'Heading', type: 'text'},
      {key: 'items', label: 'Cards', type: 'rows', max: 6, columns: [{key: 'icon', label: 'Icon', type: 'text'}, {key: 'text', label: 'Label', type: 'text'}]},
    ],
    defaults: {heading: 'What you will learn', items: [{icon: 'Zap', text: 'Build apps fast'}, {icon: 'Layers', text: 'New features'},
      {icon: 'Wallet', text: 'Lower costs'}, {icon: 'Workflow', text: 'Better workflows'}]},
    steps: (p) => rowsOf(p).length, stepNames: (p) => rowsOf(p).map((x: any, i) => x?.text || `Card ${i + 1}`),
  }),
  tv({
    id: 'tv-list', name: 'List', icon: 'ListChecks', description: 'A heading and a list; one item per reveal step.',
    fields: [
      {key: 'heading', label: 'Heading', type: 'text'},
      {key: 'items', label: 'Items', type: 'list', max: 7},
      {key: 'marker', label: 'Item marker', type: 'select', options: [{value: 'number', label: 'Numbers'}, {value: 'check', label: 'Check marks'}, {value: 'dot', label: 'Dots'}]},
    ],
    defaults: {heading: 'Three things to remember', items: ['Start small', 'Ship often', 'Measure everything'], marker: 'number'},
    steps: (p) => rowsOf(p).length, stepNames: (p) => rowsOf(p).map((x: any, i) => String(x) || `Item ${i + 1}`),
  }),
  tv({
    id: 'tv-flow', name: 'Flow', icon: 'Workflow', description: 'Boxes joined by arrows (2 to 5 steps); one box per reveal step.',
    fields: [
      {key: 'heading', label: 'Heading', type: 'text'},
      {key: 'items', label: 'Steps', type: 'rows', max: 5, columns: [{key: 'icon', label: 'Icon', type: 'text'}, {key: 'text', label: 'Label', type: 'text'}]},
    ],
    defaults: {heading: 'How it works', items: [{icon: 'MessageSquare', text: 'You ask'}, {icon: 'Bot', text: 'Agent plans'}, {icon: 'GitBranch', text: 'Code changes'}]},
    steps: (p) => rowsOf(p).length, stepNames: (p) => rowsOf(p).map((x: any, i) => x?.text || `Step ${i + 1}`),
  }),
  tv({
    id: 'tv-compare', name: 'Compare', icon: 'Columns2', description: 'Two columns side by side, e.g. before and after.',
    fields: [
      {key: 'heading', label: 'Heading', type: 'text'},
      {key: 'leftTitle', label: 'Left title', type: 'text'},
      {key: 'leftItems', label: 'Left points', type: 'list', max: 5},
      {key: 'rightTitle', label: 'Right title', type: 'text'},
      {key: 'rightItems', label: 'Right points', type: 'list', max: 5},
    ],
    defaults: {heading: '', leftTitle: 'Before', leftItems: ['Copy and paste', 'Slow fixes'], rightTitle: 'After', rightItems: ['Agent does it', 'Minutes, not hours']},
    steps: () => 2, stepNames: () => ['Left column', 'Right column'],
  }),
  tv({
    id: 'tv-stat', name: 'Big number', icon: 'TrendingUp', description: 'One big number that counts up, with a label.',
    fields: [
      {key: 'value', label: 'Number', type: 'number'},
      {key: 'decimals', label: 'Decimals', type: 'number', min: 0, max: 3},
      {key: 'prefix', label: 'Before the number', type: 'text', help: 'e.g. $'},
      {key: 'suffix', label: 'After the number', type: 'text', help: 'e.g. % or x'},
      {key: 'label', label: 'Label', type: 'text'},
    ],
    defaults: {value: 10, decimals: 0, prefix: '', suffix: 'x', label: 'faster than before'},
    steps: () => 1, stepNames: () => ['Label'],
  }),
  tv({
    id: 'tv-quote', name: 'Quote', icon: 'Quote', description: 'A large quote or key sentence, with an optional source.',
    fields: [{key: 'text', label: 'Quote', type: 'longtext'}, {key: 'author', label: 'Source', type: 'text'}],
    defaults: {text: 'The best way to learn is to build.', author: ''},
    steps: (p) => (p.author ? 1 : 0), stepNames: (p) => (p.author ? ['Source'] : []),
  }),
  tv({
    id: 'tv-chips', name: 'Keywords', icon: 'Tags', description: 'Keywords that pop in as pills, one per reveal step.',
    fields: [{key: 'heading', label: 'Heading', type: 'text'}, {key: 'items', label: 'Keywords', type: 'list', max: 8}],
    defaults: {heading: 'Tools we will use', items: ['Git', 'MCP', 'Skills', 'Agents']},
    steps: (p) => rowsOf(p).length, stepNames: (p) => rowsOf(p).map((x: any, i) => String(x) || `Keyword ${i + 1}`),
  }),
  tv({
    id: 'tv-code', name: 'Code', icon: 'Code2', description: 'A code snippet in a window. Highlight lines at the reveal point.',
    fields: [
      {key: 'title', label: 'File name', type: 'text'},
      {key: 'language', label: 'Language', type: 'select', options: [...LANGS, {value: 'bash', label: 'bash'}, {value: 'typescript', label: 'typescript'}]},
      {key: 'code', label: 'Code', type: 'code'},
      {key: 'highlight', label: 'Highlight lines', type: 'text', help: 'e.g. 2-3, shown at the reveal point'},
    ],
    defaults: {title: 'hello.py', language: 'python', code: 'def greet(name):\n    return f"Hello, {name}!"\n\nprint(greet("world"))', highlight: ''},
    steps: (p) => (p.highlight ? 1 : 0), stepNames: (p) => (p.highlight ? ['Highlight'] : []),
  }),
  tv({
    id: 'tv-image', name: 'Image', icon: 'Image', description: 'A picture from your library in a card, with a caption.',
    fields: [{key: 'src', label: 'Image', type: 'image'}, {key: 'caption', label: 'Caption', type: 'text'}],
    defaults: {src: '', caption: ''},
    steps: (p) => (p.caption ? 1 : 0), stepNames: (p) => (p.caption ? ['Caption'] : []),
  }),
];

// More talking-video graphics.
TALKING_TEMPLATES.push(
  tv({
    id: 'tv-terminal', name: 'Terminal', icon: 'SquareTerminal',
    description: 'A terminal window. Lines starting with "$ " are typed out as commands, one per reveal step; other lines are output.',
    fields: [
      {key: 'title', label: 'Window title', type: 'text'},
      {key: 'lines', label: 'Lines', type: 'list', max: 12, help: 'Start a line with "$ " to type it as a command'},
    ],
    defaults: {title: 'bash', lines: ['$ git init', 'Initialized empty Git repository', '$ git add .', '$ git commit -m "first commit"', '[main 1a2b3c] first commit']},
    steps: (p) => rowsOf({items: p.lines}).filter((l: any) => String(l).startsWith('$ ')).length,
    stepNames: (p) => rowsOf({items: p.lines}).filter((l: any) => String(l).startsWith('$ ')).map((l: any) => String(l).slice(2)),
  }),
  tv({
    id: 'tv-checklist', name: 'Checklist', icon: 'ListTodo',
    description: 'A to-do list whose items get ticked one by one, at each reveal step.',
    fields: [{key: 'heading', label: 'Heading', type: 'text'}, {key: 'items', label: 'Items', type: 'list', max: 7}],
    defaults: {heading: 'Before you start', items: ['Install Python', 'Set up VS Code', 'Create a GitHub account']},
    steps: (p) => rowsOf(p).length, stepNames: (p) => rowsOf(p).map((x: any, i) => `Tick: ${String(x) || i + 1}`),
  }),
  tv({
    id: 'tv-timeline', name: 'Timeline', icon: 'GitCommitHorizontal',
    description: 'Points on a line (dates, versions or stages), one per reveal step.',
    fields: [
      {key: 'heading', label: 'Heading', type: 'text'},
      {key: 'items', label: 'Points', type: 'rows', max: 6, columns: [{key: 'label', label: 'Date or stage', type: 'text'}, {key: 'text', label: 'What happened', type: 'text'}]},
    ],
    defaults: {heading: 'How AI coding grew', items: [{label: '2021', text: 'Autocomplete'}, {label: '2023', text: 'Chat assistants'}, {label: '2025', text: 'Coding agents'}]},
    steps: (p) => rowsOf(p).length, stepNames: (p) => rowsOf(p).map((x: any, i) => x?.label || `Point ${i + 1}`),
  }),
  tv({
    id: 'tv-bars', name: 'Bar chart', icon: 'ChartBar',
    description: 'Horizontal bars that grow and count up, one per reveal step. Give real numbers only.',
    fields: [
      {key: 'heading', label: 'Heading', type: 'text'},
      {key: 'items', label: 'Bars', type: 'rows', max: 6, columns: [{key: 'label', label: 'Label', type: 'text'}, {key: 'value', label: 'Value', type: 'number'}]},
      {key: 'suffix', label: 'After each number', type: 'text', help: 'e.g. % or ms'},
    ],
    defaults: {heading: 'Time to fix a bug', items: [{label: 'By hand', value: 45}, {label: 'With search', value: 20}, {label: 'With an agent', value: 5}], suffix: ' min'},
    steps: (p) => rowsOf(p).length, stepNames: (p) => rowsOf(p).map((x: any, i) => x?.label || `Bar ${i + 1}`),
  }),
  tv({
    id: 'tv-browser', name: 'Browser', icon: 'AppWindow',
    description: 'A browser window with an address, a page title and points that appear one per reveal step.',
    fields: [
      {key: 'url', label: 'Address', type: 'text'},
      {key: 'title', label: 'Page title', type: 'text'},
      {key: 'items', label: 'Page points', type: 'list', max: 5},
    ],
    defaults: {url: 'codeforces.com', title: 'Problemset', items: ['Thousands of problems', 'Weekly contests', 'Ratings to track progress']},
    steps: (p) => rowsOf(p).length, stepNames: (p) => rowsOf(p).map((x: any, i) => String(x) || `Point ${i + 1}`),
  }),
  tv({
    id: 'tv-steps', name: 'Step tracker', icon: 'ListOrdered',
    description: 'Numbered steps on a progress line; each reveal step fills the line to the next one.',
    fields: [{key: 'heading', label: 'Heading', type: 'text'}, {key: 'items', label: 'Steps', type: 'list', max: 6}],
    defaults: {heading: 'Your roadmap', items: ['Learn C++', 'Solve 100 problems', 'Join contests', 'Interview ready']},
    steps: (p) => rowsOf(p).length, stepNames: (p) => rowsOf(p).map((x: any, i) => String(x) || `Step ${i + 1}`),
  }),
  tv({
    id: 'tv-emoji', name: 'Big reaction', icon: 'Smile',
    description: 'A big bouncing icon with a short label, for emphasis (e.g. Rocket "Super fast!").',
    fields: [{key: 'icon', label: 'Icon', type: 'text', help: 'Icon name from lucide.dev, e.g. Rocket, PartyPopper, Lightbulb, Heart, Flame'}, {key: 'label', label: 'Label', type: 'text'}],
    defaults: {icon: 'Lightbulb', label: 'Here is the trick!'},
    steps: () => 0, stepNames: () => [],
  }),
  tv({
    id: 'tv-name', name: 'Name tag', icon: 'IdCard',
    description: 'A lower-third name tag: who is speaking and their role. Best on a full-screen beat at the start.',
    fields: [{key: 'name', label: 'Name', type: 'text'}, {key: 'role', label: 'Role', type: 'text'}],
    defaults: {name: 'Your Name', role: 'Software Engineer'},
    steps: () => 0, stepNames: () => [],
  }),
  tv({
    id: 'tv-versus', name: 'Versus', icon: 'Swords',
    description: 'Two things face to face with a VS badge; left at the first reveal step, right at the second.',
    fields: [
      {key: 'leftIcon', label: 'Left icon', type: 'text'}, {key: 'leftTitle', label: 'Left', type: 'text'}, {key: 'leftNote', label: 'Left note', type: 'text'},
      {key: 'rightIcon', label: 'Right icon', type: 'text'}, {key: 'rightTitle', label: 'Right', type: 'text'}, {key: 'rightNote', label: 'Right note', type: 'text'},
    ],
    defaults: {leftIcon: 'Keyboard', leftTitle: 'Coding by hand', leftNote: 'Slow but you learn', rightIcon: 'Bot', rightTitle: 'AI agent', rightNote: 'Fast but check it'},
    steps: () => 2, stepNames: () => ['Left side', 'Right side'],
  }),
  tv({
    id: 'tv-endcard', name: 'End screen', icon: 'BellRing',
    description: 'Closing card with a subscribe button that gets pressed, and a bell. Use "Graphic only" or "Corner circle" layout.',
    fields: [{key: 'title', label: 'Title', type: 'text'}, {key: 'subtitle', label: 'Subtitle', type: 'text'}, {key: 'button', label: 'Button', type: 'text'}],
    defaults: {title: 'Thanks for watching!', subtitle: 'New videos every week', button: 'Subscribe'},
    steps: () => 1, stepNames: () => ['Press the button'],
  }),
);

TEMPLATES.push(...TALKING_TEMPLATES);

/** Scene types offered for a kind of video. */
export const templatesFor = (kind: 'animated' | 'talking' | undefined) =>
  TEMPLATES.filter((t) => !t.hidden && (kind === 'talking' ? t.kind === 'talking' : !t.kind));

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
