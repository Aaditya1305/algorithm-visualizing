import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function C(
    r: number,
    c: number,
    label: string,
    value: number,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id: `cell-${r}-${c}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: r, col: c },
    };
}

/**
 * zeckendorf-representation – greedy Fibonacci base.
 * Every positive integer is a unique sum of non-consecutive Fibonacci numbers
 * 1, 2, 3, 5, 8, ... . Time O(log n).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { n?: number } | null) ?? {};
    const n = Math.max(0, Math.min(100000, typeof t.n === "number" ? Math.trunc(t.n) : 100));

    const fibs: number[] = [];
    let a = 1;
    let b = 2;
    while (a <= n) {
        fibs.push(a);
        const next = a + b;
        a = b;
        b = next;
    }

    const chosen: number[] = [];
    let remainder = n;
    let step = 0;

    const frame = (
        line: number,
        description: string,
        current: number,
        states: Map<number, EntityState>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: [
            ...fibs.map((value, index) => C(0, index, `${value}`, value, states.get(index) ?? "idle")),
            C(1, 0, `remainder ${remainder}`, remainder, "highlight"),
        ],
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { remainder, chosen: [...chosen] },
    });

    yield frame(0, `Fibonacci numbers up to ${n}: ${fibs.join(", ")}.`, n, new Map());
    step += 1;

    for (let index = fibs.length - 1; index >= 0; index -= 1) {
        const value = fibs[index] as number;
        const states = new Map<number, EntityState>();
        states.set(index, "comparing");
        yield frame(1, `Consider the largest unused Fibonacci number ${value}.`, value, states);
        step += 1;

        if (value <= remainder) {
            chosen.push(value);
            remainder -= value;
            const taken = new Map<number, EntityState>();
            for (const pick of chosen) taken.set(fibs.indexOf(pick), "sorted");
            yield frame(2, `${value} fits; take it and leave remainder ${remainder}.`, value, taken);
            step += 1;
        } else {
            const skipped = new Map<number, EntityState>();
            for (const pick of chosen) skipped.set(fibs.indexOf(pick), "sorted");
            skipped.set(index, "error");
            yield frame(3, `${value} is too large; skip it.`, value, skipped);
            step += 1;
        }
    }

    const finalStates = new Map<number, EntityState>();
    for (const pick of chosen) finalStates.set(fibs.indexOf(pick), "sorted");

    yield frame(4, `No two chosen Fibonacci numbers are consecutive.`, 0, finalStates);
    step += 1;
    yield frame(5, `Done: ${n} = ${chosen.join(" + ")}.`, 0, finalStates);
}

const module: AlgorithmModule = {

    education: {
        "intuition": "Zeckendorf's theorem says every positive integer has exactly one representation as a sum of non-consecutive Fibonacci numbers. The proof is constructive: repeatedly take the largest Fibonacci number that fits in what is left. The no-consecutive rule falls out because taking F(k) leaves a remainder smaller than F(k-1).",
        "invariants": [
            "The remainder plus the sum of the chosen numbers always equals n.",
            "The chosen numbers are pairwise non-consecutive and strictly decreasing.",
            "After considering F(k), the remainder is smaller than F(k)."
        ],
        "correctness": "Greedy is forced: if the largest Fibonacci number F(k) not exceeding n were not used, the best sum of smaller non-consecutive numbers is F(k) - 1, which is too small. Repeating the argument on the remainder gives a valid representation, and uniqueness follows because any two distinct representations would disagree at the largest index where they differ and one would exceed the other's maximum sum.",
        "complexityRationale": "The Fibonacci numbers grow exponentially, so there are O(log n) of them up to n, and the greedy scan touches each one once. Space is O(log n) for the list and the chosen set.",
        "uses": [
            "Compact Fibonacci-coded integer representations",
            "Data structures that exploit the golden ratio",
            "Teaching greedy proofs and numeral systems"
        ],
        "references": [
            "Zeckendorf, Representation des nombres naturels par une somme de nombres de Fibonacci ou de nombres de Lucas, 1972",
            "Knuth, The Art of Computer Programming, Vol. 1, Section 1.2.8"
        ],
        "workedExample": "For n = 100 the Fibonacci numbers are 1, 2, 3, 5, 8, 13, 21, 34, 55, 89. Greedy takes 89, leaves 11, takes 8, leaves 3, and takes 3, giving 100 = 89 + 8 + 3 with no two consecutive indices."
    },
    id: "zeckendorf-representation",
    name: "Zeckendorf Representation",
    category: "math",
    complexity: { time: "O(log n)", space: "O(log n)" },
    defaultInput: { n: 100 },
    visualType: "grid",
    run,
    pseudocode: [
        "generate the Fibonacci numbers 1, 2, 3, 5, 8, ...",
        "start from the largest Fibonacci number not exceeding n",
        "if the number fits in the remainder, take it and subtract",
        "otherwise skip to the next smaller Fibonacci number",
        "the greedy choice never uses two consecutive Fibonacci numbers",
        "done: the chosen numbers sum to n",
    ],
};
export default module;
