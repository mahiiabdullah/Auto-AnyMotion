// Story videos: choices offered in forms and to the AI, ready-made characters, and defaults. Pure data (Node and browser).
import type {CastMember, Genre, PuppetLook, StoryStyle} from '../project/types.ts';

type Option = {value: string; label: string};
const opts = (pairs: [string, string][]): Option[] => pairs.map(([value, label]) => ({value, label}));

/** Places a story can happen. Each one is drawn as a flat set and built as a 3D set. */
export const SETS = opts([
  ['village-home', 'Village house (yard, tin roof)'],
  ['room', 'Bedroom (bed, window, calendar)'],
  ['kitchen', 'Kitchen (stove, pots)'],
  ['living-room', 'Living room (sofa, framed picture)'],
  ['office', 'Office (desk, computer)'],
  ['hospital', 'Hospital ward'],
  ['street', 'City street'],
  ['shop', 'Shop or tea stall'],
  ['classroom', 'Classroom'],
  ['graveyard', 'Graveyard and bamboo (night, horror)'],
  ['bamboo-path', 'Bamboo path in the village'],
  ['field', 'Rice fields and river'],
  ['mosque-view', 'Village skyline with a mosque at dusk'],
  ['abroad', 'Work site abroad (desert, cranes)'],
  ['dorm', 'Workers\' dorm (bunk beds)'],
  ['palace', 'Palace hall (columns, throne)'],
  ['battlefield', 'Battlefield (trenches, smoke)'],
  ['parliament', 'Podium and flags (politics)'],
  ['market', 'Stock exchange (screens)'],
  ['study', 'Study (books, candle)'],
  ['ancient', 'Ancient city (columns, temples)'],
  ['harbor', 'Harbor and ships'],
  ['hills', 'Hills and jungle road (hill tracts, border, misty ridges)'],
  ['plain', 'Plain backdrop'],
]);

export const TIMES = opts([['day', 'Day'], ['dusk', 'Dusk'], ['night', 'Night']]);
export const WEATHERS = opts([['clear', 'Clear'], ['rain', 'Rain'], ['storm', 'Storm with lightning'], ['fog', 'Fog'], ['dust', 'Dust or smoke']]);
export const GRADES = opts([
  ['normal', 'Normal'], ['warm', 'Warm'], ['cold', 'Cold'], ['flashback', 'Flashback (sepia)'], ['horror', 'Horror (dark, green)'],
  ['dream', 'Dream (soft glow)'], ['mono', 'Black and white'],
]);
export const SHOTS = opts([['wide', 'Wide (whole set)'], ['medium', 'Medium (waist up)'], ['close', 'Close-up (face)'], ['extreme', 'Extreme close-up (eyes)']]);
export const ANGLES = opts([['eye', 'Eye level'], ['low', 'Low angle (looking up)'], ['high', 'High angle (looking down)']]);
export const MOVES = opts([
  ['still', 'Still'], ['push', 'Slow push in'], ['pull', 'Slow pull out'], ['pan-left', 'Pan left'], ['pan-right', 'Pan right'],
  ['shake', 'Shake (fear, impact)'], ['orbit', 'Orbit (3D look)'], ['punch', 'Punch-in at the reveal'],
]);
export const LIGHTS = opts([
  ['none', 'None'], ['flashlight', 'Flashlight beam'], ['lamp', 'Hanging lamp'], ['candle', 'Candle or hurricane lamp'],
  ['lightning', 'Lightning flashes'], ['fire', 'Firelight'], ['tv', 'Phone or TV glow'],
]);
export const AMBIENCE = opts([
  ['none', 'None'], ['rain', 'Rain'], ['night', 'Night crickets'], ['wind', 'Wind'], ['city', 'City traffic'], ['birds', 'Birds'],
  ['crowd', 'Crowd'], ['war', 'Distant battle'], ['sea', 'Sea and gulls'], ['room', 'Quiet room tone'], ['drone', 'Horror drone'],
  ['heartbeat', 'Heartbeat'], ['clock', 'Clock ticking'],
]);

export const EXPRESSIONS = opts([
  ['neutral', 'Neutral'], ['happy', 'Happy'], ['laugh', 'Laughing'], ['sad', 'Sad'], ['crying', 'Crying'], ['angry', 'Angry'],
  ['scared', 'Scared'], ['shocked', 'Shocked'], ['thinking', 'Thinking'], ['worried', 'Worried'], ['smirk', 'Smirk'],
  ['sleepy', 'Eyes closed'], ['determined', 'Determined'], ['love', 'Loving'],
]);
export const ACTIONS = opts([
  ['idle', 'Stand'], ['talk', 'Talk with hands'], ['point', 'Point'], ['wave', 'Wave'], ['hips', 'Hands on hips'],
  ['cover', 'Cover face (crying)'], ['hands-up', 'Hands up'], ['cheeks', 'Hands on cheeks'], ['pray', 'Pray (dua)'],
  ['think', 'Hand on chin'], ['phone', 'Phone to ear'], ['hold', 'Hold something'], ['cross', 'Arms crossed'], ['fist', 'Fist raised'],
  ['shrug', 'Shrug'], ['hug', 'Hug self (cold, afraid)'], ['sit', 'Sit'], ['lie', 'Lie down'], ['walk', 'Walk across'],
  ['walk-in', 'Walk in'], ['walk-out', 'Walk out'], ['run', 'Run across'], ['bow', 'Head down'], ['give', 'Hand something over'],
  ['salute', 'Salute'],
]);
export const FACINGS = opts([['front', 'Front'], ['left', 'Left'], ['right', 'Right']]);

export const PHONE_SCREENS = opts([
  ['call-in', 'Incoming call'], ['call', 'In a call (timer)'], ['call-end', 'Call ended / declined'], ['call-log', 'Call list'],
  ['chat', 'Chat messages'], ['gallery', 'Photo gallery'], ['notice', 'Notification'], ['payment', 'Money sent'], ['video-call', 'Video call'],
  ['news', 'News headline'], ['social', 'Social post with comments'],
]);
export const OBJECTS = opts([
  ['letter', 'Letter'], ['document', 'Official paper / deed'], ['photo', 'Framed photo'], ['money', 'Taka notes'], ['receipt', 'Receipt'],
  ['key', 'Keys'], ['bowl', 'Brass bowl'], ['ring', 'Ring'], ['medicine', 'Medicine strip'], ['calendar', 'Calendar'], ['clock', 'Wall clock'],
  ['newspaper', 'Newspaper'], ['envelope', 'Envelope'], ['book', 'Old book / diary'], ['coin', 'Gold coin'], ['ticket', 'Ticket'],
  ['passport', 'Passport'], ['lantern', 'Lantern'], ['scroll', 'Ancient scroll'], ['banknote', 'Banknote (any currency)'], ['medal', 'Medal'],
  ['gift', 'Gift box'], ['crown', 'Crown'], ['sword', 'Sword'], ['globe', 'Globe'],
]);
export const REGIONS = opts([
  ['auto', 'Fit the highlighted countries'], ['world', 'World'], ['asia', 'Asia'], ['south-asia', 'South Asia'], ['middle-east', 'Middle East'],
  ['europe', 'Europe'], ['africa', 'Africa'], ['americas', 'Americas'], ['east-asia', 'East Asia'],
]);
export const SIDES = opts([['a', 'Side A (accent)'], ['b', 'Side B (red)'], ['c', 'Side C (green)'], ['n', 'Neutral (gray)']]);

/** Speaking-character presets: a quick start for common roles. */
const look = (o: Partial<PuppetLook>): PuppetLook => ({
  body: 'man', skin: '#C98E64', hair: 'short', hairColor: '#1F1A17', head: 'none', headColor: '#F2EFE8', outfit: 'shirt',
  top: '#3E6FA8', bottom: '#2F3440', trim: '#E9B949', pattern: 'none', beard: 'none', mustache: false, glasses: false, wrinkles: false, ...o,
});

export const PRESETS: {id: string; name: string; role: string; look: PuppetLook}[] = [
  {id: 'amma', name: 'আম্মা', role: 'Mother, about 55, saree and ghomta', look: look({body: 'oldwoman', skin: '#C08660', hair: 'bun', hairColor: '#4A4440', head: 'ghomta', headColor: '#E7D8B8', outfit: 'saree', top: '#7A3E6B', bottom: '#E7D8B8', trim: '#2E8B57', glasses: true, wrinkles: true})},
  {id: 'abba', name: 'আব্বা', role: 'Father, about 60, panjabi and tupi', look: look({body: 'oldman', skin: '#B87D55', hair: 'short', hairColor: '#D9D4CC', head: 'tupi', headColor: '#F4F1EA', outfit: 'panjabi', top: '#F1EEE6', bottom: '#F1EEE6', beard: 'long', wrinkles: true})},
  {id: 'nani', name: 'নানি', role: 'Grandmother, white saree', look: look({body: 'oldwoman', skin: '#BF8A64', hair: 'bun', hairColor: '#E6E2DC', head: 'ghomta', headColor: '#F3F0EA', outfit: 'saree', top: '#F3F0EA', bottom: '#F3F0EA', trim: '#5B8F5B', wrinkles: true})},
  {id: 'nana', name: 'নানা', role: 'Grandfather, lungi and vest', look: look({body: 'oldman', skin: '#B07750', hair: 'bald', hairColor: '#E6E2DC', outfit: 'lungi', top: '#F2F0EA', bottom: '#3C5A8A', pattern: 'check', beard: 'short', wrinkles: true, glasses: true})},
  {id: 'meye', name: 'মিতু', role: 'Young woman, salwar kameez and orna', look: look({body: 'woman', skin: '#D29A70', hair: 'long', hairColor: '#1C1714', outfit: 'salwar', top: '#1F7A80', bottom: '#E9E4DA', trim: '#F2B632', pattern: 'dots'})},
  {id: 'bou', name: 'রুমি', role: 'Young wife, hijab and salwar', look: look({body: 'woman', skin: '#D09A72', hair: 'none', head: 'hijab', headColor: '#F0A830', outfit: 'salwar', top: '#24507A', bottom: '#E9E4DA', trim: '#F0A830'})},
  {id: 'chele', name: 'রাশেদ', role: 'Young man, checked shirt', look: look({body: 'man', skin: '#C58C62', hair: 'side', outfit: 'shirt', top: '#4F7CB0', bottom: '#2D3340', pattern: 'check'})},
  {id: 'probashi', name: 'কাশেম', role: 'Worker abroad, cap and gamchha', look: look({body: 'man', skin: '#A9714A', hair: 'short', head: 'cap', headColor: '#F1EEE6', outfit: 'shirt', top: '#C9B28A', bottom: '#3D3A35', trim: '#C0392B', mustache: true})},
  {id: 'officer', name: 'আরিফ', role: 'Office man, shirt and tie', look: look({body: 'man', skin: '#C99368', hair: 'side', outfit: 'suit', top: '#2C3E57', bottom: '#2C3E57', trim: '#A8323E', glasses: false})},
  {id: 'boy', name: 'বাবু', role: 'Boy, about 8', look: look({body: 'boy', skin: '#C98E64', hair: 'spiky', outfit: 'tshirt', top: '#E2574C', bottom: '#2F4A6D'})},
  {id: 'girl', name: 'টুনি', role: 'Girl, about 8, frock', look: look({body: 'girl', skin: '#D29A70', hair: 'braid', outfit: 'dress', top: '#E9679A', bottom: '#E9679A', trim: '#FFFFFF', pattern: 'dots'})},
  {id: 'huzur', name: 'হুজুর', role: 'Elder with beard and tupi', look: look({body: 'oldman', skin: '#B57B52', hair: 'short', hairColor: '#CFCAC2', head: 'tupi', outfit: 'panjabi', top: '#F4F1EA', bottom: '#F4F1EA', beard: 'long'})},
  {id: 'king', name: 'King', role: 'A king or emperor', look: look({body: 'man', skin: '#D6A27A', hair: 'curly', hairColor: '#3A2A1E', head: 'crown', headColor: '#E8B730', outfit: 'robe', top: '#7B2335', bottom: '#7B2335', trim: '#E8B730', beard: 'short'})},
  {id: 'soldier', name: 'Soldier', role: 'A soldier in uniform', look: look({body: 'man', skin: '#C89067', hair: 'short', head: 'helmet', headColor: '#56633E', outfit: 'uniform', top: '#6B7A4C', bottom: '#5A6840', trim: '#3B2F22'})},
  {id: 'leader', name: 'Leader', role: 'A politician in a suit', look: look({body: 'oldman', skin: '#D2A07A', hair: 'side', hairColor: '#8E8A85', outfit: 'suit', top: '#1F2A44', bottom: '#1F2A44', trim: '#2F6FD0', wrinkles: true})},
  {id: 'philosopher', name: 'Philosopher', role: 'An ancient thinker in a toga', look: look({body: 'oldman', skin: '#D7A982', hair: 'curly', hairColor: '#E9E6E0', head: 'laurel', headColor: '#6E9B4A', outfit: 'toga', top: '#F2EEE4', bottom: '#F2EEE4', trim: '#B28B3C', beard: 'long', wrinkles: true})},
  {id: 'banker', name: 'Banker', role: 'A banker in a top hat', look: look({body: 'man', skin: '#E0B08A', hair: 'side', hairColor: '#3A2E26', head: 'tophat', headColor: '#1E1E24', outfit: 'suit', top: '#2B2B33', bottom: '#2B2B33', trim: '#8E1F2F', mustache: true})},
  {id: 'scientist', name: 'Scientist', role: 'A scientist in a lab coat', look: look({body: 'man', skin: '#E2B48E', hair: 'curly', hairColor: '#D9D6D0', outfit: 'coat', top: '#F4F6F8', bottom: '#3A4250', trim: '#2F6FD0', glasses: true, mustache: true})},
];

export const DEFAULT_LOOK = PRESETS[6].look;

export const GENRES: {id: Genre; name: string; native: string; vertical: boolean; look: 'flat' | 'marker'}[] = [
  {id: 'drama', name: 'Family drama', native: 'পারিবারিক গল্প', vertical: true, look: 'flat'},
  {id: 'horror', name: 'Horror', native: 'ভৌতিক গল্প', vertical: false, look: 'flat'},
  {id: 'mystery', name: 'Mystery', native: 'রহস্য', vertical: false, look: 'flat'},
  {id: 'comedy', name: 'Comedy', native: 'হাসির গল্প', vertical: true, look: 'flat'},
  {id: 'history', name: 'History', native: 'ইতিহাস', vertical: true, look: 'marker'},
  {id: 'war', name: 'War', native: 'যুদ্ধ', vertical: false, look: 'marker'},
  {id: 'politics', name: 'Politics', native: 'রাজনীতি', vertical: false, look: 'marker'},
  {id: 'economy', name: 'Economy', native: 'অর্থনীতি', vertical: false, look: 'marker'},
  {id: 'philosophy', name: 'Philosophy', native: 'দর্শন', vertical: true, look: 'marker'},
  {id: 'science', name: 'Science', native: 'বিজ্ঞান', vertical: true, look: 'marker'},
  {id: 'biography', name: 'Biography', native: 'জীবনী', vertical: false, look: 'marker'},
];

/** The built-in music loop (scripts/music.py) that suits each kind of story. */
const GENRE_MUSIC: Partial<Record<Genre, string>> = {drama: 'tender-piano', biography: 'tender-piano', horror: 'dread-drone', mystery: 'dread-drone',
  comedy: 'bright-steps', philosophy: 'calm-pads', science: 'calm-pads'};
export const genreMusic = (genre: Genre) => `library/music/builtin-${GENRE_MUSIC[genre] ?? 'pulse-documentary'}.wav`;

export const DEFAULT_STORY: StoryStyle = {look: 'flat', genre: 'drama', captions: 'box', grain: true, series: '', accent: '#F5B82E'};

export const storyOf = (project: {story?: Partial<StoryStyle>}): StoryStyle => ({...DEFAULT_STORY, ...(project.story ?? {})});

export const castMember = (id: string, presetId: string, overrides: Partial<CastMember> = {}): CastMember => {
  const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[6];
  return {id, name: preset.name, role: preset.role, voice: '', look: {...preset.look}, ...overrides};
};

/** Fill missing look fields (older files, AI output). */
export const fixLook = (raw: Partial<PuppetLook> | undefined): PuppetLook => {
  const base = DEFAULT_LOOK;
  const pick = <K extends keyof PuppetLook>(key: K, allowed: readonly string[]) =>
    (allowed.includes(String(raw?.[key])) ? raw![key] : base[key]) as PuppetLook[K];
  const color = (key: 'skin' | 'hairColor' | 'headColor' | 'top' | 'bottom' | 'trim') =>
    /^#[0-9a-f]{6}$/i.test(String(raw?.[key] ?? '')) ? String(raw![key]) : base[key];
  return {
    body: pick('body', ['man', 'woman', 'boy', 'girl', 'oldman', 'oldwoman']),
    skin: color('skin'),
    hair: pick('hair', ['short', 'side', 'spiky', 'curly', 'long', 'bun', 'braid', 'bald', 'none']),
    hairColor: color('hairColor'),
    head: pick('head', ['none', 'tupi', 'hijab', 'scarf', 'ghomta', 'cap', 'turban', 'helmet', 'crown', 'tophat', 'beret', 'laurel']),
    headColor: color('headColor'),
    outfit: pick('outfit', ['shirt', 'tshirt', 'panjabi', 'lungi', 'saree', 'salwar', 'suit', 'uniform', 'robe', 'dress', 'toga', 'vest', 'coat']),
    top: color('top'),
    bottom: color('bottom'),
    trim: color('trim'),
    pattern: pick('pattern', ['none', 'check', 'dots', 'stripes', 'flowers']),
    beard: pick('beard', ['none', 'stubble', 'short', 'long']),
    mustache: Boolean(raw?.mustache),
    glasses: Boolean(raw?.glasses),
    wrinkles: Boolean(raw?.wrinkles),
  };
};

/** Option lists for each look field, for the cast editor and the AI. */
export const LOOK_CHOICES: Record<'body' | 'hair' | 'head' | 'outfit' | 'pattern' | 'beard', string[]> = {
  body: ['man', 'woman', 'boy', 'girl', 'oldman', 'oldwoman'],
  hair: ['short', 'side', 'spiky', 'curly', 'long', 'bun', 'braid', 'bald', 'none'],
  head: ['none', 'tupi', 'hijab', 'scarf', 'ghomta', 'cap', 'turban', 'helmet', 'crown', 'tophat', 'beret', 'laurel'],
  outfit: ['shirt', 'tshirt', 'panjabi', 'lungi', 'saree', 'salwar', 'suit', 'uniform', 'robe', 'dress', 'toga', 'vest', 'coat'],
  pattern: ['none', 'check', 'dots', 'stripes', 'flowers'],
  beard: ['none', 'stubble', 'short', 'long'],
};

export const SKIN_TONES = ['#E8BE98', '#D9A57E', '#C98E64', '#B87D55', '#A06A45', '#86553A', '#6B4330'];

/** Beats: visual events pinned to narration words (drawn by beats.tsx). */
export const BEAT_KINDS: {value: string; label: string}[] = [
  {value: 'pill', label: 'Label'}, {value: 'gold', label: 'Gold label (important)'}, {value: 'danger', label: 'Red tag (danger, enemy, death)'},
  {value: 'star', label: 'Stars (text = how many; the dead, heroes)'}, {value: 'cross', label: 'Red cross (no position = strikes the beat before)'},
  {value: 'question', label: 'Question mark'}, {value: 'check', label: 'Tick'}, {value: 'heart', label: 'Heart'}, {value: 'hourglass', label: 'Hourglass (time running out)'},
  {value: 'scale', label: 'Scale (justice)'}, {value: 'document', label: 'Document / statement'}, {value: 'folder', label: 'Folder (orders, files)'},
  {value: 'ribbon', label: 'Mourning ribbon'}, {value: 'flag', label: 'Bangladesh flag'}, {value: 'target', label: 'Target (enemy marked)'},
  {value: 'tent', label: 'Tent / camp'}, {value: 'house', label: 'House'}, {value: 'money', label: 'Money'}, {value: 'clock', label: 'Clock'},
  {value: 'fire', label: 'Fire'}, {value: 'warning', label: 'Warning sign'}, {value: 'idea', label: 'Light bulb (idea)'}, {value: 'lock', label: 'Lock'},
  {value: 'rifle', label: 'Rifle'}, {value: 'crown', label: 'Crown (power)'}, {value: 'book', label: 'Book'}, {value: 'pin', label: 'Place pin'},
  {value: 'truck', label: 'Army truck (headlights)'}, {value: 'digger', label: 'Excavator (road work)'}, {value: 'barrier', label: 'Road barrier'},
  {value: 'big', label: 'Word slam (text, | then a small line)'}, {value: 'count', label: 'Counter (a number in the text counts up)'},
  {value: 'poll', label: 'Poll: Question | Option A | Option B'}, {value: 'quiz', label: 'Quiz: Question | option | *right option | option'},
  {value: 'think', label: 'Think: a question with a 3-2-1 countdown'}, {value: 'comment', label: 'Comment box that types the text'},
  {value: 'raise', label: 'Flag hoisted up a pole (x, y = top of the pole; text = caption)'},
  {value: 'candles', label: 'Memorial candles (text = how many, plus optional words)'},
  {value: 'follow', label: 'Follow button tapped (text = series or channel name)'},
];
