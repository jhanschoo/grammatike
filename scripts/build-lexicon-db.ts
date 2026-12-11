/**
 * Reproducible ETL Pipeline for Grammatikē Open-Corpus SQLite Lexicon (`data/lexicon.sqlite`).
 *
 * Ingests four cleanly licensed open philological corpora (zero SBLGNT running text):
 *  1. Middle Liddell TEI XML (Perseus Digital Library, CC BY-SA 3.0 US) — Classical glosses & cues
 *  2. Perseus Morpheus Greek stemlib + irreg (Perseus Digital Library, CC BY-SA 3.0 US) — stem classes, verb tense stems, compound links, compact irregulars
 *  3. MorphGNT morphological-lexicon `lexemes.yaml` (CC BY-SA / MIT) — Koine/NT lexical metadata & paradigm categories
 *  4. Abbott-Smith Manual Greek Lexicon TEI XML (Public Domain / CC0) — Hellenistic/NT Koine glosses & NT occurrence frequencies
 *
 * Enforces combining vowel-length diacritics (U+0304 / U+0306, never precomposed ᾱ/ᾰ/ῑ/ῐ/ῡ/ῠ).
 * Run with: `npx tsx scripts/build-lexicon-db.ts`
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DatabaseSync } from 'node:sqlite';
import {
  betaCodeToUnicode,
  stripDiacritics,
  stripQuantityMarks,
  toCombiningVowelLengths,
} from '../src/engine/greekUnicode.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const CACHE_DIR = path.join(ROOT_DIR, '.cache', 'open-corpus');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const DB_PATH = path.join(DATA_DIR, 'lexicon.sqlite');

const HDRS = { 'User-Agent': 'grammatike-open-corpus-etl/1.0' };

const SOURCES = {
  middleLiddell: 'https://raw.githubusercontent.com/blinskey/middle-liddell/master/Perseus_text_1999.04.0058.xml',
  morphGntLexemes: 'https://raw.githubusercontent.com/morphgnt/morphological-lexicon/master/lexemes.yaml',
  abbottSmith: 'https://raw.githubusercontent.com/translatable-exegetical-tools/Abbott-Smith/master/abbott-smith.tei.xml',
  morpheusBase: 'https://raw.githubusercontent.com/PerseusDL/morpheus/master/stemlib/Greek/stemsrc/',
  morpheusNomFiles: [
    'nom01', 'nom02', 'nom03', 'nom04', 'nom05', 'nom06', 'nom07',
    'nom.algo1', 'nom28.plato', 'nom25.thuc', 'nom26.dem', 'nom27.xen', 'nom09.homer',
    'lsj.nom',
  ],
  morpheusVerbFiles: ['vbs.simp.ml', 'vbs.simp.02.new', 'lsj.vbs'],
  morpheusCompoundFiles: ['vbs.cmp.ml', 'vbs.cmp.lsj'],
  morpheusIrregFiles: ['nom.irreg', 'vbs.irreg'],
};

async function fetchCached(url: string, cacheName: string): Promise<string> {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const cacheFile = path.join(CACHE_DIR, cacheName);
  if (fs.existsSync(cacheFile) && fs.statSync(cacheFile).size > 0) {
    return fs.readFileSync(cacheFile, 'utf8');
  }
  const res = await fetch(url, { headers: HDRS });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
  }
  const text = await res.text();
  fs.writeFileSync(cacheFile, text, 'utf8');
  return text;
}

/** Convert Perseus/Morpheus Beta Code (may contain digits like `a)gaqo/s1`, trailing `*`, or internal hyphens `a)-bat`) to Unicode. */
function morpheusBetaToGreek(raw: string): { display: string; macronized: string; bare: string } {
  // Strip trailing homonym disambiguator digits (e.g. du/w2 -> du/w), trailing asterisk markers (`e)/rgw*`), and internal Morpheus morpheme hyphens
  const cleaned = raw.replace(/\d+$/, '').replace(/\*+$/, '').replace(/-/g, '').trim();
  const uni = betaCodeToUnicode(cleaned);
  const display = stripQuantityMarks(uni);
  const macronized = toCombiningVowelLengths(uni);
  const bare = stripDiacritics(display).replace(/[^α-ω]/g, '');
  return { display, macronized, bare };
}

function makeLemmaId(pos: string, bare: string, disambig = ''): string {
  const translitMap: Record<string, string> = {
    α: 'a', β: 'b', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'h', θ: 'th',
    ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'x', ο: 'o', π: 'p',
    ρ: 'r', σ: 's', τ: 't', υ: 'u', φ: 'ph', χ: 'ch', ψ: 'ps', ω: 'w',
  };
  let ascii = '';
  for (const ch of bare) {
    if (translitMap[ch]) ascii += translitMap[ch];
    else if (/[a-z0-9]/.test(ch)) ascii += ch;
  }
  const key = `${pos}:${bare}:${disambig}`;
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  const slug = (ascii.slice(0, 32) || 'grc').replace(/[^a-z0-9]/g, '');
  return `oc_${pos.slice(0, 3)}_${slug}_${hex}`;
}

function toBetaSearchKey(bareGreek: string): string {
  const map: Record<string, string> = {
    α: 'a', β: 'b', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'h', θ: 'q',
    ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'c', ο: 'o', π: 'p',
    ρ: 'r', σ: 's', τ: 't', υ: 'u', φ: 'f', χ: 'x', ψ: 'y', ω: 'w',
  };
  let out = '';
  for (const ch of bareGreek) {
    if (map[ch]) out += map[ch];
  }
  return out;
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/\s+/g, ' ')
    .trim();
}

function stripXmlTags(s: string): string {
  return decodeXmlEntities(s.replace(/<[^>]+>/g, ' '));
}

// ============================================================================
// Data Structures for Merging All 4 Corpora
// ============================================================================

interface NominalSpec {
  stem: string; // accent-stripped Greek stem (preserving breathings)
  bareStem: string;
  declensionTemplate: string;
  gender: string;
  genitive: string;
  accentProfile: string;
  isTwoEnding: number;
  isContract: number;
  dialectNotes: string;
}

interface VerbStemSpec {
  slot: number; // 1=Pres, 2=Fut, 3=Aor, 4=PerfAct, 5=PerfMP, 6=AorPass
  stemForm: string;
  bareStem: string;
  stemClass: string;
  isDeponent: number;
  isContract: number;
  isAthematic: number;
  preverb: string;
  simplexBare: string;
  dialectTag: string;
  source: string;
}

interface MergedLemma {
  headword: string;
  macronizedHeadword?: string;
  bareHeadword: string;
  partOfSpeech: 'noun' | 'adjective' | 'pronoun' | 'verb' | 'participle' | 'indeclinable';
  subPosLabel?: string;
  semanticTag?: string;
  glossClassical?: string;
  glossKoine?: string;
  inflectionClass?: string;
  dialectScope: string;
  attestation: 'attic-prose' | 'poetic-only' | 'epic-only' | 'ionic' | 'koine-only' | 'rare';
  sources: Set<string>;
  occurrencesNT: number;
  isMiddleLiddell: boolean;
  fullCitation?: string;
  mounceMorphcat?: string;
  nominalSpecs: NominalSpec[];
  verbStems: VerbStemSpec[];
  morpheusClasses: Set<string>;
  isIndeclinableHint: boolean;
}

interface IrregularRow {
  bareForm: string;
  accentedForm: string;
  lemmaBare: string;
  pos: string;
  morphLabel: string;
  morphFeaturesJson: string;
  dialect: string;
  source: string;
}

const lemmaMap = new Map<string, MergedLemma>();

function getOrCreateLemma(
  bare: string,
  headword: string,
  pos: MergedLemma['partOfSpeech'],
): MergedLemma {
  // Primary key by bare + coarse POS bucket (so noun vs verb homographs stay separate, while noun/adj merge only if same bucket)
  const bucket = pos === 'verb' ? 'verb' : pos === 'indeclinable' ? 'indecl' : 'nom';
  const key = `${bucket}:${bare}`;
  let entry = lemmaMap.get(key);
  if (!entry) {
    entry = {
      headword: stripQuantityMarks(headword),
      bareHeadword: bare,
      partOfSpeech: pos,
      dialectScope: 'Attic / Classical',
      attestation: 'attic-prose',
      sources: new Set(),
      occurrencesNT: 0,
      isMiddleLiddell: false,
      nominalSpecs: [],
      verbStems: [],
      morpheusClasses: new Set(),
      isIndeclinableHint: pos === 'indeclinable',
    };
    lemmaMap.set(key, entry);
  } else {
    // Prefer accented headword over unaccented, and prefer specific POS over fallback
    if (entry.partOfSpeech === 'noun' && (pos === 'adjective' || pos === 'pronoun')) {
      entry.partOfSpeech = pos;
    }
    if (headword && !/[άέήίόύώᾶῆῖῦῶὰὲὴὶὸὺὼ]/.test(entry.headword) && /[άέήίόύώᾶῆῖῦῶ]/.test(headword)) {
      entry.headword = stripQuantityMarks(headword);
    }
  }
  return entry;
}

function findExistingByBare(bare: string, preferredBucket?: 'verb' | 'nom' | 'indecl'): MergedLemma | undefined {
  if (preferredBucket) {
    const exact = lemmaMap.get(`${preferredBucket}:${bare}`);
    if (exact) return exact;
  }
  return lemmaMap.get(`nom:${bare}`) ?? lemmaMap.get(`verb:${bare}`) ?? lemmaMap.get(`indecl:${bare}`);
}

// ============================================================================
// 1. Parse Middle Liddell TEI XML (Admitting 100% of Lexical Entries)
// ============================================================================

function convertXmlBetaToGreekText(xmlFragment: string): string {
  // Convert <foreign lang="greek">...</foreign> and <ref ... lang="greek">...</ref> from Beta Code to Unicode Greek
  // NOTE: Do NOT split on `(` or `)` because Beta Code uses `)` / `(` for smooth/rough breathings!
  const replaced = xmlFragment.replace(
    /<(?:foreign|ref)\b[^>]*lang="greek"[^>]*>([\s\S]*?)<\/(?:foreign|ref)>/gi,
    (_, inner: string) => {
      const clean = inner.replace(/<[^>]+>/g, '').trim();
      if (!clean) return '';
      return clean
        .split(/(\s+|[,.;:]+)/)
        .map((tok) => {
          if (!tok || /^(\s+|[,.;:]+)$/.test(tok)) return tok;
          // Preserve English abbreviations / Roman numerals (I, II, etc.)
          if (/^(?:[IVX]+|cf|see|Dim|Lat|Att|Dor|Ion|Ep|Hom|Plat|Ar|Eur|Soph|Aesch|Thuc|Xen|Dem|Hdt|Anth|LXX|NT)$/i.test(tok)) {
            return tok;
          }
          if (/[a-zA-Z]/.test(tok)) {
            return stripQuantityMarks(betaCodeToUnicode(tok.replace(/\d+$/, '')));
          }
          return tok;
        })
        .join('');
    },
  );
  return stripXmlTags(replaced)
    .replace(/\s+([,.;:)])/g, '$1')
    .replace(/\(\s+/g, '(')
    .replace(/^[,;:\s]+|[,;:\s]+$/g, '');
}

function inferPosFromHeadword(
  headword: string,
  rawBody: string,
): { pos: MergedLemma['partOfSpeech']; subPosLabel?: string } {
  const bare = stripDiacritics(headword);
  const headSlice = rawBody.slice(0, 260);
  if (/\b(?:Interj\.|interj\.|exclam\.)/.test(headSlice)) {
    return { pos: 'indeclinable', subPosLabel: 'Interjection' };
  }
  if (/\b(?:Conj\.|conj\.)/.test(headSlice)) {
    return { pos: 'indeclinable', subPosLabel: 'Conjunction' };
  }
  if (/\b(?:Prep\.|prep\.)/.test(headSlice)) {
    return { pos: 'indeclinable', subPosLabel: 'Preposition' };
  }
  if (/\b(?:Partic\.|partic\.|enclit\.)/.test(headSlice)) {
    return { pos: 'indeclinable', subPosLabel: 'Particle' };
  }
  if (/\b(?:Adv\.|adv\.)/.test(headSlice)) {
    return { pos: 'indeclinable', subPosLabel: 'Adverb' };
  }
  if (/\bindecl\.?\b/i.test(headSlice)) {
    return { pos: 'indeclinable', subPosLabel: 'Indeclinable' };
  }
  if (/\b(?:Pron\.|pron\.)/.test(headSlice)) {
    return { pos: 'pronoun', subPosLabel: 'Pronoun' };
  }
  if (/(ω|ομαι|αμαι|εμαι|υμαι|μι)$/.test(bare) && !/(ωσ|ων)$/.test(bare)) {
    // Exclude feminine nouns in -ώ (-οῦς) like πειθώ, ἠχώ if article ἡ or f. appears right in form
    if (
      /\b(?:ἡ|h\(|f\.)\b/.test(rawBody.slice(0, 160)) &&
      bare.endsWith('ω') &&
      !bare.endsWith('εω') &&
      !bare.endsWith('αω') &&
      !bare.endsWith('οω')
    ) {
      return { pos: 'noun' };
    }
    return { pos: 'verb' };
  }
  if (bare.endsWith('ωσ') && /\badv\b/i.test(headSlice)) {
    return { pos: 'indeclinable', subPosLabel: 'Adverb' };
  }
  return { pos: 'noun' };
}

function extractMiddleLiddellGloss(entryXml: string): string {
  const trMatches: string[] = [];
  const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/g;
  let m: RegExpExecArray | null;
  while ((m = trRegex.exec(entryXml)) !== null && trMatches.length < 4) {
    const text = convertXmlBetaToGreekText(m[1]);
    if (text && text.length >= 2) {
      trMatches.push(text);
    }
  }
  if (trMatches.length > 0) {
    const joined = trMatches.join('; ');
    return joined.length > 180 ? joined.slice(0, 177).replace(/[\s,;]+$/, '') + '…' : joined;
  }
  // Fallback 1: first <sense> text converted cleanly
  const senseMatch = entryXml.match(/<sense\b[^>]*>([\s\S]*?)<\/sense>/);
  if (senseMatch) {
    const text = convertXmlBetaToGreekText(senseMatch[1]);
    if (text.length >= 2) {
      return text.length > 160 ? text.slice(0, 157).replace(/[\s,;]+$/, '') + '…' : text;
    }
  }
  // Fallback 2: <etym> cross-reference / diminutive / variant (e.g. `= ἀγαπητῶς`, `Dim. of ἀδελφός`, `see ἄγγος`)
  const etymMatch = entryXml.match(/<etym\b[^>]*>([\s\S]*?)<\/etym>/);
  if (etymMatch) {
    const text = convertXmlBetaToGreekText(etymMatch[1]);
    if (text.length >= 1) {
      const prefixed = /^[=]|^(?:see|cf|dim|contr|poet|ion|dor|ep|att|fem|neut|masc|pl|gen|dat|acc|aor|fut|perf|pass|mid|v\.l\.|for|from)\b/i.test(text)
        ? text
        : `see ${text}`;
      return prefixed.length > 160 ? prefixed.slice(0, 157).replace(/[\s,;]+$/, '') + '…' : prefixed;
    }
  }
  // Fallback 3: any remaining entry body after removing <form>
  const bodyNoForm = entryXml.replace(/<form\b[^>]*>[\s\S]*?<\/form>/gi, '');
  const fallback = convertXmlBetaToGreekText(bodyNoForm);
  if (fallback.length >= 1) {
    return fallback.length > 160 ? fallback.slice(0, 157).replace(/[\s,;]+$/, '') + '…' : fallback;
  }
  return 'Middle Liddell lexicon entry';
}

function parseMiddleLiddell(xml: string): number {
  let count = 0;
  const entryRegex = /<entry\b[^>]*key="([^"]+)"[^>]*>([\s\S]*?)<\/entry>/g;
  let m: RegExpExecArray | null;
  while ((m = entryRegex.exec(xml)) !== null) {
    const keyRaw = m[1];
    const body = m[2];
    const orthMatch = body.match(/<orth\b[^>]*>([\s\S]*?)<\/orth>/);
    const betaHead = (orthMatch ? stripXmlTags(orthMatch[1]) : keyRaw).trim();
    if (!betaHead || betaHead.length > 70) continue;

    const isPrefix = betaHead.endsWith('-') && !betaHead.startsWith('-');
    const isSuffix = betaHead.startsWith('-') && !betaHead.endsWith('-');
    const isAffix = isPrefix || isSuffix;

    const converted = morpheusBetaToGreek(betaHead);
    if (!converted.bare || converted.bare.length < 1) continue;

    // Preserve affix hyphen on display headword (e.g., `ἀνα-`, `-δε`)
    const display = isPrefix
      ? `${converted.display}-`
      : isSuffix
        ? `-${converted.display}`
        : converted.display;
    const macronized = converted.macronized;
    const bare = converted.bare;

    const gloss = extractMiddleLiddellGloss(body);
    const inferred = isAffix
      ? {
          pos: 'indeclinable' as const,
          subPosLabel: isPrefix ? 'Prefix / Combining Form' : 'Enclitic / Suffix Particle',
        }
      : inferPosFromHeadword(display, body);

    const entry = isAffix
      ? (() => {
          const affixKey = `affix:${display}`;
          let existingAffix = lemmaMap.get(affixKey);
          if (!existingAffix) {
            existingAffix = {
              headword: display,
              bareHeadword: bare,
              partOfSpeech: 'indeclinable',
              subPosLabel: inferred.subPosLabel,
              dialectScope: 'Attic / Classical',
              attestation: 'attic-prose',
              sources: new Set(),
              occurrencesNT: 0,
              isMiddleLiddell: true,
              nominalSpecs: [],
              verbStems: [],
              morpheusClasses: new Set(),
              isIndeclinableHint: true,
            };
            lemmaMap.set(affixKey, existingAffix);
          }
          return existingAffix;
        })()
      : getOrCreateLemma(bare, display, inferred.pos);
    entry.isMiddleLiddell = true;
    entry.sources.add('ml');
    if (inferred.subPosLabel && !entry.subPosLabel) {
      entry.subPosLabel = inferred.subPosLabel;
    }
    if (macronized !== converted.display && !entry.macronizedHeadword && !isAffix) {
      entry.macronizedHeadword = macronized;
    }
    if (!entry.glossClassical && gloss) {
      entry.glossClassical = toCombiningVowelLengths(gloss);
    }

    // Detect poetic/epic usage hints
    const headSnippet = body.slice(0, 260);
    if (/<usg\b[^>]*>(?:Hom\.|Il\.|Od\.|Ep\.)<\/usg>/.test(headSnippet) && !/<usg\b[^>]*>(?:Att\.|Plat\.|Thuc\.|Xen\.|Dem\.)<\/usg>/.test(body)) {
      entry.attestation = 'epic-only';
      entry.dialectScope = 'Epic / Poetic';
    } else if (/<usg\b[^>]*>(?:Poet\.|Trag\.|Aesch\.|Soph\.|Eur\.|Pind\.)<\/usg>/.test(headSnippet) && !/<usg\b[^>]*>(?:Att\.|Plat\.|Thuc\.|Xen\.|Dem\.)<\/usg>/.test(body)) {
      entry.attestation = 'poetic-only';
      entry.dialectScope = 'Poetic / Tragic';
    }

    count++;
  }
  return count;
}

// ============================================================================
// 2. Parse MorphGNT `lexemes.yaml` (CC BY-SA / MIT — zero SBLGNT text!)
// ============================================================================

function mapMorphGntPos(
  posCode: string,
  dodsonPos: string,
  mounceMorphcat: string,
  fullCitation: string,
): { pos: MergedLemma['partOfSpeech']; subPosLabel?: string; isIndeclinable: boolean } {
  const p = posCode.trim().toUpperCase();
  const primary = p.split('/')[0];

  if (primary === 'V' || p === 'X/V') {
    return { pos: 'verb', isIndeclinable: false };
  }
  if (p.includes('ADV') || primary === 'D') {
    return { pos: 'indeclinable', subPosLabel: 'Adverb', isIndeclinable: true };
  }
  if (primary === 'P') {
    return { pos: 'indeclinable', subPosLabel: 'Preposition', isIndeclinable: true };
  }
  if (primary === 'C') {
    return { pos: 'indeclinable', subPosLabel: 'Conjunction', isIndeclinable: true };
  }
  if (primary === 'X') {
    const isInj = p.includes('INJ') || p.includes('HEB') || p.includes('ARAM');
    return {
      pos: 'indeclinable',
      subPosLabel: isInj ? 'Interjection / Exclamation' : 'Particle',
      isIndeclinable: true,
    };
  }
  if (primary === 'RA') {
    return { pos: 'pronoun', subPosLabel: 'Definite Article', isIndeclinable: false };
  }
  if (primary === 'RD') {
    return { pos: 'pronoun', subPosLabel: 'Demonstrative Pronoun', isIndeclinable: false };
  }
  if (primary === 'RI') {
    return { pos: 'pronoun', subPosLabel: 'Interrogative / Indefinite Pronoun', isIndeclinable: false };
  }
  if (primary === 'RP' || primary === 'RP1' || primary === 'RP2') {
    return { pos: 'pronoun', subPosLabel: 'Personal Pronoun', isIndeclinable: false };
  }
  if (primary === 'RR') {
    return { pos: 'pronoun', subPosLabel: 'Relative Pronoun', isIndeclinable: false };
  }
  if (primary === 'A') {
    return { pos: 'adjective', isIndeclinable: false };
  }
  if (primary === 'N') {
    const isIndecl =
      p === 'N/HEB' ||
      p === 'N/ARAM' ||
      mounceMorphcat === 'n-3g(2)' ||
      (dodsonPos === 'N-PRI' && !fullCitation.includes(','));
    if (isIndecl) {
      return {
        pos: 'indeclinable',
        subPosLabel: dodsonPos === 'N-PRI' ? 'Proper Noun (Indeclinable)' : 'Indeclinable Noun / Loanword',
        isIndeclinable: true,
      };
    }
    return { pos: 'noun', isIndeclinable: false };
  }
  if (dodsonPos.startsWith('P-') || dodsonPos.startsWith('R-') || dodsonPos.startsWith('D-')) {
    return { pos: 'pronoun', subPosLabel: 'Pronoun', isIndeclinable: false };
  }
  return { pos: 'indeclinable', subPosLabel: 'Indeclinable', isIndeclinable: true };
}

function normalizeMorphGntHeadword(rawHead: string): { display: string; bare: string } {
  // Handle homograph disambiguators like `μήν/N`, `μήν/X` and movable `(ν)`/`(ς)` like `οὕτω(ς)`, `ἔξεστι(ν)`
  const noSlash = rawHead.replace(/\/[A-Za-z0-9-]+$/, '').trim();
  const display = toCombiningVowelLengths(stripQuantityMarks(noSlash));
  // For `οὕτω(ς)`, standard dictionary bare key is `ουτωσ`; for movable `(ν)` or `(ς)` after `ι`, strip parenthetical so it merges with `εἴκοσι`, `ἔξεστι`, `μέχρι`, `πέρυσι`
  const canonicalForBare = noSlash === 'οὕτω(ς)' ? 'οὕτως' : noSlash.replace(/\([νς]\)/g, '');
  const bare = stripDiacritics(canonicalForBare).replace(/[^α-ω]/g, '');
  return { display, bare };
}

function parseMorphGntLexemes(yamlText: string): number {
  let count = 0;
  let currentHead = '';
  let fields: Record<string, string> = {};

  const flush = () => {
    if (!currentHead) return;
    const { display, bare } = normalizeMorphGntHeadword(currentHead);
    if (!bare) return;

    const fullCitation = (fields['full-citation-form'] || '').trim();
    const mounceMorphcat = (fields['mounce-morphcat'] || '').trim();
    const mapped = mapMorphGntPos(
      fields['pos'] || '',
      fields['dodson-pos'] || '',
      mounceMorphcat,
      fullCitation,
    );
    const gloss = (fields['gloss'] || '').trim();

    const entry = getOrCreateLemma(bare, display, mapped.pos);
    entry.sources.add('morphgnt');
    if (mapped.subPosLabel && !entry.subPosLabel) {
      entry.subPosLabel = mapped.subPosLabel;
    }
    if (gloss && !entry.glossKoine) {
      entry.glossKoine = toCombiningVowelLengths(gloss);
    }
    if (fullCitation) entry.fullCitation = toCombiningVowelLengths(fullCitation);
    if (mounceMorphcat) entry.mounceMorphcat = mounceMorphcat;
    if (!entry.isMiddleLiddell) {
      entry.dialectScope = 'Koine / NT';
      entry.attestation = 'koine-only';
    } else {
      entry.dialectScope = 'Classical / Koine';
    }

    if (mapped.isIndeclinable) {
      entry.isIndeclinableHint = true;
    }

    // Derive nominal spec from full-citation-form when Morpheus doesn't provide one later
    if ((mapped.pos === 'noun' || mapped.pos === 'adjective') && !entry.isIndeclinableHint && fullCitation) {
      const derived = deriveNominalSpecFromCitation(display, bare, mapped.pos, fullCitation, mounceMorphcat);
      if (derived && entry.nominalSpecs.length === 0) {
        entry.nominalSpecs.push(derived);
      }
    }

    count++;
  };

  for (const rawLine of yamlText.split('\n')) {
    if (!rawLine.trim() || rawLine.trim().startsWith('#')) continue;
    if (!rawLine.startsWith(' ') && rawLine.endsWith(':')) {
      flush();
      currentHead = rawLine.slice(0, -1).replace(/^['"]|['"]$/g, '').trim();
      fields = {};
    } else if (rawLine.startsWith('    ')) {
      const colonIdx = rawLine.indexOf(':');
      if (colonIdx > 0) {
        const k = rawLine.slice(0, colonIdx).trim();
        const v = rawLine.slice(colonIdx + 1).trim().replace(/^['"]|['"]$/g, '');
        fields[k] = v;
      }
    }
  }
  flush();
  return count;
}

function stripAccentKeepBreathing(s: string): string {
  return s.normalize('NFD').replace(/[\u0300\u0301\u0342]/g, '').normalize('NFC');
}

function inferAccentProfile(headword: string): string {
  const nfd = headword.normalize('NFD');
  const vowels = [...nfd.matchAll(/[αεηιουωΑΕΗΙΟΥΩ][\u0300-\u036f\u0342\u0345]*/g)];
  if (vowels.length === 0) return 'persistent-penult';
  // Collapse diphthongs
  const syls: string[] = [];
  for (let i = 0; i < vowels.length; i++) {
    const cur = vowels[i][0];
    const next = vowels[i + 1]?.[0];
    const pair = (cur[0] + (next?.[0] ?? '')).toLowerCase();
    if (
      next &&
      ['αι', 'ει', 'οι', 'υι', 'αυ', 'ευ', 'ου', 'ηυ'].includes(pair) &&
      !next.includes('\u0308') &&
      !/[\u0300\u0301\u0342\u0313\u0314\u0345]/.test(cur)
    ) {
      syls.push(cur + next);
      i++;
    } else {
      syls.push(cur);
    }
  }
  for (let i = 0; i < syls.length; i++) {
    if (/[\u0301\u0342\u0300]/.test(syls[i])) {
      const dist = syls.length - 1 - i;
      if (dist === 0) return 'persistent-ultima';
      if (dist === 1) return 'persistent-penult';
      return 'persistent-antepenult';
    }
  }
  return 'persistent-penult';
}

function deriveNominalSpecFromCitation(
  headword: string,
  bare: string,
  pos: 'noun' | 'adjective',
  citation: string,
  mounceCat: string,
): NominalSpec | null {
  const accentProfile = inferAccentProfile(headword);
  const unacc = stripAccentKeepBreathing(headword);
  const bareCit = stripDiacritics(citation);

  if (pos === 'adjective') {
    if (bare.endsWith('οσ')) {
      const stem = unacc.slice(0, -2);
      const twoEnding = /,\s*-?ον\b/.test(bareCit) && !/,\s*-?(η|α)\b/.test(bareCit);
      const pureAlpha = /[ειρ]$/.test(stripDiacritics(stem));
      return {
        stem,
        bareStem: stripDiacritics(stem),
        declensionTemplate: twoEnding ? 'adj_os_on' : pureAlpha ? 'adj_os_a_on' : 'adj_os_h_on',
        gender: 'Masc/Fem/Neut',
        genitive: `${stem}ου`,
        accentProfile,
        isTwoEnding: twoEnding ? 1 : 0,
        isContract: 0,
        dialectNotes: 'Koine / MorphGNT',
      };
    }
    if (bare.endsWith('ησ') && /,\s*-?εσ\b/.test(bareCit)) {
      const stem = unacc.slice(0, -2);
      return {
        stem,
        bareStem: stripDiacritics(stem),
        declensionTemplate: 'adj_hs_es',
        gender: 'Masc/Fem/Neut',
        genitive: `${stem}οῦς`,
        accentProfile,
        isTwoEnding: 1,
        isContract: 1,
        dialectNotes: 'Koine / MorphGNT',
      };
    }
    if (bare.endsWith('υσ') && bareCit.includes('εια')) {
      const stem = unacc.slice(0, -2);
      return {
        stem,
        bareStem: stripDiacritics(stem),
        declensionTemplate: 'adj_us_eia_u',
        gender: 'Masc/Fem/Neut',
        genitive: `${stem}έος`,
        accentProfile,
        isTwoEnding: 0,
        isContract: 0,
        dialectNotes: 'Koine / MorphGNT',
      };
    }
    if (bare.endsWith('ων') && /,\s*-?ον\b/.test(bareCit)) {
      const stem = unacc.slice(0, -2);
      return {
        stem,
        bareStem: stripDiacritics(stem),
        declensionTemplate: 'adj_wn_on',
        gender: 'Masc/Fem/Neut',
        genitive: `${stem}ονος`,
        accentProfile,
        isTwoEnding: 1,
        isContract: 0,
        dialectNotes: 'Koine / MorphGNT',
      };
    }
    return null;
  }

  // Nouns
  const gender = /\bἡ\b/.test(citation) ? 'Fem' : /\bτό\b/.test(citation) ? 'Neut' : /\bὁ\b/.test(citation) ? 'Masc' : '';
  if (bare.endsWith('οσ') && (bareCit.includes('ουσ') || gender === 'Neut')) {
    const stem = unacc.slice(0, -2);
    return {
      stem,
      bareStem: stripDiacritics(stem),
      declensionTemplate: 'decl3_os_eos',
      gender: 'Neut',
      genitive: `${stem}ους`,
      accentProfile,
      isTwoEnding: 0,
      isContract: 1,
      dialectNotes: 'Koine / MorphGNT',
    };
  }
  if (bare.endsWith('οσ') && (bareCit.includes('ου') || mounceCat.startsWith('n-2'))) {
    const stem = unacc.slice(0, -2);
    return {
      stem,
      bareStem: stripDiacritics(stem),
      declensionTemplate: 'decl2_os',
      gender: gender || 'Masc',
      genitive: `${stem}ου`,
      accentProfile,
      isTwoEnding: 0,
      isContract: 0,
      dialectNotes: 'Koine / MorphGNT',
    };
  }
  if (bare.endsWith('ον') && (bareCit.includes('ου') || gender === 'Neut')) {
    const stem = unacc.slice(0, -2);
    return {
      stem,
      bareStem: stripDiacritics(stem),
      declensionTemplate: 'decl2_on',
      gender: 'Neut',
      genitive: `${stem}ου`,
      accentProfile,
      isTwoEnding: 0,
      isContract: 0,
      dialectNotes: 'Koine / MorphGNT',
    };
  }
  if (bare.endsWith('η') && (bareCit.includes('ησ') || gender === 'Fem')) {
    const stem = unacc.slice(0, -1);
    return {
      stem,
      bareStem: stripDiacritics(stem),
      declensionTemplate: 'decl1_eta',
      gender: 'Fem',
      genitive: `${stem}ης`,
      accentProfile,
      isTwoEnding: 0,
      isContract: 0,
      dialectNotes: 'Koine / MorphGNT',
    };
  }
  if (bare.endsWith('α') && (bareCit.includes('ασ') || bareCit.includes('ησ') || gender === 'Fem')) {
    const stem = unacc.slice(0, -1);
    const pure = bareCit.includes('ασ') || /[ειρ]$/.test(stripDiacritics(stem));
    return {
      stem,
      bareStem: stripDiacritics(stem),
      declensionTemplate: pure ? 'decl1_alpha_pure' : 'decl1_alpha_impure',
      gender: 'Fem',
      genitive: pure ? `${stem}ας` : `${stem}ης`,
      accentProfile,
      isTwoEnding: 0,
      isContract: 0,
      dialectNotes: 'Koine / MorphGNT',
    };
  }
  if (bare.endsWith('ησ') && (bareCit.includes('ου') || gender === 'Masc')) {
    const stem = unacc.slice(0, -2);
    return {
      stem,
      bareStem: stripDiacritics(stem),
      declensionTemplate: 'decl1_masc_hs',
      gender: 'Masc',
      genitive: `${stem}ου`,
      accentProfile,
      isTwoEnding: 0,
      isContract: 0,
      dialectNotes: 'Koine / MorphGNT',
    };
  }
  if (bare.endsWith('ασ') && (bareCit.includes('ου') || (gender === 'Masc' && mounceCat.startsWith('n-1')))) {
    const stem = unacc.slice(0, -2);
    return {
      stem,
      bareStem: stripDiacritics(stem),
      declensionTemplate: 'decl1_masc_as',
      gender: 'Masc',
      genitive: `${stem}ου`,
      accentProfile,
      isTwoEnding: 0,
      isContract: 0,
      dialectNotes: 'Koine / MorphGNT',
    };
  }
  if (bare.endsWith('μα') && (bareCit.includes('ματοσ') || gender === 'Neut')) {
    const stem = unacc.slice(0, -2);
    return {
      stem,
      bareStem: stripDiacritics(stem),
      declensionTemplate: 'decl3_ma_matos',
      gender: 'Neut',
      genitive: `${stem}ματος`,
      accentProfile,
      isTwoEnding: 0,
      isContract: 0,
      dialectNotes: 'Koine / MorphGNT',
    };
  }
  if (bare.endsWith('ισ') && bareCit.includes('εωσ')) {
    const stem = unacc.slice(0, -2);
    return {
      stem,
      bareStem: stripDiacritics(stem),
      declensionTemplate: 'decl3_is_ews',
      gender: gender || 'Fem',
      genitive: `${stem}εως`,
      accentProfile,
      isTwoEnding: 0,
      isContract: 0,
      dialectNotes: 'Koine / MorphGNT',
    };
  }
  if (bare.endsWith('ισ') && bareCit.includes('ιδοσ')) {
    const stem = unacc.slice(0, -2);
    return {
      stem,
      bareStem: stripDiacritics(stem),
      declensionTemplate: 'decl3_is_idos',
      gender: gender || 'Fem',
      genitive: `${stem}ιδος`,
      accentProfile,
      isTwoEnding: 0,
      isContract: 0,
      dialectNotes: 'Koine / MorphGNT',
    };
  }
  if (bare.endsWith('ευσ') && bareCit.includes('εωσ')) {
    const stem = unacc.slice(0, -3);
    return {
      stem,
      bareStem: stripDiacritics(stem),
      declensionTemplate: 'decl3_eus_ews',
      gender: 'Masc',
      genitive: `${stem}έως`,
      accentProfile: 'persistent-ultima',
      isTwoEnding: 0,
      isContract: 0,
      dialectNotes: 'Koine / MorphGNT',
    };
  }
  if (bare.endsWith('ων') && bareCit.includes('ονοσ')) {
    const stem = unacc.slice(0, -2);
    return {
      stem,
      bareStem: stripDiacritics(stem),
      declensionTemplate: 'decl3_wn_onos',
      gender: gender || 'Masc',
      genitive: `${stem}ονος`,
      accentProfile,
      isTwoEnding: 0,
      isContract: 0,
      dialectNotes: 'Koine / MorphGNT',
    };
  }
  return null;
}

// ============================================================================
// 3. Parse Abbott-Smith TEI XML (Public Domain / CC0 — Admitting 100% of Entries)
// ============================================================================

function extractAbbottSmithFallbackGloss(body: string): string {
  // 1. Check cross-reference `v.s. <foreign>...</foreign>` inside <form> or body
  const vsMatch = body.match(/v\.s\.[\s\S]{0,60}?<foreign[^>]*>([\s\S]*?)<\/foreign>/i);
  if (vsMatch) {
    const target = stripXmlTags(vsMatch[1]).trim();
    if (target) return `see ${target}`;
  }
  // 2. Check <sense> text with Scripture ref tags stripped
  const senseMatch = body.match(/<sense\b[^>]*>([\s\S]*?)<\/sense>/i);
  if (senseMatch) {
    const cleaned = stripXmlTags(
      senseMatch[1]
        .replace(/<ref\b[^>]*osisRef="[^"]*"[^>]*>[\s\S]*?<\/ref>/gi, '')
        .replace(/<seg\s+type="septuagint">[\s\S]*?<\/seg>/gi, ''),
    )
      .replace(/^[\d.,;:\s†*]+|[,;:\s†*]+$/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (cleaned.length >= 3) {
      return cleaned.length > 160 ? cleaned.slice(0, 157).replace(/[\s,;]+$/, '') + '…' : cleaned;
    }
  }
  // 3. Check <form> text (proper name or variant)
  const formMatch = body.match(/<form\b[^>]*>([\s\S]*?)<\/form>/i);
  if (formMatch) {
    const cleaned = stripXmlTags(formMatch[1])
      .replace(/[†*∗]/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (cleaned.length >= 3) {
      return cleaned.length > 140 ? cleaned.slice(0, 137) + '…' : cleaned;
    }
  }
  return 'Abbott-Smith Koine / NT lexicon entry';
}

function parseAbbottSmith(xml: string): number {
  let count = 0;
  const entryRegex = /<entry\b([^>]*)>([\s\S]*?)<\/entry>/g;
  let m: RegExpExecArray | null;
  while ((m = entryRegex.exec(xml)) !== null) {
    const attrs = m[1];
    const body = m[2];
    const orthMatch = body.match(/<orth\b[^>]*>([\s\S]*?)<\/orth>/);
    const nAttrMatch = attrs.match(/\bn="([^"]+)"/);

    let rawOrth = orthMatch
      ? stripXmlTags(orthMatch[1])
      : nAttrMatch
        ? nAttrMatch[1].split('|')[0]
        : '';
    // Strip internal morpheme hyphens (`ἄ-βυσσος` -> `ἄβυσσος`), editorial symbols, and variant notes
    rawOrth = rawOrth
      .replace(/[†*∗·\[\]\-]/g, '')
      .split(/[,(]/)[0]
      .trim();
    if (!rawOrth || rawOrth.length > 60) continue;

    const display = toCombiningVowelLengths(stripQuantityMarks(rawOrth));
    const bare = stripDiacritics(display).replace(/[^α-ω]/g, '');
    if (!bare) continue;

    // Extract NT occurrence count for frequency ranking
    const occMatch = body.match(/<note\s+type="occurrencesNT">(\d+)<\/note>/);
    const occurrencesNT = occMatch ? parseInt(occMatch[1], 10) : 0;

    // Extract concise English glosses (with scholarly fallback for cross-refs / proper names)
    const glosses: string[] = [];
    const glossRegex = /<gloss\b[^>]*>([\s\S]*?)<\/gloss>/g;
    let gm: RegExpExecArray | null;
    while ((gm = glossRegex.exec(body)) !== null && glosses.length < 4) {
      const g = stripXmlTags(gm[1]).replace(/^[,;:\s]+|[,;:\s]+$/g, '');
      if (g && g.length >= 2 && !glosses.includes(g)) {
        glosses.push(g);
      }
    }
    const glossText = glosses.length > 0 ? glosses.join('; ') : extractAbbottSmithFallbackGloss(body);
    const finalGloss = glossText.length > 180 ? glossText.slice(0, 177).replace(/[\s,;]+$/, '') + '…' : glossText;

    const formBlock = body.match(/<form\b[^>]*>([\s\S]*?)<\/form>/)?.[1] ?? '';
    const isIndecl = /\bindecl\.?\b/i.test(formBlock);
    const inferred = isIndecl
      ? { pos: 'indeclinable' as const, subPosLabel: 'Indeclinable' }
      : inferPosFromHeadword(display, formBlock);

    const existing = findExistingByBare(
      bare,
      inferred.pos === 'verb' ? 'verb' : inferred.pos === 'indeclinable' ? 'indecl' : 'nom',
    );
    const entry = existing ?? getOrCreateLemma(bare, display, inferred.pos);
    entry.sources.add('abbott-smith');
    if (inferred.subPosLabel && !entry.subPosLabel) {
      entry.subPosLabel = inferred.subPosLabel;
    }
    if (occurrencesNT > entry.occurrencesNT) {
      entry.occurrencesNT = occurrencesNT;
    }
    if (finalGloss && (!entry.glossKoine || glosses.length > 0)) {
      entry.glossKoine = toCombiningVowelLengths(finalGloss);
    }
    if (isIndecl) entry.isIndeclinableHint = true;
    if (!entry.isMiddleLiddell) {
      entry.dialectScope = 'Koine / NT';
      entry.attestation = 'koine-only';
    } else {
      entry.dialectScope = 'Classical / Koine';
    }
    count++;
  }
  return count;
}

// ============================================================================
// 4. Parse Perseus Morpheus Nominal Files (`nom01`..`nom07`, `lsj.nom`, etc.)
// ============================================================================

function mapMorpheusNominalTemplate(
  kind: 'no' | 'aj',
  morphClsRaw: string,
  headword: string,
  stemGreek: string,
  flags: string[],
): { template: string; gender: string; genitive: string; isTwoEnding: number; isContract: number } | null {
  const cls = morphClsRaw.split(',')[0].trim();
  const bareHead = stripDiacritics(headword);
  const bareStem = stripDiacritics(stemGreek);
  const flagStr = flags.join(' ');

  const genderFromFlags = /\bneut\b/.test(flagStr)
    ? 'Neut'
    : /\bfem\b/.test(flagStr) && /\bmasc\b/.test(flagStr)
      ? 'Masc/Fem'
      : /\bfem\b/.test(flagStr)
        ? 'Fem'
        : /\bmasc\b/.test(flagStr)
          ? 'Masc'
          : '';

  // Adjectives
  if (kind === 'aj' || cls === 'os_h_on' || cls === 'os_on' || cls === 'hs_es' || cls === 'us_eia_u' || cls === 'wn_on' || cls === 'wn_on_comp' || cls === 'verb_adj1' || cls === 'verb_adj2' || cls === 'eis_essa' || cls === 'oos_oon') {
    if (cls === 'os_h_on' || cls === 'verb_adj1' || cls === 'verb_adj2') {
      const pureAlpha = /[ειρ]$/.test(bareStem);
      return {
        template: pureAlpha ? 'adj_os_a_on' : 'adj_os_h_on',
        gender: 'Masc/Fem/Neut',
        genitive: `${stemGreek}ου`,
        isTwoEnding: 0,
        isContract: 0,
      };
    }
    if (cls === 'os_on') {
      return {
        template: 'adj_os_on',
        gender: 'Masc/Fem/Neut',
        genitive: `${stemGreek}ου`,
        isTwoEnding: 1,
        isContract: 0,
      };
    }
    if (cls === 'hs_es') {
      return {
        template: 'adj_hs_es',
        gender: 'Masc/Fem/Neut',
        genitive: `${stemGreek}οῦς`,
        isTwoEnding: 1,
        isContract: 1,
      };
    }
    if (cls === 'us_eia_u') {
      return {
        template: 'adj_us_eia_u',
        gender: 'Masc/Fem/Neut',
        genitive: `${stemGreek}έος`,
        isTwoEnding: 0,
        isContract: 0,
      };
    }
    if (cls === 'wn_on' || cls === 'wn_on_comp') {
      return {
        template: 'adj_wn_on',
        gender: 'Masc/Fem/Neut',
        genitive: `${stemGreek}ονος`,
        isTwoEnding: 1,
        isContract: 0,
      };
    }
    if (cls === 'eis_essa') {
      return {
        template: 'adj_eis_essa',
        gender: 'Masc/Fem/Neut',
        genitive: `${stemGreek}εντος`,
        isTwoEnding: 0,
        isContract: 0,
      };
    }
    if (cls === 'oos_oon' || cls === 'oos_oh_oon' || cls === 'eos_eh_eon') {
      return {
        template: 'adj_oos_oon',
        gender: 'Masc/Fem/Neut',
        genitive: `${stemGreek}οῦ`,
        isTwoEnding: cls === 'oos_oon' ? 1 : 0,
        isContract: 1,
      };
    }
    if (cls === 'os_ou') {
      return {
        template: 'adj_os_on',
        gender: 'Masc/Fem/Neut',
        genitive: `${stemGreek}ου`,
        isTwoEnding: 1,
        isContract: 0,
      };
    }
  }

  // Nouns
  switch (cls) {
    case 'os_ou':
      if (genderFromFlags === 'Neut' || bareHead.endsWith('ον')) {
        return { template: 'decl2_on', gender: 'Neut', genitive: `${stemGreek}ου`, isTwoEnding: 0, isContract: 0 };
      }
      return { template: 'decl2_os', gender: genderFromFlags || 'Masc', genitive: `${stemGreek}ου`, isTwoEnding: 0, isContract: 0 };
    case 'oos_oou':
    case 'eos_eou':
    case 'ous_ou':
      return { template: 'decl2_contract_ous', gender: genderFromFlags || 'Masc', genitive: `${stemGreek}οῦ`, isTwoEnding: 0, isContract: 1 };
    case 'ws_w':
    case 'ws_w_attic':
      return { template: 'decl2_attic', gender: genderFromFlags || 'Masc', genitive: `${stemGreek}ω`, isTwoEnding: 0, isContract: 0 };
    case 'h_hs':
    case 'eh_ehs':
      if (bareHead.endsWith('α')) {
        return { template: 'decl1_alpha_pure', gender: genderFromFlags || 'Fem', genitive: `${stemGreek}ας`, isTwoEnding: 0, isContract: 0 };
      }
      return { template: 'decl1_eta', gender: genderFromFlags || 'Fem', genitive: `${stemGreek}ης`, isTwoEnding: 0, isContract: 0 };
    case 'a_hs':
      return { template: 'decl1_alpha_impure', gender: genderFromFlags || 'Fem', genitive: `${stemGreek}ης`, isTwoEnding: 0, isContract: 0 };
    case 'a_as':
      return { template: 'decl1_alpha_pure', gender: genderFromFlags || 'Fem', genitive: `${stemGreek}ας`, isTwoEnding: 0, isContract: 0 };
    case 'hs_ou':
      if (bareHead.endsWith('ασ')) {
        return { template: 'decl1_masc_as', gender: 'Masc', genitive: `${stemGreek}ου`, isTwoEnding: 0, isContract: 0 };
      }
      return { template: 'decl1_masc_hs', gender: 'Masc', genitive: `${stemGreek}ου`, isTwoEnding: 0, isContract: 0 };
    case 'as_ou':
      return { template: 'decl1_masc_as', gender: 'Masc', genitive: `${stemGreek}ου`, isTwoEnding: 0, isContract: 0 };
    case 'is_ews':
      return { template: 'decl3_is_ews', gender: genderFromFlags || 'Fem', genitive: `${stemGreek}εως`, isTwoEnding: 0, isContract: 0 };
    case 'eus_ews':
      return { template: 'decl3_eus_ews', gender: 'Masc', genitive: `${stemGreek}έως`, isTwoEnding: 0, isContract: 0 };
    case 'ma_matos':
      return { template: 'decl3_ma_matos', gender: 'Neut', genitive: `${stemGreek}ματος`, isTwoEnding: 0, isContract: 0 };
    case 'os_eos':
    case 'hs_eos':
      if (bareHead.endsWith('οσ') || genderFromFlags === 'Neut') {
        return { template: 'decl3_os_eos', gender: 'Neut', genitive: `${stemGreek}ους`, isTwoEnding: 0, isContract: 1 };
      }
      return { template: 'decl3_hs_eos', gender: genderFromFlags || 'Masc', genitive: `${stemGreek}ους`, isTwoEnding: 0, isContract: 1 };
    case 'is_idos':
      return { template: 'decl3_is_idos', gender: genderFromFlags || 'Fem', genitive: `${stemGreek}ιδος`, isTwoEnding: 0, isContract: 0 };
    case 'wn_onos':
    case 'wn_wnos':
      return { template: 'decl3_wn_onos', gender: genderFromFlags || 'Masc', genitive: `${stemGreek}${cls === 'wn_wnos' ? 'ωνος' : 'ονος'}`, isTwoEnding: 0, isContract: 0 };
    case 'wn_ontos':
      return { template: 'decl3_wn_ontos', gender: genderFromFlags || 'Masc', genitive: `${stemGreek}οντος`, isTwoEnding: 0, isContract: 0 };
    case 'wr_oros':
    case 'wr_wros':
      return { template: 'decl3_wr_oros', gender: genderFromFlags || 'Masc', genitive: `${stemGreek}${cls === 'wr_wros' ? 'ωρος' : 'ορος'}`, isTwoEnding: 0, isContract: 0 };
    case 'hr_eros':
    case 'hr_hros':
      return { template: 'decl3_hr_eros', gender: genderFromFlags || 'Masc', genitive: `${stemGreek}${cls === 'hr_hros' ? 'ηρος' : 'ερος'}`, isTwoEnding: 0, isContract: 0 };
    case 'hn_enos':
    case 'hn_hnos':
      return { template: 'decl3_n_nos', gender: genderFromFlags || 'Masc', genitive: `${stemGreek}${cls === 'hn_hnos' ? 'ηνος' : 'ενος'}`, isTwoEnding: 0, isContract: 0 };
    case 'us_uos':
      return { template: 'decl3_us_uos', gender: genderFromFlags || 'Masc', genitive: `${stemGreek}υος`, isTwoEnding: 0, isContract: 0 };
    case 'c_kos':
      return { template: 'decl3_c_kos', gender: genderFromFlags || 'Masc', genitive: `${stemGreek}κος`, isTwoEnding: 0, isContract: 0 };
    case 'c_gos':
      return { template: 'decl3_c_gos', gender: genderFromFlags || 'Masc', genitive: `${stemGreek}γος`, isTwoEnding: 0, isContract: 0 };
    case 'c_xos':
      return { template: 'decl3_c_xos', gender: genderFromFlags || 'Masc', genitive: `${stemGreek}χος`, isTwoEnding: 0, isContract: 0 };
    case 'c_ktos':
      return { template: 'decl3_c_ktos', gender: genderFromFlags || 'Masc', genitive: `${stemGreek}κτος`, isTwoEnding: 0, isContract: 0 };
    case 'y_pos':
      return { template: 'decl3_y_pos', gender: genderFromFlags || 'Masc', genitive: `${stemGreek}πος`, isTwoEnding: 0, isContract: 0 };
    case 'y_bos':
      return { template: 'decl3_y_bos', gender: genderFromFlags || 'Masc', genitive: `${stemGreek}βος`, isTwoEnding: 0, isContract: 0 };
    case 's_tos':
      return { template: 'decl3_s_tos', gender: genderFromFlags || 'Fem', genitive: `${stemGreek}τος`, isTwoEnding: 0, isContract: 0 };
    case 's_dos':
    case 'pous_podos':
      return { template: 'decl3_s_dos', gender: genderFromFlags || 'Fem', genitive: `${stemGreek}δος`, isTwoEnding: 0, isContract: 0 };
    case 'n_nos':
      return { template: 'decl3_n_nos', gender: genderFromFlags || 'Masc', genitive: `${stemGreek}νος`, isTwoEnding: 0, isContract: 0 };
    case 'r_ros':
      return { template: 'decl3_r_ros', gender: genderFromFlags || 'Masc', genitive: `${stemGreek}ρος`, isTwoEnding: 0, isContract: 0 };
    case 'w_oos':
      return { template: 'decl3_w_oos', gender: 'Fem', genitive: `${stemGreek}οῦς`, isTwoEnding: 0, isContract: 1 };
    case 'as_antos':
      return { template: 'decl3_as_antos', gender: 'Masc', genitive: `${stemGreek}αντος`, isTwoEnding: 0, isContract: 0 };
    case 'as_atos':
      return { template: 'decl3_as_atos', gender: 'Neut', genitive: `${stemGreek}ατος`, isTwoEnding: 0, isContract: 0 };
    default:
      return null;
  }
}

function extractMorpheusSemanticTag(flagStr: string): string | undefined {
  if (/\bpers_name\b/.test(flagStr)) return 'Proper name';
  if (/\bplace_name\b|\bgeog_name\b/.test(flagStr)) return 'Place name';
  if (/\bethnic\b|\bgroup_name\b/.test(flagStr)) return 'Ethnic / demonym';
  if (/\bmonth_name\b/.test(flagStr)) return 'Month name';
  return undefined;
}

function classifyMorpheusWdLine(
  line: string,
): { pos: MergedLemma['partOfSpeech']; subPosLabel: string; isIndeclinable: boolean } {
  const toks = line.slice(4).trim().split(/\s+/);
  const tag = (toks[1] || '').split(',')[0].toLowerCase();
  if (tag === 'adverb') return { pos: 'indeclinable', subPosLabel: 'Adverb', isIndeclinable: true };
  if (tag === 'prep') return { pos: 'indeclinable', subPosLabel: 'Preposition', isIndeclinable: true };
  if (tag === 'conj') return { pos: 'indeclinable', subPosLabel: 'Conjunction', isIndeclinable: true };
  if (tag === 'particle' || tag === 'expletive') return { pos: 'indeclinable', subPosLabel: 'Particle', isIndeclinable: true };
  if (tag === 'exclam') return { pos: 'indeclinable', subPosLabel: 'Interjection / Exclamation', isIndeclinable: true };
  if (tag === 'numeral') return { pos: 'indeclinable', subPosLabel: 'Numeral', isIndeclinable: true };
  if (tag === 'alphabetic') return { pos: 'indeclinable', subPosLabel: 'Letter / Alphabetic Name', isIndeclinable: true };
  if (tag === 'indecl' || tag === 'indecl_noun') return { pos: 'indeclinable', subPosLabel: 'Indeclinable', isIndeclinable: true };
  if (tag === 'demonstr') return { pos: 'pronoun', subPosLabel: 'Demonstrative Pronoun', isIndeclinable: false };
  if (tag === 'relative' || tag === 'rel_pron') return { pos: 'pronoun', subPosLabel: 'Relative Pronoun', isIndeclinable: false };
  if (tag === 'interrog') return { pos: 'pronoun', subPosLabel: 'Interrogative / Indefinite Pronoun', isIndeclinable: false };
  if (tag === 'pron1' || tag === 'pron3' || tag === 'art_adj') return { pos: 'pronoun', subPosLabel: 'Pronoun / Determiner', isIndeclinable: false };
  if (tag.includes('adj')) return { pos: 'adjective', subPosLabel: 'Irregular Adjective', isIndeclinable: false };
  return { pos: 'noun', subPosLabel: 'Irregular / Rare Nominal', isIndeclinable: false };
}

function parseMorpheusNominalFile(content: string, isLsjFile: boolean): number {
  let matched = 0;
  let currentHead: { display: string; macronized: string; bare: string } | null = null;

  for (const rawLine of content.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith(':le:')) {
      const beta = line.slice(4).trim();
      const parsed = morpheusBetaToGreek(beta);
      currentHead = parsed.bare && /^[α-ω]+$/.test(parsed.bare) ? parsed : null;
      continue;
    }
    if (!currentHead) continue;

    if (line.startsWith(':wd:')) {
      const cls = classifyMorpheusWdLine(line);
      const bucket = cls.pos === 'indeclinable' ? 'indecl' : 'nom';
      const existing = findExistingByBare(currentHead.bare, bucket);
      const entry = existing ?? getOrCreateLemma(currentHead.bare, currentHead.display, cls.pos);
      entry.sources.add('morpheus');
      if (isLsjFile && !entry.isMiddleLiddell) entry.sources.add('lsj-morpheus');
      if (!entry.subPosLabel) entry.subPosLabel = cls.subPosLabel;
      if (currentHead.macronized !== currentHead.display && !entry.macronizedHeadword) {
        entry.macronizedHeadword = currentHead.macronized;
      }
      if (cls.isIndeclinable && entry.nominalSpecs.length === 0 && entry.verbStems.length === 0) {
        entry.partOfSpeech = 'indeclinable';
        entry.isIndeclinableHint = true;
      }
      continue;
    }

    if (line.startsWith(':no:') || line.startsWith(':aj:')) {
      const kind = line.startsWith(':aj:') ? 'aj' : 'no';
      const tokens = line.slice(4).trim().split(/\s+/);
      if (tokens.length < 2) continue;
      const stemBeta = tokens[0];
      const morphCls = tokens[1];
      const flags = tokens.slice(2);

      const flagStr = flags.join(' ');
      const isSecondaryDialect = /\b(doric|aeolic|boeotian|laconian)\b/.test(flagStr);

      // Admit ALL Morpheus nominal lemmas (core, author files, and LSJ)
      const existing = lemmaMap.get(`nom:${currentHead.bare}`);
      const pos: MergedLemma['partOfSpeech'] = kind === 'aj' ? 'adjective' : 'noun';
      const entry = existing ?? getOrCreateLemma(currentHead.bare, currentHead.display, pos);
      if (kind === 'aj' && entry.partOfSpeech === 'noun') {
        entry.partOfSpeech = 'adjective';
      }
      entry.sources.add('morpheus');
      if (isLsjFile && !entry.isMiddleLiddell) entry.sources.add('lsj-morpheus');
      entry.morpheusClasses.add(morphCls);
      const semTag = extractMorpheusSemanticTag(flagStr);
      if (semTag && !entry.semanticTag) entry.semanticTag = semTag;
      if (currentHead.macronized !== currentHead.display && !entry.macronizedHeadword) {
        entry.macronizedHeadword = currentHead.macronized;
      }

      if (isSecondaryDialect && entry.nominalSpecs.length > 0) continue;

      const stemConverted = morpheusBetaToGreek(stemBeta);
      const stemUnacc = stripAccentKeepBreathing(stemConverted.display);
      if (!stemUnacc || !stemConverted.bare) continue;

      const mapped = mapMorpheusNominalTemplate(kind, morphCls, entry.headword, stemUnacc, flags);
      if (!mapped) continue;

      let accentProfile = inferAccentProfile(entry.headword);
      if (flagStr.includes('suff_acc')) accentProfile = 'persistent-ultima';
      else if (flagStr.includes('ant_acc')) accentProfile = 'persistent-antepenult';

      // Avoid duplicate identical specs
      const dup = entry.nominalSpecs.some(
        (s) => s.declensionTemplate === mapped.template && s.bareStem === stemConverted.bare,
      );
      if (!dup) {
        const spec: NominalSpec = {
          stem: stemUnacc,
          bareStem: stemConverted.bare,
          declensionTemplate: mapped.template,
          gender: mapped.gender,
          genitive: mapped.genitive,
          accentProfile,
          isTwoEnding: mapped.isTwoEnding,
          isContract: mapped.isContract,
          dialectNotes: isSecondaryDialect ? flagStr : 'Morpheus Greek stemlib',
        };
        if (entry.nominalSpecs.length > 0 && entry.nominalSpecs[0].dialectNotes === 'Koine / MorphGNT') {
          entry.nominalSpecs.unshift(spec);
        } else {
          entry.nominalSpecs.push(spec);
        }
        matched++;
      }
    }
  }
  return matched;
}

// ============================================================================
// 5. Parse Perseus Morpheus Verb Files (`vbs.simp.ml`, `lsj.vbs`) + Compounds
// ============================================================================

function mapMorpheusDeClass(deCls: string): {
  stemClass: string;
  isContract: number;
  isAthematic: number;
} | null {
  switch (deCls) {
    case 'ew_denom':
    case 'e_stem':
    case 'ew_pr':
      return { stemClass: 'contract_ew', isContract: 1, isAthematic: 0 };
    case 'aw_denom':
    case 'iaw_denom':
    case 'a_stem':
    case 'aw_pr':
      return { stemClass: 'contract_aw', isContract: 1, isAthematic: 0 };
    case 'ow_denom':
    case 'o_stem':
    case 'ow_pr':
      return { stemClass: 'contract_ow', isContract: 1, isAthematic: 0 };
    case 'izw':
      return { stemClass: 'izw', isContract: 0, isAthematic: 0 };
    case 'azw':
      return { stemClass: 'azw', isContract: 0, isAthematic: 0 };
    case 'uzw':
      return { stemClass: 'uzw', isContract: 0, isAthematic: 0 };
    case 'euw':
      return { stemClass: 'euw', isContract: 0, isAthematic: 0 };
    case 'reg_conj':
    case 'w_stem':
    case 'ev_stem':
      return { stemClass: 'w_regular', isContract: 0, isAthematic: 0 };
    case 'ainw':
      return { stemClass: 'liquid_ainw', isContract: 0, isAthematic: 0 };
    case 'unw':
      return { stemClass: 'liquid_unw', isContract: 0, isAthematic: 0 };
    case 'airw':
      return { stemClass: 'liquid_airw', isContract: 0, isAthematic: 0 };
    case 'eirw':
      return { stemClass: 'liquid_eirw', isContract: 0, isAthematic: 0 };
    case 'allw':
      return { stemClass: 'liquid_allw', isContract: 0, isAthematic: 0 };
    case 'ellw':
      return { stemClass: 'liquid_ellw', isContract: 0, isAthematic: 0 };
    case 'einw':
      return { stemClass: 'liquid_einw', isContract: 0, isAthematic: 0 };
    case 'urw':
      return { stemClass: 'liquid_urw', isContract: 0, isAthematic: 0 };
    case 'ullw':
      return { stemClass: 'liquid_ullw', isContract: 0, isAthematic: 0 };
    case 'ss':
      return { stemClass: 'ss_velar', isContract: 0, isAthematic: 0 };
    case 'ptw':
      return { stemClass: 'ptw_labial', isContract: 0, isAthematic: 0 };
    case 'numi':
      return { stemClass: 'numi', isContract: 0, isAthematic: 1 };
    case 'anw':
    case 'skw':
    case 'iskw':
      return { stemClass: 'w_pres_only', isContract: 0, isAthematic: 0 };
    default:
      return null;
  }
}

function mapMorpheusVsClass(vsClsRaw: string): { slot: number; stemClass: string; isAthematic: number } | null {
  const cls = vsClsRaw.split(',')[0].trim();
  switch (cls) {
    case 'w_stem':
    case 'aw_pr':
    case 'ew_pr':
    case 'ow_pr':
      return {
        slot: 1,
        stemClass: cls === 'aw_pr' ? 'contract_aw' : cls === 'ew_pr' ? 'contract_ew' : cls === 'ow_pr' ? 'contract_ow' : 'w_regular',
        isAthematic: 0,
      };
    case 'reg_fut':
      return { slot: 2, stemClass: 'fut_reg', isAthematic: 0 };
    case 'ew_fut':
      return { slot: 2, stemClass: 'fut_liquid', isAthematic: 0 };
    case 'aor1':
      return { slot: 3, stemClass: 'aor1', isAthematic: 0 };
    case 'aor2':
      return { slot: 3, stemClass: 'aor2', isAthematic: 0 };
    case 'perf_act':
    case 'perf2_act':
      return { slot: 4, stemClass: cls === 'perf2_act' ? 'perf2' : 'perf1', isAthematic: 0 };
    case 'perfp_vow':
      return { slot: 5, stemClass: 'perfp_vow', isAthematic: 0 };
    case 'perfp_p':
      return { slot: 5, stemClass: 'perfp_lab', isAthematic: 0 };
    case 'perfp_g':
      return { slot: 5, stemClass: 'perfp_vel', isAthematic: 0 };
    case 'perfp_d':
    case 'perfp_s':
      return { slot: 5, stemClass: 'perfp_dent', isAthematic: 0 };
    case 'perfp_r':
    case 'perfp_l':
    case 'perfp_n':
      return { slot: 5, stemClass: 'perfp_liq', isAthematic: 0 };
    case 'aor_pass':
      return { slot: 6, stemClass: 'aor1_pass', isAthematic: 0 };
    case 'aor2_pass':
      return { slot: 6, stemClass: 'aor2_pass', isAthematic: 0 };
    default:
      return null;
  }
}

function parseMorpheusVerbFile(content: string, isLsjFile: boolean): number {
  let count = 0;
  let currentHead: { display: string; macronized: string; bare: string } | null = null;

  for (const rawLine of content.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith(':le:')) {
      const beta = line.slice(4).trim();
      const parsed = morpheusBetaToGreek(beta);
      currentHead = parsed.bare && /^[α-ω]+$/.test(parsed.bare) ? parsed : null;
      continue;
    }
    if (!currentHead) continue;

    if (line.startsWith(':de:') || line.startsWith(':vs:')) {
      const existing = lemmaMap.get(`verb:${currentHead.bare}`);
      const entry = existing ?? getOrCreateLemma(currentHead.bare, currentHead.display, 'verb');
      entry.sources.add('morpheus');
      if (isLsjFile && !entry.isMiddleLiddell) entry.sources.add('lsj-morpheus');
      if (currentHead.macronized !== currentHead.display && !entry.macronizedHeadword) {
        entry.macronizedHeadword = currentHead.macronized;
      }

      const isDeponent = entry.bareHeadword.endsWith('μαι') || /\bmp\b/.test(line) ? 1 : 0;

      if (line.startsWith(':de:')) {
        const mainClause = line.slice(4).split(';')[0].trim();
        const tokens = mainClause.split(/\s+/);
        if (tokens.length < 2) continue;
        const stemConverted = morpheusBetaToGreek(tokens[0]);
        const mapped = mapMorpheusDeClass(tokens[1]);
        if (!mapped || !stemConverted.bare) continue;

        entry.morpheusClasses.add(tokens[1]);
        const stemUnacc = stripAccentKeepBreathing(stemConverted.display);
        const dup = entry.verbStems.some((s) => s.slot === 1 && s.bareStem === stemConverted.bare && s.stemClass === mapped.stemClass);
        if (!dup) {
          entry.verbStems.push({
            slot: 1,
            stemForm: stemUnacc,
            bareStem: stemConverted.bare,
            stemClass: mapped.stemClass,
            isDeponent,
            isContract: mapped.isContract,
            isAthematic: mapped.isAthematic,
            preverb: '',
            simplexBare: '',
            dialectTag: 'attic',
            source: 'morpheus',
          });
          count++;
        }
      } else if (line.startsWith(':vs:')) {
        const body = line.slice(4).trim();
        const tokens = body.split(/\s+/);
        if (tokens.length < 2) continue;
        // Skip purely Epic/Doric/unaugmented stems if we already have an Attic stem in that slot
        const isNonAttic = /\b(epic|doric|aeolic|ionic|unaugmented)\b/.test(body);
        const stemConverted = morpheusBetaToGreek(tokens[0]);
        const mapped = mapMorpheusVsClass(tokens[1]);
        if (!mapped || !stemConverted.bare) continue;

        if (isNonAttic && entry.verbStems.some((s) => s.slot === mapped.slot)) continue;
        const stemUnacc = stripAccentKeepBreathing(stemConverted.display);
        const dup = entry.verbStems.some((s) => s.slot === mapped.slot && s.bareStem === stemConverted.bare);
        if (!dup) {
          entry.verbStems.push({
            slot: mapped.slot,
            stemForm: stemUnacc,
            bareStem: stemConverted.bare,
            stemClass: mapped.stemClass,
            isDeponent,
            isContract: mapped.stemClass.startsWith('contract_') ? 1 : 0,
            isAthematic: mapped.isAthematic,
            preverb: '',
            simplexBare: '',
            dialectTag: isNonAttic ? 'dialectal' : 'attic',
            source: 'morpheus',
          });
          count++;
        }
      }
    }
  }
  return count;
}

function parseMorpheusCompoundVerbs(content: string, isLsjFile: boolean): number {
  let count = 0;
  for (const rawLine of content.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 2) continue;

    // `vbs.cmp.ml` uses `preverb-simplex compound`; `vbs.cmp.lsj` uses `compound preverb-simplex`
    let preSimplex = '';
    let compBeta = '';
    if (parts[0].includes('-')) {
      preSimplex = parts[0];
      compBeta = parts[1];
    } else if (parts[1].includes('-')) {
      compBeta = parts[0];
      preSimplex = parts[1];
    } else {
      continue;
    }

    const dashIdx = preSimplex.indexOf('-');
    if (dashIdx <= 0) continue;

    const preverbsBeta = preSimplex.slice(0, dashIdx).split(',');
    const simplexBeta = preSimplex.slice(dashIdx + 1);

    const comp = morpheusBetaToGreek(compBeta);
    const simplex = morpheusBetaToGreek(simplexBeta);
    if (!comp.bare || !simplex.bare || !/^[α-ω]+$/.test(comp.bare)) continue;

    const existing = lemmaMap.get(`verb:${comp.bare}`);
    const entry = existing ?? getOrCreateLemma(comp.bare, comp.display, 'verb');
    entry.sources.add('morpheus');
    if (isLsjFile && !entry.isMiddleLiddell) entry.sources.add('lsj-morpheus');

    const preverbGreek = preverbsBeta.map((p) => morpheusBetaToGreek(p).display).join(',');
    const isDeponent = comp.bare.endsWith('μαι') ? 1 : 0;

    // Record compound link in slot 1 if not already explicitly stemmed
    const hasCompoundLink = entry.verbStems.some((s) => s.simplexBare === simplex.bare);
    if (!hasCompoundLink) {
      entry.verbStems.push({
        slot: 1,
        stemForm: stripAccentKeepBreathing(comp.display),
        bareStem: comp.bare,
        stemClass: 'compound_link',
        isDeponent,
        isContract: 0,
        isAthematic: 0,
        preverb: preverbGreek,
        simplexBare: simplex.bare,
        dialectTag: 'attic',
        source: 'morpheus-compound',
      });
      count++;
    }
  }
  return count;
}

// ============================================================================
// 6. Parse Compact Morpheus Irregular Forms (`nom.irreg`, `vbs.irreg`)
// ============================================================================

const irregularRows: IrregularRow[] = [];

function parseMorphFeaturesFromIrreg(tokens: string[], isVerb: boolean): { label: string; features: Record<string, string>; dialect: string } {
  const str = tokens.join(' ');
  const features: Record<string, string> = {};
  const labelParts: string[] = [];

  if (isVerb) {
    if (/\bpres\b/.test(str)) { features.tense = 'Pres'; labelParts.push('Pres.'); }
    else if (/\bimperf\b/.test(str)) { features.tense = 'Impf'; labelParts.push('Impf.'); }
    else if (/\bfutperf\b/.test(str)) { features.tense = 'FutPerf'; labelParts.push('Fut. Perf.'); }
    else if (/\bfut\b/.test(str)) { features.tense = 'Fut'; labelParts.push('Fut.'); }
    else if (/\baor\b/.test(str)) { features.tense = 'Aor'; labelParts.push('Aor.'); }
    else if (/\bperf\b/.test(str)) { features.tense = 'Perf'; labelParts.push('Perf.'); }
    else if (/\bplup\b/.test(str)) { features.tense = 'Plup'; labelParts.push('Plup.'); }

    if (/\bact\b/.test(str)) { features.voice = 'Act'; labelParts.push('Act.'); }
    else if (/\bmid\b/.test(str) && /\bpass\b/.test(str)) { features.voice = 'MidPass'; labelParts.push('Mid./Pass.'); }
    else if (/\bmp\b/.test(str)) { features.voice = 'MidPass'; labelParts.push('Mid./Pass.'); }
    else if (/\bmid\b/.test(str)) { features.voice = 'Mid'; labelParts.push('Mid.'); }
    else if (/\bpass\b/.test(str)) { features.voice = 'Pass'; labelParts.push('Pass.'); }

    if (/\bind\b/.test(str)) { features.mood = 'Ind'; labelParts.push('Ind.'); }
    else if (/\bsubj\b/.test(str)) { features.mood = 'Subj'; labelParts.push('Subj.'); }
    else if (/\bopt\b/.test(str)) { features.mood = 'Opt'; labelParts.push('Opt.'); }
    else if (/\bimperat\b/.test(str)) { features.mood = 'Impv'; labelParts.push('Impv.'); }
    else if (/\binf\b/.test(str)) { features.mood = 'Inf'; labelParts.push('Inf.'); }
    else if (/\bpart\b/.test(str)) { features.mood = 'Ptcp'; labelParts.push('Ptcp.'); }

    if (/\b1st\b/.test(str)) { features.person = '1'; labelParts.push('1st'); }
    else if (/\b2nd\b/.test(str)) { features.person = '2'; labelParts.push('2nd'); }
    else if (/\b3rd\b/.test(str)) { features.person = '3'; labelParts.push('3rd'); }
  }

  if (/\bnom\b/.test(str)) { features.case = 'Nom'; labelParts.push('Nom.'); }
  else if (/\bgen\b/.test(str)) { features.case = 'Gen'; labelParts.push('Gen.'); }
  else if (/\bdat\b/.test(str)) { features.case = 'Dat'; labelParts.push('Dat.'); }
  else if (/\bacc\b/.test(str)) { features.case = 'Acc'; labelParts.push('Acc.'); }
  else if (/\bvoc\b/.test(str)) { features.case = 'Voc'; labelParts.push('Voc.'); }

  if (/\bsg\b/.test(str)) { features.number = 'Sg'; labelParts.push('Sg.'); }
  else if (/\bdual\b/.test(str)) { features.number = 'Du'; labelParts.push('Du.'); }
  else if (/\bpl\b/.test(str)) { features.number = 'Pl'; labelParts.push('Pl.'); }

  if (/\bmasc\b/.test(str) && !/\bfem\b/.test(str)) { features.gender = 'Masc'; labelParts.push('Masc.'); }
  else if (/\bfem\b/.test(str) && !/\bmasc\b/.test(str)) { features.gender = 'Fem'; labelParts.push('Fem.'); }
  else if (/\bneut\b/.test(str)) { features.gender = 'Neut'; labelParts.push('Neut.'); }

  const dialect = /\bepic\b/.test(str)
    ? 'Epic'
    : /\bionic\b/.test(str)
      ? 'Ionic'
      : /\bdoric\b/.test(str)
        ? 'Doric'
        : /\baeolic\b/.test(str)
          ? 'Aeolic'
          : 'Attic';

  return {
    label: labelParts.join(' ') || (isVerb ? 'Irregular verb form' : 'Irregular nominal form'),
    features,
    dialect,
  };
}

function parseMorpheusIrregFile(content: string, isVerb: boolean): number {
  let count = 0;
  let currentLemmaBare = '';
  const seen = new Set<string>();

  for (const rawLine of content.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith(':le:')) {
      const parsed = morpheusBetaToGreek(line.slice(4).trim());
      currentLemmaBare = parsed.bare;
      continue;
    }
    if (!currentLemmaBare) continue;
    if (!line.startsWith(':wd:') && !line.startsWith(':vb:')) continue;

    const tokens = line.slice(4).trim().split(/\s+/);
    if (tokens.length < 2) continue;
    const form = morpheusBetaToGreek(tokens[0]);
    if (!form.bare || !/^[α-ω]+$/.test(form.bare)) continue;

    const parsed = parseMorphFeaturesFromIrreg(tokens.slice(1), isVerb);
    // Keep Attic, Epic, and Ionic irregulars (skip rare Aeolic/Doric duplicates if we already have this form+lemma)
    const dedupKey = `${form.bare}|${currentLemmaBare}|${parsed.label}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    irregularRows.push({
      bareForm: form.bare,
      accentedForm: form.display,
      lemmaBare: currentLemmaBare,
      pos: isVerb ? 'verb' : 'noun',
      morphLabel: parsed.label,
      morphFeaturesJson: JSON.stringify(parsed.features),
      dialect: parsed.dialect,
      source: 'morpheus-irreg',
    });
    count++;
  }
  return count;
}

// ============================================================================
// 7. Synthesize Fallback Specs for Transparent Regular Verbs & Finalize SQLite
// ============================================================================

function inferRegularVerbSpecFromHeadword(entry: MergedLemma): VerbStemSpec | null {
  const bare = entry.bareHeadword;
  const unacc = stripAccentKeepBreathing(entry.headword);
  const isDeponent = bare.endsWith('μαι') ? 1 : 0;

  if (bare.endsWith('ευω')) {
    const stem = unacc.slice(0, -3);
    return { slot: 1, stemForm: stem, bareStem: stripDiacritics(stem), stemClass: 'euw', isDeponent: 0, isContract: 0, isAthematic: 0, preverb: '', simplexBare: '', dialectTag: 'attic', source: 'headword-rule' };
  }
  if (bare.endsWith('ευομαι')) {
    const stem = unacc.slice(0, -6);
    return { slot: 1, stemForm: stem, bareStem: stripDiacritics(stem), stemClass: 'euw', isDeponent: 1, isContract: 0, isAthematic: 0, preverb: '', simplexBare: '', dialectTag: 'attic', source: 'headword-rule' };
  }
  if (bare.endsWith('ιζω')) {
    const stem = unacc.slice(0, -3);
    return { slot: 1, stemForm: stem, bareStem: stripDiacritics(stem), stemClass: 'izw', isDeponent: 0, isContract: 0, isAthematic: 0, preverb: '', simplexBare: '', dialectTag: 'attic', source: 'headword-rule' };
  }
  if (bare.endsWith('ιζομαι')) {
    const stem = unacc.slice(0, -6);
    return { slot: 1, stemForm: stem, bareStem: stripDiacritics(stem), stemClass: 'izw', isDeponent: 1, isContract: 0, isAthematic: 0, preverb: '', simplexBare: '', dialectTag: 'attic', source: 'headword-rule' };
  }
  if (bare.endsWith('αζω')) {
    const stem = unacc.slice(0, -3);
    return { slot: 1, stemForm: stem, bareStem: stripDiacritics(stem), stemClass: 'azw', isDeponent: 0, isContract: 0, isAthematic: 0, preverb: '', simplexBare: '', dialectTag: 'attic', source: 'headword-rule' };
  }
  if (bare.endsWith('αζομαι')) {
    const stem = unacc.slice(0, -6);
    return { slot: 1, stemForm: stem, bareStem: stripDiacritics(stem), stemClass: 'azw', isDeponent: 1, isContract: 0, isAthematic: 0, preverb: '', simplexBare: '', dialectTag: 'attic', source: 'headword-rule' };
  }
  if (bare.endsWith('εω') && bare.length >= 4) {
    const stem = unacc.slice(0, -2);
    return { slot: 1, stemForm: stem, bareStem: stripDiacritics(stem), stemClass: 'contract_ew', isDeponent: 0, isContract: 1, isAthematic: 0, preverb: '', simplexBare: '', dialectTag: 'attic', source: 'headword-rule' };
  }
  if (bare.endsWith('εομαι') && bare.length >= 7) {
    const stem = unacc.slice(0, -5);
    return { slot: 1, stemForm: stem, bareStem: stripDiacritics(stem), stemClass: 'contract_ew', isDeponent: 1, isContract: 1, isAthematic: 0, preverb: '', simplexBare: '', dialectTag: 'attic', source: 'headword-rule' };
  }
  if (bare.endsWith('αω') && bare.length >= 4) {
    const stem = unacc.slice(0, -2);
    return { slot: 1, stemForm: stem, bareStem: stripDiacritics(stem), stemClass: 'contract_aw', isDeponent: 0, isContract: 1, isAthematic: 0, preverb: '', simplexBare: '', dialectTag: 'attic', source: 'headword-rule' };
  }
  if (bare.endsWith('αομαι') && bare.length >= 7) {
    const stem = unacc.slice(0, -5);
    return { slot: 1, stemForm: stem, bareStem: stripDiacritics(stem), stemClass: 'contract_aw', isDeponent: 1, isContract: 1, isAthematic: 0, preverb: '', simplexBare: '', dialectTag: 'attic', source: 'headword-rule' };
  }
  if (bare.endsWith('οω') && bare.length >= 4) {
    const stem = unacc.slice(0, -2);
    return { slot: 1, stemForm: stem, bareStem: stripDiacritics(stem), stemClass: 'contract_ow', isDeponent: 0, isContract: 1, isAthematic: 0, preverb: '', simplexBare: '', dialectTag: 'attic', source: 'headword-rule' };
  }
  if (bare.endsWith('οομαι') && bare.length >= 7) {
    const stem = unacc.slice(0, -5);
    return { slot: 1, stemForm: stem, bareStem: stripDiacritics(stem), stemClass: 'contract_ow', isDeponent: 1, isContract: 1, isAthematic: 0, preverb: '', simplexBare: '', dialectTag: 'attic', source: 'headword-rule' };
  }
  if (bare.endsWith('ω') && !bare.endsWith('εω') && !bare.endsWith('αω') && !bare.endsWith('οω') && bare.length >= 3) {
    const stem = unacc.slice(0, -1);
    return { slot: 1, stemForm: stem, bareStem: stripDiacritics(stem), stemClass: 'w_regular', isDeponent, isContract: 0, isAthematic: 0, preverb: '', simplexBare: '', dialectTag: 'attic', source: 'headword-rule' };
  }
  return null;
}

function formatInflectionClassLabel(entry: MergedLemma): string {
  if (entry.partOfSpeech === 'indeclinable' || entry.isIndeclinableHint) {
    return entry.subPosLabel || 'Indeclinable / particle / adverb';
  }
  if (entry.nominalSpecs.length > 0) {
    const t = entry.nominalSpecs[0].declensionTemplate;
    const map: Record<string, string> = {
      decl1_eta: '1st Declension (-η / -ης)',
      decl1_alpha_pure: '1st Declension pure (-ᾱ / -ᾱς)',
      decl1_alpha_impure: '1st Declension impure (-ᾰ / -ης)',
      decl1_masc_hs: '1st Declension masc. (-ης / -ου)',
      decl1_masc_as: '1st Declension masc. (-ᾱς / -ου)',
      decl2_os: '2nd Declension (-ος / -ου)',
      decl2_on: '2nd Declension neuter (-ον / -ου)',
      decl2_attic: 'Attic 2nd Declension (-ως / -ω)',
      decl2_contract_ous: '2nd Declension contract (-οῦς / -οῦ)',
      decl3_is_ews: '3rd Declension ι-stem (-ις / -εως)',
      decl3_eus_ews: '3rd Declension ευ-stem (-εύς / -έως)',
      decl3_ma_matos: '3rd Declension neuter (-μα / -ματος)',
      decl3_os_eos: '3rd Declension neuter σ-stem (-ος / -ους)',
      decl3_hs_eos: '3rd Declension σ-stem (-ης / -ους)',
      decl3_is_idos: '3rd Declension dental (-ις / -ιδος)',
      decl3_wn_onos: '3rd Declension nasal (-ων / -ονος)',
      decl3_wn_ontos: '3rd Declension ντ-stem (-ων / -οντος)',
      decl3_wr_oros: '3rd Declension liquid (-ωρ / -ορος)',
      decl3_hr_eros: '3rd Declension liquid (-ηρ / -ερος)',
      decl3_us_uos: '3rd Declension υ-stem (-υς / -υος)',
      decl3_c_kos: '3rd Declension velar (-ξ / -κος)',
      decl3_c_gos: '3rd Declension velar (-ξ / -γος)',
      decl3_c_xos: '3rd Declension velar (-ξ / -χος)',
      decl3_c_ktos: '3rd Declension (-ξ / -κτος)',
      decl3_y_pos: '3rd Declension labial (-ψ / -πος)',
      decl3_y_bos: '3rd Declension labial (-ψ / -βος)',
      decl3_s_tos: '3rd Declension dental (-ς / -τος)',
      decl3_s_dos: '3rd Declension dental (-ς / -δος)',
      decl3_n_nos: '3rd Declension nasal (-ν / -νος)',
      decl3_r_ros: '3rd Declension liquid (-ρ / -ρος)',
      decl3_w_oos: '3rd Declension contract (-ώ / -οῦς)',
      decl3_as_antos: '3rd Declension ντ-stem (-ας / -αντος)',
      decl3_as_atos: '3rd Declension neuter (-ας / -ατος)',
      adj_os_h_on: '1st/2nd Declension Adjective (-ος, -η, -ον)',
      adj_os_a_on: '1st/2nd Declension Adjective (-ος, -ᾱ, -ον)',
      adj_os_on: '2-Termination Adjective (-ος, -ον)',
      adj_hs_es: '3rd Declension σ-stem Adjective (-ής, -ές)',
      adj_us_eia_u: '3rd/1st Declension Adjective (-ύς, -εῖα, -ύ)',
      adj_wn_on: '3rd Declension Nasal Adjective (-ων, -ον)',
      adj_eis_essa: '3rd/1st Declension Adjective (-εις, -εσσα, -εν)',
      adj_oos_oon: 'Contract Adjective (-οῦς, -οῦν)',
    };
    return map[t] ?? t;
  }
  if (entry.verbStems.length > 0) {
    const primary = entry.verbStems.find((s) => s.slot === 1) ?? entry.verbStems[0];
    const map: Record<string, string> = {
      contract_ew: 'Contract Verb (-έω)',
      contract_aw: 'Contract Verb (-άω)',
      contract_ow: 'Contract Verb (-όω)',
      izw: 'Dental Verb (-ίζω)',
      azw: 'Dental Verb (-άζω)',
      uzw: 'Dental Verb (-ύζω)',
      euw: 'Denominative Verb (-εύω)',
      w_regular: 'Thematic Verb (-ω)',
      liquid_ainw: 'Liquid/Nasal Verb (-αίνω)',
      liquid_unw: 'Liquid/Nasal Verb (-ύνω)',
      liquid_airw: 'Liquid Verb (-αίρω)',
      liquid_eirw: 'Liquid Verb (-είρω)',
      liquid_allw: 'Liquid Verb (-άλλω)',
      liquid_ellw: 'Liquid Verb (-έλλω)',
      liquid_einw: 'Liquid Verb (-είνω)',
      liquid_urw: 'Liquid Verb (-ύρω)',
      liquid_ullw: 'Liquid Verb (-ύλλω)',
      ss_velar: 'Velar Verb (-σσω / -ττω)',
      ptw_labial: 'Labial Verb (-πτω)',
      numi: 'Athematic Verb (-νυμι)',
      compound_link: `Compound Verb (${primary.preverb}- + ${primary.simplexBare})`,
      w_pres_only: 'Thematic Verb (-ω, present-system)',
    };
    return map[primary.stemClass] ?? 'Verb (open-corpus)';
  }
  if (entry.subPosLabel) return entry.subPosLabel;
  if (entry.semanticTag) return `${entry.semanticTag} (gloss-only)`;
  return entry.partOfSpeech === 'verb'
    ? 'Verb (gloss-only)'
    : entry.partOfSpeech === 'pronoun'
      ? 'Pronoun (gloss-only)'
      : 'Lexicon entry (gloss-only)';
}

async function main() {
  console.log('Building Grammatikē Open-Corpus SQLite Lexicon (All Lexica Lemmas)…');

  console.log('1/6 Fetching Middle Liddell TEI XML…');
  const mlXml = await fetchCached(SOURCES.middleLiddell, 'middle-liddell.xml');
  const mlCount = parseMiddleLiddell(mlXml);
  console.log(`    Parsed ${mlCount.toLocaleString()} Middle Liddell entries.`);

  console.log('2/6 Fetching MorphGNT morphological-lexicon lexemes.yaml…');
  const mgYaml = await fetchCached(SOURCES.morphGntLexemes, 'morphgnt-lexemes.yaml');
  const mgCount = parseMorphGntLexemes(mgYaml);
  console.log(`    Parsed ${mgCount.toLocaleString()} MorphGNT Koine/NT lexemes.`);

  console.log('3/6 Fetching Abbott-Smith TEI XML…');
  const asXml = await fetchCached(SOURCES.abbottSmith, 'abbott-smith.tei.xml');
  const asCount = parseAbbottSmith(asXml);
  console.log(`    Parsed ${asCount.toLocaleString()} Abbott-Smith Koine/NT entries.`);

  console.log('4/6 Fetching Perseus Morpheus nominal stemlib files (including LSJ & :wd:)…');
  let nomSpecCount = 0;
  for (const file of SOURCES.morpheusNomFiles) {
    const txt = await fetchCached(`${SOURCES.morpheusBase}${file}`, `morpheus_${file}`);
    nomSpecCount += parseMorpheusNominalFile(txt, file === 'lsj.nom');
  }
  console.log(`    Attached ${nomSpecCount.toLocaleString()} Morpheus nominal paradigm specs.`);

  console.log('5/6 Fetching Perseus Morpheus verbal stemlib & compound files (including LSJ)…');
  let verbSpecCount = 0;
  for (const file of SOURCES.morpheusVerbFiles) {
    const txt = await fetchCached(`${SOURCES.morpheusBase}${file}`, `morpheus_${file}`);
    verbSpecCount += parseMorpheusVerbFile(txt, file === 'lsj.vbs');
  }
  let cmpCount = 0;
  for (const file of SOURCES.morpheusCompoundFiles) {
    const txt = await fetchCached(`${SOURCES.morpheusBase}${file}`, `morpheus_${file}`);
    cmpCount += parseMorpheusCompoundVerbs(txt, file === 'vbs.cmp.lsj');
  }
  console.log(`    Attached ${verbSpecCount.toLocaleString()} Morpheus verb stems + ${cmpCount.toLocaleString()} compound verb links.`);

  console.log('6/6 Fetching compact Perseus Morpheus irregular forms…');
  const nomIrregTxt = await fetchCached(`${SOURCES.morpheusBase}nom.irreg`, 'morpheus_nom.irreg');
  const vbsIrregTxt = await fetchCached(`${SOURCES.morpheusBase}vbs.irreg`, 'morpheus_vbs.irreg');
  const nomIrregCount = parseMorpheusIrregFile(nomIrregTxt, false);
  const vbsIrregCount = parseMorpheusIrregFile(vbsIrregTxt, true);
  console.log(`    Extracted ${(nomIrregCount + vbsIrregCount).toLocaleString()} compact irregular forms (${nomIrregCount} nominal, ${vbsIrregCount} verbal).`);

  // Enrich verbs lacking Morpheus stems with transparent denominative rules (e.g., Koine -ίζω/-εύω/-έω verbs)
  for (const entry of lemmaMap.values()) {
    if (entry.partOfSpeech === 'verb' && entry.verbStems.length === 0) {
      const inferred = inferRegularVerbSpecFromHeadword(entry);
      if (inferred) {
        entry.verbStems.push(inferred);
      }
    }
  }

  // Deduplicate entries whose POS changed to 'indeclinable', keeping bound affixes distinct,
  // and merging unstemmed Middle Liddell default-noun placeholders into confirmed indeclinable/verb/pronoun entries
  const mergeInto = (target: MergedLemma, donor: MergedLemma) => {
    if (!target.glossClassical && donor.glossClassical) target.glossClassical = donor.glossClassical;
    if (!target.glossKoine && donor.glossKoine) target.glossKoine = donor.glossKoine;
    if (!target.subPosLabel && donor.subPosLabel) target.subPosLabel = donor.subPosLabel;
    if (!target.semanticTag && donor.semanticTag) target.semanticTag = donor.semanticTag;
    if (donor.isMiddleLiddell) target.isMiddleLiddell = true;
    if (donor.occurrencesNT > target.occurrencesNT) target.occurrencesNT = donor.occurrencesNT;
    if (!target.macronizedHeadword && donor.macronizedHeadword) target.macronizedHeadword = donor.macronizedHeadword;
    for (const s of donor.sources) target.sources.add(s);
    for (const ns of donor.nominalSpecs) {
      if (!target.nominalSpecs.some((x) => x.declensionTemplate === ns.declensionTemplate && x.bareStem === ns.bareStem)) {
        target.nominalSpecs.push(ns);
      }
    }
    for (const vs of donor.verbStems) {
      if (!target.verbStems.some((x) => x.slot === vs.slot && x.bareStem === vs.bareStem)) {
        target.verbStems.push(vs);
      }
    }
  };

  const dedupedMap = new Map<string, MergedLemma>();
  for (const [origKey, e] of lemmaMap.entries()) {
    const isAffix = origKey.startsWith('affix:');
    const effectivePos =
      e.isIndeclinableHint && e.nominalSpecs.length === 0 && e.verbStems.length === 0
        ? 'indeclinable'
        : e.partOfSpeech;
    e.partOfSpeech = effectivePos;
    const key = isAffix ? origKey : `${effectivePos}:${e.bareHeadword}`;
    const prev = dedupedMap.get(key);
    if (!prev) {
      dedupedMap.set(key, e);
    } else {
      mergeInto(prev, e);
    }
  }

  // Collapse unstemmed Middle Liddell default-noun entries when a confirmed indeclinable/verb/pronoun exists for the exact same bare headword
  for (const [key, e] of [...dedupedMap.entries()]) {
    if (!key.startsWith('noun:')) continue;
    if (e.nominalSpecs.length > 0 || e.morpheusClasses.size > 0) continue;
    const confirmedTarget =
      dedupedMap.get(`indeclinable:${e.bareHeadword}`) ??
      dedupedMap.get(`pronoun:${e.bareHeadword}`) ??
      dedupedMap.get(`verb:${e.bareHeadword}`);
    if (confirmedTarget) {
      mergeInto(confirmedTarget, e);
      dedupedMap.delete(key);
    }
  }
  const finalEntries = [...dedupedMap.values()];

  // Write SQLite database
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(DB_PATH)) fs.unlinkSync(DB_PATH);

  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    PRAGMA journal_mode = OFF;
    PRAGMA synchronous = OFF;
    PRAGMA temp_store = MEMORY;

    CREATE TABLE meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE lemmas (
      id TEXT PRIMARY KEY,
      headword TEXT NOT NULL,
      bare_headword TEXT NOT NULL,
      betacode_key TEXT NOT NULL,
      part_of_speech TEXT NOT NULL,
      completeness TEXT NOT NULL,
      gloss_classical TEXT,
      gloss_koine TEXT,
      inflection_class TEXT NOT NULL,
      dialect_scope TEXT NOT NULL,
      attestation TEXT NOT NULL,
      source_flags TEXT NOT NULL,
      frequency_rank INTEGER NOT NULL,
      metadata_json TEXT
    );

    CREATE TABLE nominal_paradigm_specs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lemma_id TEXT NOT NULL,
      stem TEXT NOT NULL,
      bare_stem TEXT NOT NULL,
      declension_template TEXT NOT NULL,
      gender TEXT,
      genitive TEXT,
      accent_profile TEXT,
      is_two_ending INTEGER NOT NULL DEFAULT 0,
      is_contract INTEGER NOT NULL DEFAULT 0,
      dialect_notes TEXT
    );

    CREATE TABLE verb_tense_stems (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lemma_id TEXT NOT NULL,
      slot INTEGER NOT NULL,
      stem_form TEXT NOT NULL,
      bare_stem TEXT NOT NULL,
      stem_class TEXT NOT NULL,
      is_deponent INTEGER NOT NULL DEFAULT 0,
      is_contract INTEGER NOT NULL DEFAULT 0,
      is_athematic INTEGER NOT NULL DEFAULT 0,
      preverb TEXT,
      simplex_bare TEXT,
      dialect_tag TEXT,
      source TEXT NOT NULL
    );

    CREATE TABLE irregular_forms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bare_form TEXT NOT NULL,
      accented_form TEXT NOT NULL,
      lemma_bare TEXT NOT NULL,
      lemma_id TEXT,
      pos TEXT NOT NULL,
      morph_label TEXT NOT NULL,
      morph_features_json TEXT NOT NULL,
      dialect TEXT NOT NULL,
      source TEXT NOT NULL
    );
  `);

  const insertLemma = db.prepare(`
    INSERT INTO lemmas (
      id, headword, bare_headword, betacode_key, part_of_speech, completeness,
      gloss_classical, gloss_koine, inflection_class, dialect_scope, attestation,
      source_flags, frequency_rank, metadata_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertNomSpec = db.prepare(`
    INSERT INTO nominal_paradigm_specs (
      lemma_id, stem, bare_stem, declension_template, gender, genitive,
      accent_profile, is_two_ending, is_contract, dialect_notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertVerbStem = db.prepare(`
    INSERT INTO verb_tense_stems (
      lemma_id, slot, stem_form, bare_stem, stem_class, is_deponent,
      is_contract, is_athematic, preverb, simplex_bare, dialect_tag, source
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertIrreg = db.prepare(`
    INSERT INTO irregular_forms (
      bare_form, accented_form, lemma_bare, lemma_id, pos, morph_label,
      morph_features_json, dialect, source
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const bareToLemmaId = new Map<string, string>();
  const stats = {
    totalLemmas: 0,
    fullParadigmNominals: 0,
    fullParadigmVerbs: 0,
    partialParadigmVerbs: 0,
    glossOnlyLemmas: 0,
    indeclinableLemmas: 0,
    koineTaggedLemmas: 0,
    nominalSpecs: 0,
    verbStems: 0,
    irregularForms: 0,
  };

  db.exec('BEGIN');
  try {
    for (const entry of finalEntries) {
      let completeness: 'full-paradigm' | 'partial-paradigm' | 'gloss-only' | 'indeclinable';
      if (entry.partOfSpeech === 'indeclinable' || entry.isIndeclinableHint) {
        entry.partOfSpeech = 'indeclinable';
        completeness = 'indeclinable';
        stats.indeclinableLemmas++;
      } else if (entry.partOfSpeech === 'verb') {
        if (entry.verbStems.length > 0) {
          const primary = entry.verbStems.find((s) => s.slot === 1) ?? entry.verbStems[0];
          const isRegularFullClass = [
            'contract_ew', 'contract_aw', 'contract_ow', 'izw', 'azw', 'uzw', 'euw',
            'w_regular', 'liquid_ainw', 'liquid_unw', 'liquid_airw', 'liquid_eirw',
            'liquid_allw', 'liquid_ellw', 'liquid_einw', 'liquid_urw', 'liquid_ullw',
            'ss_velar', 'ptw_labial', 'numi', 'compound_link',
          ].includes(primary.stemClass);
          const attestedSlots = new Set(entry.verbStems.map((s) => s.slot));
          if (isRegularFullClass || attestedSlots.size >= 3) {
            completeness = 'full-paradigm';
            stats.fullParadigmVerbs++;
          } else {
            completeness = 'partial-paradigm';
            stats.partialParadigmVerbs++;
          }
        } else {
          completeness = 'gloss-only';
          stats.glossOnlyLemmas++;
        }
      } else {
        if (entry.nominalSpecs.length > 0) {
          completeness = 'full-paradigm';
          stats.fullParadigmNominals++;
        } else {
          completeness = 'gloss-only';
          stats.glossOnlyLemmas++;
        }
      }

      if (entry.sources.has('morphgnt') || entry.sources.has('abbott-smith')) {
        stats.koineTaggedLemmas++;
      }

      // Compute frequency rank (lower = higher priority in search)
      let rank = 50000;
      const hasGloss = Boolean(entry.glossClassical || entry.glossKoine);
      if (entry.occurrencesNT > 0) {
        rank = Math.max(100, 5000 - Math.min(4800, entry.occurrencesNT * 4));
      } else if (entry.sources.has('morphgnt') || entry.sources.has('abbott-smith')) {
        rank = 6500 + Math.min(4000, entry.bareHeadword.length * 250);
      } else if (entry.isMiddleLiddell && (completeness === 'full-paradigm' || completeness === 'partial-paradigm')) {
        rank = 12000 + Math.min(8000, entry.bareHeadword.length * 400);
      } else if (entry.isMiddleLiddell) {
        rank = 24000 + Math.min(6000, entry.bareHeadword.length * 300);
      } else if (hasGloss) {
        rank = 32000;
      } else if (completeness === 'full-paradigm' || completeness === 'partial-paradigm') {
        rank = 42000 + Math.min(5000, entry.bareHeadword.length * 250);
      } else {
        rank = 48000 + Math.min(5000, entry.bareHeadword.length * 250);
      }

      const disambig =
        entry.headword.startsWith('-') || entry.headword.endsWith('-') ? entry.headword : '';
      const id = makeLemmaId(entry.partOfSpeech, entry.bareHeadword, disambig);
      const sourceFlags = [...entry.sources].sort().join(',');
      const metaObj: Record<string, unknown> = {};
      if (entry.macronizedHeadword) metaObj.macronizedHeadword = toCombiningVowelLengths(entry.macronizedHeadword);
      if (entry.fullCitation) metaObj.fullCitation = toCombiningVowelLengths(entry.fullCitation);
      if (entry.occurrencesNT > 0) metaObj.occurrencesNT = entry.occurrencesNT;
      if (entry.mounceMorphcat) metaObj.mounceMorphcat = entry.mounceMorphcat;
      if (entry.subPosLabel) metaObj.subPosLabel = entry.subPosLabel;
      if (entry.semanticTag) metaObj.semanticTag = entry.semanticTag;
      if (entry.morpheusClasses.size > 0) metaObj.morpheusClasses = [...entry.morpheusClasses].slice(0, 6);

      insertLemma.run(
        id,
        toCombiningVowelLengths(entry.headword),
        entry.bareHeadword,
        toBetaSearchKey(entry.bareHeadword),
        entry.partOfSpeech,
        completeness,
        entry.glossClassical ? toCombiningVowelLengths(entry.glossClassical) : null,
        entry.glossKoine ? toCombiningVowelLengths(entry.glossKoine) : null,
        formatInflectionClassLabel(entry),
        entry.dialectScope,
        entry.attestation,
        sourceFlags,
        rank,
        Object.keys(metaObj).length > 0 ? JSON.stringify(metaObj) : null,
      );

      if (!bareToLemmaId.has(`${entry.partOfSpeech}:${entry.bareHeadword}`)) {
        bareToLemmaId.set(`${entry.partOfSpeech}:${entry.bareHeadword}`, id);
      }
      if (!bareToLemmaId.has(entry.bareHeadword)) {
        bareToLemmaId.set(entry.bareHeadword, id);
      }

      for (const spec of entry.nominalSpecs.slice(0, 3)) {
        insertNomSpec.run(
          id,
          toCombiningVowelLengths(spec.stem),
          spec.bareStem,
          spec.declensionTemplate,
          spec.gender,
          toCombiningVowelLengths(spec.genitive),
          spec.accentProfile,
          spec.isTwoEnding,
          spec.isContract,
          spec.dialectNotes,
        );
        stats.nominalSpecs++;
      }

      for (const vs of entry.verbStems.slice(0, 12)) {
        insertVerbStem.run(
          id,
          vs.slot,
          toCombiningVowelLengths(vs.stemForm),
          vs.bareStem,
          vs.stemClass,
          vs.isDeponent,
          vs.isContract,
          vs.isAthematic,
          vs.preverb ? toCombiningVowelLengths(vs.preverb) : null,
          vs.simplexBare || null,
          vs.dialectTag,
          vs.source,
        );
        stats.verbStems++;
      }

      stats.totalLemmas++;
    }

    for (const ir of irregularRows) {
      const lemmaId =
        bareToLemmaId.get(`${ir.pos}:${ir.lemmaBare}`) ??
        bareToLemmaId.get(ir.lemmaBare) ??
        null;
      insertIrreg.run(
        ir.bareForm,
        toCombiningVowelLengths(ir.accentedForm),
        ir.lemmaBare,
        lemmaId,
        ir.pos,
        ir.morphLabel,
        ir.morphFeaturesJson,
        ir.dialect,
        ir.source,
      );
      stats.irregularForms++;
    }

    const insertMeta = db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');
    insertMeta.run('builtAt', new Date().toISOString());
    insertMeta.run('schemaVersion', '1.2.0');
    insertMeta.run('stats', JSON.stringify(stats));
    insertMeta.run(
      'sources',
      JSON.stringify([
        'Middle Liddell (Perseus Digital Library, CC BY-SA 3.0 US)',
        'Perseus Morpheus Greek stemlib & irreg (CC BY-SA 3.0 US)',
        'MorphGNT morphological-lexicon (CC BY-SA / MIT)',
        'Abbott-Smith Manual Greek Lexicon (Public Domain / CC0)',
      ]),
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  console.log('Creating SQLite B-tree indexes & compacting…');
  db.exec(`
    CREATE INDEX idx_lemmas_bare ON lemmas(bare_headword);
    CREATE INDEX idx_lemmas_beta ON lemmas(betacode_key);
    CREATE INDEX idx_lemmas_pos_rank ON lemmas(part_of_speech, frequency_rank);
    CREATE INDEX idx_lemmas_rank ON lemmas(frequency_rank);
    CREATE INDEX idx_nom_lemma ON nominal_paradigm_specs(lemma_id);
    CREATE INDEX idx_nom_bare_stem ON nominal_paradigm_specs(bare_stem);
    CREATE INDEX idx_verb_lemma ON verb_tense_stems(lemma_id);
    CREATE INDEX idx_verb_bare_stem ON verb_tense_stems(bare_stem);
    CREATE INDEX idx_irreg_bare ON irregular_forms(bare_form);
    VACUUM;
  `);

  db.close();

  const sizeMb = (fs.statSync(DB_PATH).size / (1024 * 1024)).toFixed(2);
  console.log('\n✅ Built data/lexicon.sqlite successfully!');
  console.log(`   File size:                ${sizeMb} MB`);
  console.log(`   Total unique lemmas:      ${stats.totalLemmas.toLocaleString()}`);
  console.log(`   Full-paradigm nominals:   ${stats.fullParadigmNominals.toLocaleString()}`);
  console.log(`   Full-paradigm verbs:      ${stats.fullParadigmVerbs.toLocaleString()}`);
  console.log(`   Partial-paradigm verbs:   ${stats.partialParadigmVerbs.toLocaleString()}`);
  console.log(`   Indeclinable lemmas:      ${stats.indeclinableLemmas.toLocaleString()}`);
  console.log(`   Gloss-only rare lemmas:   ${stats.glossOnlyLemmas.toLocaleString()}`);
  console.log(`   Koine/NT-enriched lemmas: ${stats.koineTaggedLemmas.toLocaleString()}`);
  console.log(`   Nominal paradigm specs:   ${stats.nominalSpecs.toLocaleString()}`);
  console.log(`   Verb tense stems/links:   ${stats.verbStems.toLocaleString()}`);
  console.log(`   Compact irregular forms:  ${stats.irregularForms.toLocaleString()}`);
}

main().catch((err) => {
  console.error('ETL failed:', err);
  process.exit(1);
});
