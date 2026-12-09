/**
 * clenshaw-chebyshev.ts - Evaluate a Chebyshev series by recurrence.
 *
 * A polynomial is often stored in the Chebyshev basis,
 *
 *     p(x) = c_0 T_0(x) + c_1 T_1(x) + ... + c_n T_n(x),
 *
 * because that basis is stable for interpolation and approximation. Clenshaw's
 * recurrence evaluates it without ever forming T_k(x):
 *
 *     b_{n+1} = b_{n+2} = 0
 *     b_k = 2x * b_{k+1} - b_{k+2} + c_k    for k = n, ..., 0
 *     p(x) = b_0 - x * b_1
 *
 * It is the Chebyshev analogue of Horner's method and uses one multiply-add
 * per coefficient.
 *
 *   Time:  O(n)
 *   Space: O(1)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build one bar per coefficient, colored by how far the recurrence has run.
 *
 * @param coefficients The Chebyshev coefficients.
 * @param consumed Positions already folded in.
 * @param active The coefficient handled in this frame, or -1.
 * @returns Bar entities.
 */
function makeBars(coefficients: number[], consumed: Set<number>, active: number): VisualEntity[] {
    return coefficients.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: index === active ? "comparing" : consumed.has(index) ? "sorted" : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, degree: index, coefficient: value },
    }));
}

/**
 * The Clenshaw evaluation generator.
 *
 * @param input `{ coefficients, x }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { coefficients?: number[]; x?: number } | null) ?? {};
    const coefficients = task.coefficients ?? [1, 2, 3, 4, 5];
    const x = typeof task.x === "number" ? task.x : 0.5;
    const n = coefficients.length;
    const consumed = new Set<number>();

    let b1 = 0;
    let b2 = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(coefficients, consumed, -1),
        edges: [],
        description: `Evaluating the Chebyshev series at x = ${x} with b1 = b2 = 0.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { x, b1, b2, degree: n - 1 },
    };
    step += 1;

    if (n === 0) {
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "An empty coefficient list is the zero polynomial.",
            codeLineNumber: 5,
            layout: "array",
            meta: { x, value: 0, degree: -1 },
        };
        return;
    }

    for (let k = n - 1; k >= 0; k -= 1) {
        yield {
            stepNumber: step,
            entities: makeBars(coefficients, consumed, k),
            edges: [],
            description: `Processing coefficient ${k} of degree ${k}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { x, k, b1, b2, degree: n - 1 },
        };
        step += 1;

        const b0 = 2 * x * b1 - b2 + (coefficients[k] ?? 0);
        yield {
            stepNumber: step,
            entities: makeBars(coefficients, consumed, k),
            edges: [],
            description: `b0 = 2 * ${x} * ${b1} - ${b2} + ${coefficients[k]} = ${b0}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { x, k, b0, b1, b2, coefficient: coefficients[k], degree: n - 1 },
        };
        step += 1;

        b2 = b1;
        b1 = b0;
        consumed.add(k);
        yield {
            stepNumber: step,
            entities: makeBars(coefficients, consumed, -1),
            edges: [],
            description: `Shift the window: b1 = ${b1}, b2 = ${b2}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { x, k, b1, b2, degree: n - 1 },
        };
        step += 1;
    }

    const value = b1 - x * b2;
    yield {
        stepNumber: step,
        entities: makeBars(coefficients, consumed, -1),
        edges: [],
        description: `Combining the final accumulators: ${b1} - ${x} * ${b2} = ${value}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { x, b1, b2, value, degree: n - 1 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(coefficients, new Set(coefficients.map((_, index) => index)), -1),
        edges: [],
        description: `The Chebyshev series evaluates to ${value} at x = ${x}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { x, value, degree: n - 1 },
    };
}

/** The Clenshaw Chebyshev evaluation module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Chebyshev polynomials satisfy a two-term recurrence, so a whole series can be collapsed from the top coefficient downward using only the last two partial values. Clenshaw's trick keeps a rolling window of two accumulators: fold in the next coefficient, then shift the window. At the end a single correction turns the window into the polynomial value.",
        invariants: [
            "After processing degree k, b1 and b2 encode the tail c_k T_0 + ... + c_n T_{n-k}.",
            "Only the two most recent accumulator values are ever needed.",
            "Each coefficient is folded in exactly once.",
            "The final value equals b1 - x * b2.",
        ],
        correctness:
            "Induct downward on k. With b_{k+1} and b_{k+2} representing the already folded tail, the recurrence b_k = 2x b_{k+1} - b_{k+2} + c_k uses T_j(x) = 2x T_{j-1}(x) - T_{j-2}(x) to extend the representation by one degree. At k = 0 the tail is the full series shifted, and the closed form b_0 - x b_1 recovers exactly p(x). This is the standard Clenshaw proof.",
        complexityRationale:
            "The loop runs once per coefficient with a constant number of arithmetic operations, so time is O(n). Only two accumulators, the index, and x are stored, so space is O(1).",
        uses: [
            "Evaluating Chebyshev approximations and spectral expansions",
            "Numerical libraries that store polynomials in the Chebyshev basis",
            "Filter design and special-function evaluation",
        ],
        references: [
            "Clenshaw, A Note on the Summation of Chebyshev Series, 1955",
            "Press et al., Numerical Recipes, Section 5.4",
            "Trefethen, Approximation Theory and Approximation Practice, SIAM, 2013",
        ],
        workedExample:
            "For coefficients 1, 2, 3 and x = 0.5, start with b1 = b2 = 0. Folding 3 gives b0 = 3, then folding 2 gives b0 = 2 * 0.5 * 3 + 2 = 5, then folding 1 gives b0 = 2 * 0.5 * 5 - 3 + 1 = 3. The value is 3 - 0.5 * 5 = 0.5.",
    },
    id: "clenshaw-chebyshev",
    name: "Clenshaw Chebyshev Evaluation",
    category: "math",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { coefficients: [1, 2, 3, 4, 5], x: 0.5 },
    visualType: "array",
    run,
    pseudocode: [
        "set the two trailing accumulators to zero",
        "for k from the top degree down to zero",
        "combine coefficient k with the accumulators",
        "shift the accumulator window down by one",
        "after the loop, subtract x times the trailing accumulator",
        "done: return the value of the Chebyshev series",
    ],
};

export default module;
