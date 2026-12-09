/**
 * recaman-sequence.ts - Recamán's Sequence.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Starts at a(0) = 0. For each n >= 1 it first tries to step backwards by n:
 * if a(n-1) - n is positive and has not appeared yet, that is the next term.
 * Otherwise it steps forward to a(n-1) + n. The result is a striking,
 * self-avoiding-looking walk on the number line.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N) with a set of used values
 *   Space: O(N)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the terms generated so far.
 *   - The newest term is YELLOW (comparing).
 *   - Older terms are GREEN (sorted) once the run finishes.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One bar per term. */
function bars(terms: number[], latest: number, done = false): VisualEntity[] {
    return terms.map((value, index) => {
        const state: EntityState = done
            ? "sorted"
            : index === latest
              ? "comparing"
              : "idle";
        return {
            id: `bar-${index}`,
            type: "bar",
            label: `${value}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { terms?: number } | null) ?? {};
    const count =
        typeof task.terms === "number" && Number.isFinite(task.terms)
            ? Math.max(1, Math.min(40, Math.trunc(task.terms)))
            : 20;

    const terms: number[] = [0];
    const used = new Set<number>([0]);
    let step = 0;

    yield {
        stepNumber: step,
        entities: bars(terms, 0),
        edges: [],
        description: `Recamán sequence: a(0) = 0, aiming for ${count} terms.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { terms: [...terms], target: count },
    };
    step += 1;

    for (let n = 1; n < count; n += 1) {
        const previous = terms[n - 1] ?? 0;
        const backward = previous - n;

        yield {
            stepNumber: step,
            entities: bars(terms, terms.length - 1),
            edges: [],
            description: `n = ${n}: try a(${n - 1}) - ${n} = ${backward}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { n, previous, candidate: backward, used: backward > 0 && !used.has(backward) },
        };
        step += 1;

        if (backward > 0 && !used.has(backward)) {
            terms.push(backward);
            used.add(backward);
            yield {
                stepNumber: step,
                entities: bars(terms, terms.length - 1),
                edges: [],
                description: `${backward} is positive and new, so a(${n}) = ${backward}.`,
                codeLineNumber: 2,
                layout: "array",
                meta: { n, value: backward, terms: [...terms] },
            };
            step += 1;
        } else {
            const forward = previous + n;
            terms.push(forward);
            used.add(forward);
            yield {
                stepNumber: step,
                entities: bars(terms, terms.length - 1),
                edges: [],
                description: `${backward} is ${backward <= 0 ? "not positive" : "already used"}, so a(${n}) = ${forward}.`,
                codeLineNumber: 3,
                layout: "array",
                meta: { n, value: forward, terms: [...terms] },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: bars(terms, terms.length - 1, true),
        edges: [],
        description: `First ${count} terms: ${terms.join(", ")}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { terms: [...terms], count },
    };
}

const module: AlgorithmModule = {
    id: "recaman-sequence",
    name: "Recamán Sequence",
    category: "math",
    complexity: { time: "O(N)", space: "O(N)" },
    defaultInput: { terms: 20 },
    visualType: "array",
    run,
    pseudocode: [
        "start with a(0) = 0 and a set containing 0",
        "for n = 1, 2, ...: try candidate = a(n-1) - n",
        "if candidate is positive and unseen, append it",
        "otherwise append a(n-1) + n",
        "return the first N terms",
    ],
    education: {
        intuition:
            "Recamán's sequence jumps around the number line, preferring to go back by n but never landing on a value twice. When the backward landing spot is negative or taken, it jumps forward instead, which is why the walk keeps escaping to new territory.",
        invariants: [
            "The step between consecutive terms has size exactly n.",
            "Every term is nonnegative.",
            "The set of used values records every term, so a backward jump never repeats an earlier value.",
        ],
        correctness:
            "The set of used values is updated on every append, so the positivity and freshness test for the backward candidate is exact. Each term therefore satisfies the defining rule: go backward when legal, otherwise forward. The set is consulted only for the backward candidate, which is why forward jumps can still land on an earlier value, as the original sequence does.",
        complexityRationale:
            "Each of the N steps performs one set lookup and one insertion, both constant time on average, so the running time and the storage for the terms and the set are linear in N.",
        uses: [
            "Exploring self-avoiding walks and fractal-like patterns",
            "Recreational mathematics and number sequence studies",
            "Teaching hash sets with a tiny, visual state",
        ],
        references: [
            "Recamán, Problem 66 in The Mathematical Gazette, 1964",
            "Sloane, OEIS A005132, Recamán's sequence",
        ],
        workedExample:
            "The first terms are 0, 1, 3, 6, 2, 7, 13, 20, 12, 21. At n = 4 the backward candidate 6 - 4 = 2 is positive and new, while at n = 5 the candidate 2 - 5 is negative, so the sequence jumps forward to 7.",
    },
};

export default module;
