/**
 * ulam-numbers.ts - Ulam Numbers.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Start with 1 and 2. A number is added to the sequence when it can be written
 * as the sum of two distinct earlier members in exactly one way. Scanning
 * upward from the last member and keeping the first such number builds the
 * sequence greedily: 1, 2, 3, 4, 6, 8, 11, 13, 16, ...
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) for n terms in the direct version shown
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Cells show the Ulam numbers found so far.
 *   - The candidate under test is YELLOW (comparing).
 *   - Newly accepted numbers turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every member after 2 is a unique pairwise sum of earlier members.
 *   - The density of the sequence is conjectured to behave like a constant
 *     fraction of the integers; the exact structure is still open.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One cell per Ulam number found so far. */
function cells(ulam: number[], candidate: number | null = null): VisualEntity[] {
    return ulam.map((value, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: String(value),
        value,
        state: (candidate !== null && index === ulam.length - 1 ? "comparing" : "sorted") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index },
    }));
}

/** Count unordered pairs of distinct members summing to the candidate. */
function representations(ulam: number[], candidate: number): number {
    let count = 0;
    for (let j = 0; j < ulam.length; j += 1) {
        for (let k = j + 1; k < ulam.length; k += 1) {
            if ((ulam[j] ?? 0) + (ulam[k] ?? 0) === candidate) count += 1;
        }
    }
    return count;
}

/**
 * The Ulam Number generator.
 *
 * @param input `{ terms }` - how many terms to produce.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { terms?: number } | null) ?? {};
    const target =
        typeof task.terms === "number" && Number.isFinite(task.terms)
            ? Math.max(2, Math.min(30, Math.trunc(task.terms)))
            : 12;

    const ulam = [1, 2];
    let candidate = 3;
    let step = 0;

    // Frame 0: the seed.
    yield {
        stepNumber: step,
        entities: cells(ulam),
        edges: [],
        description: `Ulam numbers start with 1 and 2; aiming for ${target} terms.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ulam: [...ulam], target, candidate },
    };
    step += 1;

    while (ulam.length < target) {
        // Loop condition.
        yield {
            stepNumber: step,
            entities: cells(ulam),
            edges: [],
            description: `${ulam.length} of ${target} terms; test candidate ${candidate}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { ulam: [...ulam], target, candidate },
        };
        step += 1;

        const count = representations(ulam, candidate);

        // Count representations.
        yield {
            stepNumber: step,
            entities: cells(ulam, candidate),
            edges: [],
            description:
                count === 0
                    ? `${candidate} is not a sum of two distinct members yet.`
                    : `${candidate} has ${count} representation(s).`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { ulam: [...ulam], target, candidate, representations: count },
        };
        step += 1;

        if (count === 1) {
            ulam.push(candidate);

            // Accept the candidate.
            yield {
                stepNumber: step,
                entities: cells(ulam),
                edges: [],
                description: `Exactly one representation, so append ${candidate}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { ulam: [...ulam], target, candidate },
            };
            step += 1;
        }

        candidate += 1;

        // Move to the next candidate.
        yield {
            stepNumber: step,
            entities: cells(ulam),
            edges: [],
            description: `Advance the candidate to ${candidate}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { ulam: [...ulam], target, candidate },
        };
        step += 1;
    }

    // Final summary.
    yield {
        stepNumber: step,
        entities: cells(ulam),
        edges: [],
        description: `First ${target} Ulam numbers: ${ulam.join(", ")}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ulam: [...ulam], target, candidate: null },
    };
}

/** The Ulam Number module, registered with the engine. */
const module: AlgorithmModule = {
    id: "ulam-numbers",
    name: "Ulam Numbers",
    category: "math",
    complexity: { time: "O(n^3)", space: "O(n)" },
    defaultInput: { terms: 12 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with U ← [1, 2] and candidate ← 3",
        "while U has fewer than n terms:",
        "count ways candidate = U[j] + U[k] with j < k",
        "if the count is exactly one, append candidate to U",
        "candidate ← candidate + 1",
        "done: return U",
    ],
    education: {
        intuition:
            "Ulam numbers are greedy and a little mysterious. A number joins the list only when earlier members add up to it in one and only one way. Numbers with zero or several representations are skipped, which makes the sequence look irregular even though its rule is simple.",
        invariants: [
            "Every member after 2 has exactly one representation as a sum of two distinct earlier members.",
            "No integer between the last member and the candidate with a single representation was skipped, because the scan is ascending.",
            "Pairs are counted with j < k, so a member is never added to itself.",
        ],
        correctness:
            "The scan tests candidates in increasing order and appends exactly those with a unique representation, which is the definition restated. Since every earlier member is fixed once appended, the representation count for a candidate is exact, so the greedy choice matches the definition at every step.",
        complexityRationale:
            "For each candidate the pair loop costs quadratic time in the current length, and there can be many candidates per accepted term, giving a cubic bound for n terms in this direct version. A map of pairwise sums reduces the counting cost at the price of linear extra space.",
        uses: [
            "Studying additive structure and Sidon-like sequences",
            "Recreational number theory",
            "Teaching greedy construction and exhaustive counting",
        ],
        references: [
            "Ulam, as described in Combinatorial Problems and Exercises",
            "Sloane, OEIS A002858, the Ulam numbers",
            "Finch, Mathematical Constants, Section on Ulam's sequence",
        ],
        workedExample:
            "Start 1, 2. Candidate 3 = 1+2 uniquely, so append 3. Candidate 4 = 1+3 uniquely, so append 4. Candidate 5 = 1+4 = 2+3, two ways, so skip it. Candidate 6 = 2+4 uniquely, so append 6.",
    },
};

export default module;
