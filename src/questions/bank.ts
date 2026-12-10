import { categories } from "../engine/board";
import type { Category } from "../engine/board";
import type {
  DigitalQuestion,
  Difficulty,
  GameDifficulty,
  GameState,
} from "../engine/game";
import type { RandomSource } from "../engine/random";
import pilot from "../../data/questions/pilot-fr.json";

export type Reference = Readonly<{ url: string; title: string }>;
export type BankQuestion = Omit<DigitalQuestion, "source" | "references"> &
  Readonly<{
    references: readonly Reference[];
    tags: readonly string[];
    language: "fr";
    verifiedAt: string;
    provenance: string;
  }>;
export type QuestionPack = Readonly<{
  schemaVersion: 1;
  id: string;
  version: number;
  title: string;
  language: "fr";
  license: string;
  provenance: string;
  questions: readonly BankQuestion[];
}>;
export type ReportReason = "error" | "ambiguity" | "difficulty";
export type Report = Readonly<{ id: string; reason: ReportReason }>;
export type Library = Readonly<{
  packs: readonly QuestionPack[];
  used: Readonly<Record<string, number>>;
  nextSequence: number;
  reports: readonly Report[];
}>;
const nonblank = (v: unknown): v is string =>
  typeof v === "string" && v.trim().length > 0;
const positive = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v > 0;
const idValid = (v: unknown): v is string =>
  nonblank(v) &&
  /^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(v) &&
  !["constructor", "prototype", "__proto__", "toString", "valueOf"].includes(v);
const strings = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every(nonblank);
function assert(v: unknown): asserts v {
  if (!v) throw Error("Banque de questions invalide ou incompatible");
}
export function validatePack(value: unknown): QuestionPack {
  assert(value && typeof value === "object");
  const p = value as QuestionPack;
  assert(
    p.schemaVersion === 1 &&
      idValid(p.id) &&
      positive(p.version) &&
      nonblank(p.title) &&
      p.language === "fr" &&
      nonblank(p.license) &&
      nonblank(p.provenance) &&
      Array.isArray(p.questions) &&
      p.questions.length > 0,
  );
  const ids = new Set<string>();
  const prompts = new Set<string>();
  for (const q of p.questions as readonly BankQuestion[]) {
    assert(
      q &&
        idValid(q.id) &&
        !ids.has(q.id) &&
        categories.includes(q.category) &&
        [1, 2, 3].includes(q.difficulty) &&
        nonblank(q.prompt) &&
        nonblank(q.answer) &&
        strings(q.variants) &&
        strings(q.tags) &&
        q.language === "fr" &&
        nonblank(q.provenance) &&
        /^\d{4}-\d{2}-\d{2}$/.test(q.verifiedAt) &&
        !Number.isNaN(Date.parse(q.verifiedAt)) &&
        (q.explanation === undefined || nonblank(q.explanation)),
    );
    assert(
      Array.isArray(q.references) &&
        q.references.length > 0 &&
        q.references.every(
          (r) =>
            r &&
            nonblank(r.title) &&
            nonblank(r.url) &&
            /^https:\/\//.test(r.url),
        ),
    );
    const prompt = q.prompt
      .normalize("NFKC")
      .trim()
      .toLocaleLowerCase("fr")
      .replace(/\s+/g, " ");
    assert(!prompts.has(prompt));
    prompts.add(prompt);
    ids.add(q.id);
  }
  return p;
}
export const bundledPack = validatePack(pilot);
export const emptyLibrary = (): Library => ({
  packs: [],
  used: {},
  nextSequence: 1,
  reports: [],
});
const packs = (l: Library) => [bundledPack, ...l.packs];
export const questions = (l: Library) => packs(l).flatMap((p) => p.questions);
export function importPack(l: Library, value: unknown): Library {
  const p = validatePack(value);
  const old = packs(l).find((x) => x.id === p.id);
  if (old) {
    assert(JSON.stringify(old) === JSON.stringify(p));
    return l;
  }
  const existing = questions(l);
  assert(
    p.questions.every(
      (q) =>
        !existing.some(
          (x) =>
            x.id === q.id ||
            x.prompt.normalize("NFKC").trim().toLocaleLowerCase("fr") ===
              q.prompt.normalize("NFKC").trim().toLocaleLowerCase("fr"),
        ),
    ),
  );
  return { ...l, packs: [...l.packs, p] };
}
export function validateLibrary(value: unknown): Library {
  assert(value && typeof value === "object");
  const l = value as Library;
  assert(
    Array.isArray(l.packs) &&
      l.used &&
      typeof l.used === "object" &&
      !Array.isArray(l.used) &&
      positive(l.nextSequence) &&
      Array.isArray(l.reports),
  );
  let checked = emptyLibrary();
  for (const p of l.packs) {
    const next = importPack(checked, p);
    assert(next !== checked);
    checked = next;
  }
  const ids = new Set(questions(checked).map((q) => q.id));
  const seqs = Object.values(l.used);
  assert(
    Object.entries(l.used).every(
      ([id, seq]) => ids.has(id) && positive(seq) && seq < l.nextSequence,
    ) && new Set(seqs).size === seqs.length,
  );
  assert(
    l.reports.every(
      (r) =>
        r &&
        ids.has(r.id) &&
        ["error", "ambiguity", "difficulty"].includes(r.reason),
    ) &&
      new Set(l.reports.map((r) => r.id + ":" + r.reason)).size ===
        l.reports.length,
  );
  return l;
}
export function recordUsage(l: Library, id: string): Library {
  assert(questions(l).some((q) => q.id === id));
  return {
    ...l,
    used: { ...l.used, [id]: l.nextSequence },
    nextSequence: l.nextSequence + 1,
  };
}
export function reportQuestion(
  l: Library,
  id: string,
  reason: ReportReason,
): Library {
  assert(
    questions(l).some((q) => q.id === id) &&
      ["error", "ambiguity", "difficulty"].includes(reason),
  );
  if (l.reports.some((r) => r.id === id && r.reason === reason)) return l;
  return { ...l, reports: [...l.reports, { id, reason }] };
}
export const resetHistory = (l: Library): Library => ({ ...l, used: {} });
function uniform(n: number, random: RandomSource): number {
  const limit = 2 ** 32 - (2 ** 32 % n);
  for (;;) {
    const v = random();
    if (!Number.isInteger(v) || v < 0 || v >= 2 ** 32)
      throw Error("Invalid random word");
    if (v < limit) return v % n;
  }
}
function snapshot(q: BankQuestion): DigitalQuestion {
  const {
    id,
    category,
    difficulty,
    prompt,
    answer,
    variants,
    explanation,
    references,
  } = q;
  return {
    source: "digital",
    id,
    category,
    difficulty,
    prompt,
    answer,
    variants,
    ...(explanation ? { explanation } : {}),
    references: references.map((r) => r.url),
  };
}
export function drawQuestion(
  l: Library,
  category: Category,
  difficulty: GameDifficulty,
  reserved: ReadonlySet<string>,
  random: RandomSource,
): DigitalQuestion | null {
  const eligible = questions(l).filter(
    (q) =>
      q.category === category &&
      (difficulty === "mixed" || q.difficulty === difficulty) &&
      !reserved.has(q.id) &&
      !l.reports.some((r) => r.id === q.id),
  );
  if (!eligible.length) return null;
  const unseen = eligible.filter((q) => !Object.hasOwn(l.used, q.id));
  if (!unseen.length)
    return snapshot(
      eligible.reduce((a, b) => (l.used[a.id]! < l.used[b.id]! ? a : b)),
    );
  let pool = unseen;
  if (difficulty === "mixed") {
    const groups = ([1, 2, 3] as const)
      .map((d, i) => ({ d, weight: [30, 40, 30][i]! }))
      .filter((g) => unseen.some((q) => q.difficulty === g.d));
    const word = random();
    if (!Number.isInteger(word) || word < 0 || word >= 2 ** 32)
      throw Error("Invalid random word");
    let pick = (word / 2 ** 32) * groups.reduce((s, g) => s + g.weight, 0);
    let level: Difficulty = groups.at(-1)!.d;
    for (const g of groups) {
      if (pick < g.weight) {
        level = g.d;
        break;
      }
      pick -= g.weight;
    }
    pool = unseen.filter((q) => q.difficulty === level);
  }
  return snapshot(pool[uniform(pool.length, random)]!);
}
export function drawCard(
  l: Library,
  difficulty: GameDifficulty,
  reserved: ReadonlySet<string>,
  random: RandomSource,
  id: string,
): { source: "digital"; id: string; questions: DigitalQuestion[] } | null {
  const selected: DigitalQuestion[] = [];
  for (const category of categories) {
    const q = drawQuestion(l, category, difficulty, reserved, random);
    if (!q) return null;
    selected.push(q);
  }
  return { source: "digital", id, questions: selected };
}
export function reservedQuestions(games: readonly GameState[]): Set<string> {
  const ids = new Set<string>();
  for (const g of games) {
    const s = g.stage;
    if ("card" in s && s.card.source === "digital")
      for (const q of s.card.questions)
        if (!(q.category in s.results)) ids.add(q.id);
  }
  return ids;
}
