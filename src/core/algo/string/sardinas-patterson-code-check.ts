/**
 * sardinas-patterson-code-check.ts - Decide whether a code is uniquely decodable.
 *
 * A code is uniquely decodable when no string has two different
 * factorizations into codewords. Sardinas and Patterson answered this with a
 * sequence of dangling-suffix sets. The first set holds the suffixes left when
 * one codeword is a prefix of another. Each later set compares the previous
 * suffixes against the codewords: a codeword may extend a suffix, or a suffix
 * may extend a codeword. If the empty suffix ever appears, some string has two
 * factorizations. If the sequence repeats or empties without that happening,
 * the code is uniquely decodable. The suffix sets can only contain suffixes of
 * codewords, so the process always terminates.
 *
 *   Time:  O(t * s * c) for t sets, s suffixes per set, and c codewords
 *   Space: O(t * s) to keep the history for display
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Render the history of suffix sets as a grid, one row per set.
 *
 * @param history The suffix sets in order.
 * @param currentRow The row that was produced last.
 * @param verdict Optional final verdict used to color the result.
 * @returns Cell entities for the grid layout.
 */
function makeGrid(history: string[][], currentRow: number, verdict?: boolean): VisualEntity[] {
    const entities: VisualEntity[] = [];
    history.forEach((set, row) => {
        const items = set.length === 0 ? ["∅"] : set;
        items.forEach((item, col) => {
            let state: EntityState = row === currentRow ? "comparing" : "visited";
            if (verdict === false && item === "") state = "error";
            else if (verdict === true && row === history.length - 1) state = "sorted";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: item === "" ? "ε" : item,
                value: item,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, suffix: item },
            });
        });
    });
    return entities;
}

/**
 * Compute the next set of dangling suffixes.
 *
 * @param current The current suffixes.
 * @param codes The codewords.
 * @returns The sorted next set.
 */
function extend(current: string[], codes: string[]): string[] {
    const next = new Set<string>();
    for (const suffix of current) {
        for (const code of codes) {
            if (suffix.startsWith(code)) next.add(suffix.slice(code.length));
            else if (code.startsWith(suffix)) next.add(code.slice(suffix.length));
        }
    }
    return [...next].sort();
}

/**
 * The Sardinas-Patterson generator.
 *
 * @param input `{ code }` with an array of codewords.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { code?: string[] } | null) ?? {};
    const codes = task.code ?? ["0", "01", "10"];

    const history: string[][] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `Checking the code { ${codes.join(", ")} } for unique decodability.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { codes, iteration: 0 },
    };
    step += 1;

    const unique = new Set(codes);
    if (unique.size !== codes.length || codes.includes("")) {
        history.push([""]);
        yield {
            stepNumber: step,
            entities: makeGrid(history, 0),
            edges: [],
            description:
                unique.size !== codes.length
                    ? "A repeated codeword gives two factorizations, so the code is not uniquely decodable."
                    : "The empty codeword can be inserted anywhere, so the code is not uniquely decodable.",
            codeLineNumber: 2,
            layout: "grid",
            meta: { codes, iteration: 0 },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: makeGrid(history, 0, false),
            edges: [],
            description: "Verdict: the code is not uniquely decodable.",
            codeLineNumber: 5,
            layout: "grid",
            meta: { codes, iteration: 0, verdict: "not-ud" },
        };
        return;
    }

    const initial = new Set<string>();
    for (const a of codes) {
        for (const b of codes) {
            if (a !== b && b.startsWith(a)) initial.add(b.slice(a.length));
        }
    }
    history.push([...initial].sort());
    yield {
        stepNumber: step,
        entities: makeGrid(history, 0),
        edges: [],
        description: `First dangling suffixes: { ${history[0]!.join(", ") || "∅"} }.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { codes, iteration: 0 },
    };
    step += 1;

    const seen = new Set<string>();
    let verdict = true;
    while (true) {
        const current = history[history.length - 1]!;
        const currentRow = history.length - 1;
        if (current.includes("")) {
            verdict = false;
            yield {
                stepNumber: step,
                entities: makeGrid(history, currentRow),
                edges: [],
                description: "The empty suffix appeared: some string has two factorizations.",
                codeLineNumber: 2,
                layout: "grid",
                meta: { codes, iteration: currentRow, suffixes: current },
            };
            step += 1;
            break;
        }
        const key = JSON.stringify(current);
        if (current.length === 0 || seen.has(key)) {
            verdict = true;
            yield {
                stepNumber: step,
                entities: makeGrid(history, currentRow),
                edges: [],
                description:
                    current.length === 0
                        ? "The suffix set is empty: no ambiguity can arise."
                        : "The suffix set repeated: the process cycles without ambiguity.",
                codeLineNumber: 4,
                layout: "grid",
                meta: { codes, iteration: currentRow, suffixes: current },
            };
            step += 1;
            break;
        }
        seen.add(key);

        const next = extend(current, codes);
        history.push(next);
        yield {
            stepNumber: step,
            entities: makeGrid(history, history.length - 1),
            edges: [],
            description: `Extending against the codewords gives { ${next.join(", ") || "∅"} }.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { codes, iteration: history.length - 1, suffixes: next },
        };
        step += 1;

        if (next.length > 0 && !next.includes("")) {
            yield {
                stepNumber: step,
                entities: makeGrid(history, history.length - 1),
                edges: [],
                description: "The set is new and nonempty, so repeat the extension.",
                codeLineNumber: 4,
                layout: "grid",
                meta: { codes, iteration: history.length - 1, suffixes: next },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeGrid(history, history.length - 1, verdict),
        edges: [],
        description: verdict
            ? "Verdict: the code is uniquely decodable."
            : "Verdict: the code is not uniquely decodable.",
        codeLineNumber: 5,
        layout: "grid",
        meta: { codes, iteration: history.length - 1, verdict: verdict ? "ud" : "not-ud" },
    };
}

/** The Sardinas-Patterson code check module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If one codeword is a prefix of another, a decoder that reads the shorter one early may still be in the middle of the longer one. The leftover text is a dangling suffix. Comparing that suffix with the codewords produces new dangling suffixes. If a comparison ever leaves nothing, the two readings meet exactly and the code is ambiguous. If the possibilities run out or repeat first, no ambiguity exists.",
        invariants: [
            "Every suffix in the history is a suffix of some codeword.",
            "A suffix in the set means some string can be read two ways up to that leftover.",
            "The empty suffix means the two readings coincide exactly.",
            "A repeated set means all future sets have already been explored.",
        ],
        correctness:
            "The standard theorem says the code is uniquely decodable exactly when the empty suffix never enters the sequence and the sequence eventually repeats or empties. Each extension step enumerates precisely the leftovers obtainable by comparing a current leftover with a codeword on either side, so no case is missed. Since only finitely many suffixes of codewords exist, termination is guaranteed and the verdict is exact.",
        complexityRationale:
            "There are at most 2^s possible suffix sets for s distinct suffixes, and each iteration performs s * c prefix comparisons, giving O(t * s * c) work for t iterations. Keeping the whole history for the visualization costs O(t * s) space; the algorithm itself needs only the current set and the visited sets.",
        uses: [
            "Validating prefix codes and variable-length codes before deployment",
            "Checking whether a Huffman or arithmetic code is uniquely decodable",
            "Teaching the difference between a prefix code and a uniquely decodable code",
        ],
        references: [
            "Sardinas and Patterson, A Necessary and Sufficient Condition for the Unique Decomposition of Coded Messages, 1953",
            "Berstel and Perrin, Theory of Codes, Academic Press, 1985",
            "Cover and Thomas, Elements of Information Theory, Chapter 5",
        ],
        workedExample:
            "For {0, 01, 10}, the pair 01 = 0 + 1 leaves the suffix 1. Comparing 1 with 10 leaves 0. Comparing 0 with 0 leaves the empty suffix, so the code is not uniquely decodable: 010 reads as 0 10 and as 01 0.",
    },
    id: "sardinas-patterson-code-check",
    name: "Sardinas-Patterson Code Check",
    category: "string",
    complexity: { time: "O(t * s * c)", space: "O(t * s)" },
    defaultInput: { code: ["0", "01", "10"] },
    visualType: "grid",
    run,
    pseudocode: [
        "read the codewords of the code",
        "build the first set of dangling suffixes from prefix pairs",
        "if the empty suffix is present, the code is not uniquely decodable",
        "extend every suffix against every codeword",
        "repeat while the set is new and nonempty; otherwise the code is uniquely decodable",
        "done: report the verdict",
    ],
};

export default module;
