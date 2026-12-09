/**
 * shortest-common-superstring.ts - Greedy Shortest Common Superstring.
 *
 * Given a set of words, find a short string containing all of them. The exact
 * problem is NP-hard, so this teaching version uses the classic greedy rule:
 * repeatedly merge the ordered pair with the largest suffix-prefix overlap.
 * Every merge reduces the number of words by one, and the final string is a
 * valid superstring whose length is never worse than plain concatenation.
 *
 *   Time:  O(n^3 * L) for n words of maximum length L
 *   Space: O(total length)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function grid(words: string[], active: number[] = []): VisualEntity[] {
    const cells: VisualEntity[] = [];
    words.forEach((word, row) => {
        for (let col = 0; col < word.length; col += 1) {
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: word[col] as string,
                value: word[col] as string,
                state: (active.includes(row) ? "active" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, word: row },
            });
        }
    });
    if (cells.length === 0) {
        cells.push({
            id: "cell-empty",
            type: "cell" as const,
            label: "empty",
            value: "",
            state: "idle" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: 0 },
        });
    }
    return cells;
}

/** Longest k such that a's suffix of length k equals b's prefix of length k. */
function overlap(a: string, b: string): number {
    const max = Math.min(a.length, b.length);
    for (let k = max; k > 0; k -= 1) {
        if (a.slice(a.length - k) === b.slice(0, k)) return k;
    }
    return 0;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { words?: unknown } | null) ?? {};
    const initial = Array.isArray(task.words)
        ? task.words.filter((word): word is string => typeof word === "string")
        : ["ABC", "BCA", "CAB"];
    let words = initial.slice();
    let step = 0;

    yield {
        stepNumber: step,
        entities: grid(words),
        edges: [],
        description: `Start with ${words.length} word(s): ${words.map((word) => `"${word}"`).join(", ")}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: Math.max(1, words.length), cols: Math.max(1, ...words.map((w) => w.length)), words: words.slice(), merges: 0 },
    };
    step += 1;

    let merges = 0;
    while (words.length > 1) {
        yield {
            stepNumber: step,
            entities: grid(words),
            edges: [],
            description: `${words.length} words remain; look for the best overlap to merge.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { rows: words.length, cols: Math.max(...words.map((w) => w.length)), words: words.slice(), merges },
        };
        step += 1;

        let bestI = 0;
        let bestJ = 1;
        let best = overlap(words[0] as string, words[1] as string);
        for (let i = 0; i < words.length; i += 1) {
            for (let j = 0; j < words.length; j += 1) {
                if (i === j) continue;
                const value = overlap(words[i] as string, words[j] as string);
                if (value > best) {
                    best = value;
                    bestI = i;
                    bestJ = j;
                }
            }
        }

        yield {
            stepNumber: step,
            entities: grid(words, [bestI, bestJ]),
            edges: [],
            description: `Largest suffix-prefix overlap is ${best} between "${words[bestI]}" and "${words[bestJ]}".`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { rows: words.length, cols: Math.max(...words.map((w) => w.length)), best, i: bestI, j: bestJ, merges },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: grid(words, [bestI, bestJ]),
            edges: [],
            description: `Choose rows ${bestI} and ${bestJ} for the merge.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { rows: words.length, cols: Math.max(...words.map((w) => w.length)), best, i: bestI, j: bestJ, merges },
        };
        step += 1;

        const merged = (words[bestI] as string) + (words[bestJ] as string).slice(best);
        yield {
            stepNumber: step,
            entities: grid(words, [bestI, bestJ]),
            edges: [],
            description: `Joining on the ${best}-character overlap gives "${merged}".`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { rows: words.length, cols: Math.max(...words.map((w) => w.length)), merged, merges },
        };
        step += 1;

        const remaining = words.filter((_, index) => index !== bestI && index !== bestJ);
        remaining.push(merged);
        words = remaining;
        merges += 1;
        yield {
            stepNumber: step,
            entities: grid(words),
            edges: [],
            description: `Replace the pair with the merged word; ${words.length} word(s) remain.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { rows: words.length, cols: Math.max(...words.map((w) => w.length)), words: words.slice(), merges },
        };
        step += 1;
    }

    const result = words[0] ?? "";
    yield {
        stepNumber: step,
        entities: grid(words),
        edges: [],
        description: `Done: the superstring is "${result}" with length ${result.length} after ${merges} merge(s).`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            rows: Math.max(1, words.length),
            cols: Math.max(1, result.length),
            result,
            length: result.length,
            merges,
            containsAll: initial.every((word) => result.includes(word)),
        },
    };
}

const module: AlgorithmModule = {
    id: "shortest-common-superstring",
    name: "Shortest Common Superstring (Greedy)",
    category: "string",
    complexity: { time: "O(n^3 * L)", space: "O(total length)" },
    defaultInput: { words: ["ABC", "BCA", "CAB"] },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the list of words",
        "while more than one word remains:",
        "for every ordered pair, compute the longest suffix-prefix overlap",
        "choose the pair with the largest overlap",
        "merge the pair by joining on the overlap",
        "replace the two words with the merged word",
        "done: the single remaining word is the superstring",
    ],
    education: {
        intuition:
            "If two words share a tail and a head, printing them once with the shared part collapsed loses characters. Greedily merging the pair with the biggest overlap makes each step save as much as possible. It is not guaranteed optimal, but it is fast and usually close.",
        invariants: [
            "Every current word is a substring of the final merged string.",
            "Each merge reduces the word count by exactly one.",
            "The merged word contains both parents, so no input word is ever lost.",
        ],
        correctness:
            "The invariant is maintained because a merge concatenates the first word with the non-overlapping tail of the second, which contains both as substrings, and replacing them by the merge preserves every earlier containment. When one word remains it contains all originals. Greedy can miss the true optimum: choosing a locally largest overlap may block a better global arrangement, so the result is a valid superstring, not necessarily a shortest one.",
        complexityRationale:
            "There are n-1 merges and each scans O(n^2) ordered pairs, with an overlap computation costing up to O(L) character comparisons, for O(n^3 * L) time. Storing the current words costs O(total length).",
        uses: [
            "Assembling DNA reads into contigs",
            "Building compact dictionaries of overlapping tokens",
            "Teaching the gap between greedy heuristics and exact optimization",
        ],
        references: [
            "Gallant, Maier, and Storer, On Finding Minimal Length Superstrings, Journal of Computer and System Sciences, 1980",
            "Blum, Tromp, and Yannakakis, Linear Approximation of Shortest Superstrings, 1994",
        ],
        workedExample:
            'For ["ABC", "BCA", "CAB"], the first merge joins ABC and BCA on BC to give ABCA. The remaining CAB and ABCA share CA, so the final string is CABCA of length 5, which contains all three original words.',
    },
};

export default module;
