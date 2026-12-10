/**
 * superpermutation.ts - Greedy shortest common superstring of permutations.
 *
 * A superpermutation of n symbols is one string that contains every
 * permutation of those symbols as a substring. The greedy construction keeps
 * the permutation whose prefix overlaps the longest suffix of the current
 * string and appends only the non-overlapping tail. It is not always optimal,
 * but it is simple, deterministic, and always valid.
 *
 *   Time:  O((n!)² · n) for n symbols
 *   Space: O(n! · n) for the permutation list
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** Every permutation of the symbols, in lexicographic order. */
function permutations(symbols: string[]): string[] {
    if (symbols.length <= 1) return [symbols.join("")];
    const result: string[] = [];
    symbols.forEach((symbol, index) => {
        const rest = symbols.slice(0, index).concat(symbols.slice(index + 1));
        for (const tail of permutations(rest)) result.push(symbol + tail);
    });
    return result;
}

/** Length of the longest suffix of `text` that is a prefix of `word`. */
function overlap(text: string, word: string): number {
    for (let length = Math.min(text.length, word.length); length >= 1; length -= 1) {
        if (text.endsWith(word.slice(0, length))) return length;
    }
    return 0;
}

function paint(text: string, overlapLength: number, appended: number): VisualEntity[] {
    return makeCharacters(text).map((entity) => {
        const index = Number(entity.metadata["index"]);
        const fromEnd = text.length - index;
        let state: EntityState = "sorted";
        if (fromEnd <= appended) state = "comparing";
        else if (fromEnd <= appended + overlapLength) state = "highlight";
        return { ...entity, state };
    });
}

/**
 * The greedy superpermutation generator.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const requested = typeof task.n === "number" ? Math.trunc(task.n) : 4;
    const n = Math.max(1, Math.min(5, requested));
    const symbols = Array.from({ length: n }, (_, index) => String(index + 1));

    let step = 0;
    let result = "";
    let chosen = "";
    let overlapLength = 0;
    let appended = 0;
    let remaining: string[] = [];

    const frame = (description: string, codeLineNumber: number): VisualFrame => ({
        stepNumber: step,
        entities: paint(result.length > 0 ? result : symbols.join(""), overlapLength, appended),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: {
            n,
            length: result.length,
            remaining: remaining.length,
            chosen,
            overlap: overlapLength,
            result,
        },
    });

    remaining = permutations(symbols);
    yield frame(`Enumerate all ${remaining.length} permutation(s) of ${symbols.join("")}.`, 0);
    step += 1;

    result = remaining[0] ?? "";
    remaining = remaining.slice(1);
    chosen = result;
    overlapLength = 0;
    appended = result.length;
    yield frame(`Start with "${result}" and remove it from the list.`, 1);
    step += 1;

    while (remaining.length > 0) {
        yield frame(`${remaining.length} permutation(s) left to cover.`, 2);
        step += 1;

        let bestIndex = 0;
        let bestOverlap = -1;
        remaining.forEach((candidate, index) => {
            const shared = overlap(result, candidate);
            if (shared > bestOverlap) {
                bestOverlap = shared;
                bestIndex = index;
            }
        });
        chosen = remaining[bestIndex] ?? "";
        overlapLength = bestOverlap;
        yield frame(`"${chosen}" shares a suffix of length ${overlapLength} with the result.`, 3);
        step += 1;

        const tail = chosen.slice(overlapLength);
        appended = tail.length;
        result += tail;
        yield frame(
            tail.length > 0
                ? `Append "${tail}" to reach length ${result.length}.`
                : `"${chosen}" is already covered, so append nothing.`,
            4,
        );
        step += 1;

        remaining.splice(bestIndex, 1);
        overlapLength = 0;
        appended = 0;
        yield frame(`Remove "${chosen}"; ${remaining.length} permutation(s) remain.`, 5);
        step += 1;
    }

    yield frame(`Return a superpermutation of length ${result.length}.`, 6);
}

/** The superpermutation module, registered with the engine. */
const module: AlgorithmModule = {
    id: "superpermutation",
    name: "Superpermutation",
    category: "string",
    complexity: { time: "O((n!)² · n)", space: "O(n! · n)" },
    defaultInput: { n: 4 },
    visualType: "text",
    run,
    pseudocode: [
        "list every permutation of the n symbols",
        "start the string with one permutation and remove it",
        "while permutations remain",
        "find the one whose prefix overlaps the longest suffix",
        "append the non-overlapping tail",
        "remove it from the list",
        "return the string",
    ],
    education: {
        intuition:
            "A superpermutation packs all permutations into the fewest characters by letting the end of one permutation serve as the start of the next. Greedily choosing the largest overlap is the intuitive way to avoid repeating characters.",
        invariants: [
            "Every permutation removed from the list is a substring of the current string.",
            "The string only grows by appending characters.",
            "The chosen permutation has the maximum suffix-prefix overlap among those left.",
        ],
        correctness:
            "The initial permutation is trivially covered. When a permutation is removed, its overlap with the current suffix means the missing tail completes it as a substring, so the covered set grows by exactly that permutation. When the list is empty every permutation has been covered, which is the definition of a superpermutation.",
        complexityRationale:
            "There are n! permutations. Each step scans the remaining list, computes an overlap of up to n comparisons per candidate, and appends at most n characters, giving the quadratic-in-n! bound. The permutation list dominates memory.",
        uses: [
            "Studying permutation packing and combinatorics",
            "Constructing de Bruijn-like covering sequences",
            "Teaching greedy heuristics and their non-optimality",
        ],
        references: [
            "Ashlock and Tillotson, Construction of short superpatterns, 1993",
            "Houston, Pantone, Vasiu, Shortest superpermutations and the traveling salesman problem, 2018",
        ],
        workedExample:
            'For n = 2 the permutations are "12" and "21". Starting from "12", the best overlap with "21" is "2", so append "1" and finish with "121", which contains both.',
    },
};

export default module;
