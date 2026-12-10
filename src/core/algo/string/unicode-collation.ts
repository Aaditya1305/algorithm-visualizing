/**
 * unicode-collation.ts - Multi-level string collation.
 *
 * Collation orders text the way a reader expects rather than by code point.
 * Each character contributes a primary weight (the base letter), a secondary
 * weight (an accent), and a tertiary weight (case). Strings are compared level
 * by level, so "cafe" and "café" tie on the primary level and separate only on
 * the secondary one. This is the core idea of the Unicode Collation Algorithm.
 *
 *   Time:  O(n · k · log k) for k strings of length n with insertion sort
 *   Space: O(n · k) for the keys
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface Weights {
    primary: number;
    secondary: number;
    tertiary: number;
}

interface CollationKey {
    primary: number[];
    secondary: number[];
    tertiary: number[];
}

type Level = "primary" | "secondary" | "tertiary" | "equal";

const LETTERS = "abcdefghijklmnopqrstuvwxyz";
const BASE = new Map<string, number>(
    [...LETTERS].map((letter, index) => [letter, index + 1] as [string, number]),
);

/** Accented letters share a base letter and gain a secondary weight. */
const ACCENTS: Record<string, { base: string; secondary: number }> = {
    "á": { base: "a", secondary: 1 },
    "à": { base: "a", secondary: 2 },
    "â": { base: "a", secondary: 3 },
    "ä": { base: "a", secondary: 4 },
    "é": { base: "e", secondary: 1 },
    "è": { base: "e", secondary: 2 },
    "ê": { base: "e", secondary: 3 },
    "í": { base: "i", secondary: 1 },
    "ñ": { base: "n", secondary: 1 },
    "ó": { base: "o", secondary: 1 },
    "ö": { base: "o", secondary: 2 },
    "ú": { base: "u", secondary: 1 },
    "ü": { base: "u", secondary: 2 },
};

/**
 * Collation weights of a single character.
 *
 * @param char One character.
 * @returns Its primary, secondary, and tertiary weights.
 */
function weightOf(char: string): Weights {
    const lower = char.toLowerCase();
    const accent = ACCENTS[lower];
    const base = accent ? accent.base : lower;
    const primary = BASE.get(base);
    if (primary !== undefined) {
        return { primary, secondary: accent ? accent.secondary : 0, tertiary: char === lower ? 0 : 1 };
    }
    if (char === " ") return { primary: 27, secondary: 0, tertiary: 0 };
    const code = char.codePointAt(0) ?? 0;
    return { primary: 100 + code, secondary: 0, tertiary: 0 };
}

/**
 * Build the three-level collation key of a string.
 *
 * @param text The string.
 * @returns Its primary, secondary, and tertiary weight sequences.
 */
function collationKey(text: string): CollationKey {
    const elements = text.split("").map(weightOf);
    return {
        primary: elements.map((element) => element.primary).filter((weight) => weight !== 0),
        secondary: elements.map((element) => element.secondary).filter((weight) => weight !== 0),
        tertiary: elements.map((element) => element.tertiary).filter((weight) => weight !== 0),
    };
}

/** Lexicographic comparison of two weight sequences, shorter prefix first. */
function compareArrays(a: number[], b: number[]): number {
    const length = Math.min(a.length, b.length);
    for (let i = 0; i < length; i += 1) {
        const x = a[i] ?? 0;
        const y = b[i] ?? 0;
        if (x !== y) return x < y ? -1 : 1;
    }
    if (a.length === b.length) return 0;
    return a.length < b.length ? -1 : 1;
}

/**
 * Compare two strings level by level.
 *
 * @param a First string.
 * @param b Second string.
 * @returns The sign of the comparison and the level that decided it.
 */
function compareDetailed(a: string, b: string): { order: number; level: Level } {
    const ka = collationKey(a);
    const kb = collationKey(b);
    let order = compareArrays(ka.primary, kb.primary);
    if (order !== 0) return { order, level: "primary" };
    order = compareArrays(ka.secondary, kb.secondary);
    if (order !== 0) return { order, level: "secondary" };
    order = compareArrays(ka.tertiary, kb.tertiary);
    if (order !== 0) return { order, level: "tertiary" };
    return { order: 0, level: "equal" };
}

/**
 * The collation generator.
 *
 * @param input `{ strings }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { strings?: string[] } | null) ?? {};
    const list = Array.isArray(task.strings) && task.strings.length > 0
        ? task.strings.map((text) => String(text))
        : ["cafe", "café", "Cafe", "cafeteria", "cafe"];

    let step = 0;
    let comparing: [number, number] = [-1, -1];
    let level: Level = "primary";
    let item = "";
    let sortedCount = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const rows = list.map((text, row) => {
            const state: EntityState = row === comparing[0] || row === comparing[1]
                ? "comparing"
                : row < sortedCount
                    ? "sorted"
                    : "idle";
            return makeCharacters(text, `row-${row}`).map((entity) => ({ ...entity, state }));
        });
        return {
            stepNumber: step,
            entities: rows.flat() as VisualEntity[],
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta: { order: list.slice(), comparing, level, item, ...meta },
        };
    };

    yield frame(`Order ${list.length} string(s) by collation weight.`, 0);
    step += 1;

    for (const text of list.slice()) {
        const key = collationKey(text);
        yield frame(`Build the key for "${text}": primary [${key.primary}], secondary [${key.secondary}], tertiary [${key.tertiary}].`, 1, {
            key: { ...key },
        });
        step += 1;
    }

    for (let i = 1; i < list.length; i += 1) {
        item = list[i] ?? "";
        sortedCount = i;
        let j = i - 1;
        while (j >= 0) {
            const other = list[j] ?? "";
            const result = compareDetailed(other, item);
            comparing = [j, i];
            level = result.level;
            const line = result.level === "primary" ? 2 : result.level === "secondary" ? 3 : result.level === "tertiary" ? 4 : 5;
            yield frame(
                `Compare "${other}" with "${item}" at the ${result.level} level: ${result.order}.`,
                line,
                { order: result.order },
            );
            step += 1;
            if (result.order <= 0) break;
            list[j + 1] = other;
            j -= 1;
        }
        list[j + 1] = item;
        comparing = [-1, -1];
        sortedCount = i + 1;
        yield frame(`Place "${item}" at position ${j + 1}.`, 6);
        step += 1;
    }

    sortedCount = list.length;
    yield frame(`Return the ordered list: ${list.join(" | ")}.`, 7);
}

/** The collation module, registered with the engine. */
const module: AlgorithmModule = {
    id: "unicode-collation",
    name: "Unicode Collation",
    category: "string",
    complexity: { time: "O(n · k · log k)", space: "O(n · k)" },
    defaultInput: { strings: ["cafe", "café", "Cafe", "cafeteria", "cafe"] },
    visualType: "text",
    run,
    pseudocode: [
        "start with the list of strings to order",
        "for each string, build its key: primaries, then secondaries, then tertiaries",
        "compare two keys level by level, primary first",
        "if primaries tie, compare secondary weights",
        "if those tie, compare tertiary weights",
        "if all levels tie, the strings are equivalent",
        "place each string in sorted order",
        "return the ordered list",
    ],
    education: {
        intuition:
            "Humans expect accents and case to matter less than the underlying letters. Splitting each character into a base letter, an accent, and a case marker, then comparing those levels in order, reproduces that expectation and explains why 'resume' sorts near 'résumé'.",
        invariants: [
            "Every string keeps exactly one key with three weight sequences.",
            "The primary level ignores accents and case.",
            "The list stays a permutation of the input, and the sorted prefix is nondecreasing.",
        ],
        correctness:
            "The level-by-level comparison is a total preorder: it is reflexive, antisymmetric up to equivalence, and transitive because each level is a lexicographic comparison. Insertion sort moves each item left while it is strictly smaller than its neighbor, so it stops in the first position where the prefix is at most the item, which keeps the list sorted and stable.",
        complexityRationale:
            "Building a key costs one pass over a string. Insertion sort performs at most k(k-1)/2 comparisons, each comparing up to three sequences of length at most n, and storing all keys is linear in the total text.",
        uses: [
            "Sorting names, filenames, and dictionary entries for display",
            "Case-insensitive and accent-insensitive search",
            "Locale-aware ordering in databases and user interfaces",
        ],
        references: [
            "Davis, Duerst, and Suignard, Unicode Collation Algorithm (UTS #10)",
            "The Unicode Consortium, The Unicode Standard, collation chapter",
        ],
        workedExample:
            'Sorting "cafe", "café", "Cafe", "cafeteria", "cafe": the accents separate only after the base letters tie, so the result is "cafe", "cafe", "Cafe", "café", "cafeteria".',
    },
};

export default module;
