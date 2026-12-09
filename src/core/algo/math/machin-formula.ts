/**
 * machin-formula.ts - Pi from two arctangent series.
 *
 * Machin's 1706 identity is
 *
 *     pi / 4 = 4 * arctan(1 / 5) - arctan(1 / 239)
 *
 * Each arctangent is the alternating series
 *
 *     arctan(1 / x) = sum over k >= 0 of (-1)^k / ((2k + 1) * x^(2k + 1))
 *
 * The two small arguments make the series converge fast, so a dozen terms
 * already give pi to double precision. The same identity was used for
 * centuries of hand computation and is still a clean teaching example of
 * argument reduction.
 *
 *   Time:  O(t) for t series terms
 *   Space: O(1)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the three summary bars: the scaled first arctangent, the second
 * arctangent, and the current pi estimate.
 *
 * @param scaled5 Four times the arctan(1/5) sum.
 * @param sum239 The arctan(1/239) sum.
 * @param pi The current estimate.
 * @param states Optional index to state overrides.
 * @returns Bar entities.
 */
function makeBars(
    scaled5: number,
    sum239: number,
    pi: number,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const items = [
        { label: `4*atan(1/5) = ${scaled5.toFixed(10)}`, value: scaled5 },
        { label: `atan(1/239) = ${sum239.toFixed(10)}`, value: sum239 },
        { label: `pi = ${pi.toFixed(12)}`, value: pi },
    ];
    return items.map((item, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: item.label,
        value: item.value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The Machin formula generator.
 *
 * @param input `{ maxTerms }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { maxTerms?: number } | null) ?? {};
    const maxTerms =
        typeof task.maxTerms === "number" ? Math.max(1, Math.floor(task.maxTerms)) : 12;
    const tolerance = 1e-16;

    let sum5 = 0;
    let sum239 = 0;
    let power5 = 5;
    let power239 = 239;
    let step = 0;
    let terms = 0;
    let term5 = 1;
    let term239 = 1;

    const estimate = (): number => 4 * (4 * sum5 - sum239);

    yield {
        stepNumber: step,
        entities: makeBars(0, 0, 0),
        edges: [],
        description: "Both arctangent sums start at zero.",
        codeLineNumber: 0,
        layout: "array",
        meta: { sum5, sum239, pi: 0 },
    };
    step += 1;

    for (let k = 0; k < maxTerms; k += 1) {
        const sign = k % 2 === 0 ? 1 : -1;
        term5 = 1 / ((2 * k + 1) * power5);
        term239 = 1 / ((2 * k + 1) * power239);

        if (k === 0) {
            yield {
                stepNumber: step,
                entities: makeBars(4 * sum5, sum239, estimate()),
                edges: [],
                description: `Starting the alternating series at term 0.`,
                codeLineNumber: 1,
                layout: "array",
                meta: { k, sum5, sum239, pi: estimate() },
            };
            step += 1;
        }

        sum5 += sign * term5;
        terms += 1;
        yield {
            stepNumber: step,
            entities: makeBars(4 * sum5, sum239, estimate(), new Map([[0, "comparing"]])),
            edges: [],
            description: `Term ${k} of arctan(1/5) is ${(sign * term5).toExponential(3)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { k, term5: sign * term5, sum5, sum239, pi: estimate() },
        };
        step += 1;

        sum239 += sign * term239;
        yield {
            stepNumber: step,
            entities: makeBars(4 * sum5, sum239, estimate(), new Map([[1, "comparing"]])),
            edges: [],
            description: `Term ${k} of arctan(1/239) is ${(sign * term239).toExponential(3)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { k, term239: sign * term239, sum5, sum239, pi: estimate() },
        };
        step += 1;

        const pi = estimate();
        yield {
            stepNumber: step,
            entities: makeBars(4 * sum5, sum239, pi, new Map([[2, "active"]])),
            edges: [],
            description: `pi estimate after ${terms} term(s): ${pi.toFixed(12)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { k, pi, error: Math.abs(pi - Math.PI) },
        };
        step += 1;

        power5 *= 25;
        power239 *= 239 * 239;
        if (term5 < tolerance && term239 < tolerance) break;
    }

    const pi = estimate();
    yield {
        stepNumber: step,
        entities: makeBars(4 * sum5, sum239, pi),
        edges: [],
        description:
            term5 < tolerance && term239 < tolerance
                ? "Both terms are below the tolerance, so the series has converged."
                : "The term limit was reached before the tolerance.",
        codeLineNumber: 5,
        layout: "array",
        meta: { terms, pi, error: Math.abs(pi - Math.PI) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(4 * sum5, sum239, pi, new Map([[2, "sorted"]])),
        edges: [],
        description: `Final estimate: pi = ${pi.toFixed(12)} after ${terms} term(s).`,
        codeLineNumber: 6,
        layout: "array",
        meta: { terms, pi, error: Math.abs(pi - Math.PI) },
    };
}

/** The Machin formula module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Computing pi directly is hard, but arctangent has a simple alternating series. Machin's identity writes pi as a combination of arctangents at small arguments, where the series converges quickly, and each extra term is just one division and one addition. This is argument reduction: turn a hard constant into an easy series at a good argument.",
        invariants: [
            "sum5 is the partial arctan(1/5) series and sum239 the partial arctan(1/239) series.",
            "Odd terms alternate in sign, so the partial sums bracket the true value.",
            "The estimate is always 4 * (4 * sum5 - sum239).",
            "Term k uses the odd power 2k + 1 of each argument.",
        ],
        correctness:
            "The arctangent Taylor series converges for arguments of magnitude at most one, and 1/5 and 1/239 satisfy that, so each partial sum tends to its arctangent. Substituting the limits into Machin's identity gives exactly pi. Alternation of the series also means the error after a term is bounded by the next term, which is the stopping criterion used here.",
        complexityRationale:
            "Each iteration performs a constant number of arithmetic operations and updates the odd powers by one multiplication, so t terms cost O(t) time. Only a fixed number of scalars is kept, so space is O(1).",
        uses: [
            "Historical and educational computation of pi",
            "Testing floating-point arithmetic against a known constant",
            "Demonstrating argument reduction for slowly converging series",
        ],
        references: [
            "Machin, pi/4 = 4 arctan(1/5) - arctan(1/239), 1706",
            "Berggren, Borwein, Borwein, Pi: A Source Book, Springer, 2004",
            "Borwein and Borwein, Pi and the AGM, Wiley, 1987",
        ],
        workedExample:
            "With one term per series, arctan(1/5) is about 0.2 and arctan(1/239) is about 0.004184. The estimate is 4 * (4 * 0.2 - 0.004184) = 3.18326. Adding the next terms pulls it toward 3.14159265.",
    },
    id: "machin-formula",
    name: "Machin's Formula for Pi",
    category: "math",
    complexity: { time: "O(t)", space: "O(1)" },
    defaultInput: { maxTerms: 12 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize both arctangent sums to zero",
        "repeat for term index k",
        "add the arctan(1/5) term, scaled by four, to the first sum",
        "subtract the arctan(1/239) term from the second sum",
        "form pi as four times the combined sum",
        "stop when both terms fall below the tolerance",
        "done: return the pi estimate",
    ],
};

export default module;
