// Picking a voice for each cast member: by language, gender and age, different from the others where possible.
// Measured pitch of the Bangladeshi voices (median, same line): Dhaka 237 Hz, Meghna (10) 210, Madhumati (3) 201,
// Jamuna (2) 192, Teesta (1) 182, Karnaphuli (5) 179, Padma (6) 179, Surma (8) 178, Rupsha (0) 175: all female.
// Male Bengali characters therefore use the Indic Parler male voices when they are installed.
import type {CastMember, Language} from '../project/types.ts';

const isFemale = (m: CastMember) => ['woman', 'girl', 'oldwoman'].includes(m.look.body);
const age = (m: CastMember) => (m.look.body === 'boy' || m.look.body === 'girl' ? 'kid' : m.look.body.startsWith('old') ? 'old' : 'adult');

/** Candidates in order of preference, per language, gender and age. */
const POOLS: Record<Language, Record<'male' | 'female', Record<'kid' | 'adult' | 'old', string[]>>> = {
  en: {
    male: {kid: ['am_puck', 'am_echo'], adult: ['am_fenrir', 'am_michael', 'am_eric', 'am_liam', 'am_onyx'], old: ['bm_george', 'bm_lewis', 'am_adam']},
    female: {kid: ['af_sky', 'af_nova'], adult: ['af_heart', 'af_bella', 'af_nicole', 'af_sarah', 'bf_isabella'], old: ['bf_emma', 'bf_alice', 'af_kore']},
  },
  bn: {
    male: {kid: ['indic:bn:Arnav', 'indic:bn:Arjun'], adult: ['indic:bn:Arjun', 'indic:bn:Tapan', 'indic:bn:Arnav'], old: ['indic:bn:Tapan', 'indic:bn:Arjun']},
    female: {kid: ['bd:bn:Dhaka', 'piper:bn:10'], adult: ['piper:bn:10', 'piper:bn:3', 'piper:bn:2', 'piper:bn:5', 'bd:bn:Dhaka'], old: ['piper:bn:0', 'piper:bn:8', 'piper:bn:6']},
  },
  hi: {
    male: {kid: ['hm_psi', 'indic:hi:Aman'], adult: ['indic:hi:Rohit', 'indic:hi:Aman', 'hm_omega'], old: ['hm_omega', 'indic:hi:Rohit']},
    female: {kid: ['hf_beta', 'indic:hi:Divya'], adult: ['indic:hi:Divya', 'indic:hi:Rani', 'hf_alpha'], old: ['indic:hi:Rani', 'hf_alpha']},
  },
};

/** Fallbacks when the Indic voices are not installed: Bangladeshi voices for men too (they are all female-pitched). */
const NO_INDIC: Partial<Record<Language, string[]>> = {bn: ['piper:bn:0', 'piper:bn:8', 'piper:bn:6', 'piper:bn:1'], hi: ['hm_omega', 'hm_psi', 'hf_alpha', 'hf_beta']};

export const voiceForCast = (m: CastMember, lang: Language, index: number, all: CastMember[], indic = true): string => {
  const pool = POOLS[lang][isFemale(m) ? 'female' : 'male'][age(m)].filter((v) => indic || !v.startsWith('indic:'));
  const candidates = pool.length ? pool : NO_INDIC[lang] ?? POOLS.en.male.adult;
  const taken = new Set(all.slice(0, index).map((c) => c.voice).filter(Boolean));
  return candidates.find((v) => !taken.has(v)) ?? candidates[index % candidates.length];
};
