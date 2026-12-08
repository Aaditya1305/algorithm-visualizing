/**
 * storey-q-value.ts - Storey's q-Value Procedure
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * When many hypotheses are tested at once, the Benjamini-Hochberg procedure
 * controls the false discovery rate (FDR) assuming every null is true. Storey's
 * procedure sharpens it by estimating the fraction of hypotheses that are
 * truly null, pi0, from the p-values themselves. For a tuning parameter lambda
 * in (0, 1), the number of p-values above lambda is roughly (1 - lambda) times
 * the number of nulls, so
 *
 *   pi0 = min(1, #{p > lambda} / (m (1 - lambda)))
 *
 * The raw q-value at rank j is pi0 * m * p_(j) / j, and a monotone pass from the
 * largest rank downward makes q nondecreasing. A hypothesis is rejected when
 * its q-value is at most the target level alpha.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m log m) for m p-values (sorting dominates)
 *   Space: O(m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Each sorted p-value is a bar whose height is the value.
 *   - The bar being processed is highlighted; rejected bars finish green.
 *
 * References: Storey, "A Direct Approach to False Discovery Rates", JRSS-B,
 * 2002; Benjamini and Hochberg, 1995.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface StoreyInput {
    pValues?: number[];
    lambda?: number;
    alpha?: number;
}

const defaultPValues = [
    0.001, 0.008, 0.039, 0.041, 0.042, 0.06, 0.074, 0.205, 0.212, 0.216,
    0.222, 0.251, 0.269, 0.275, 0.34, 0.35, 0.4, 0.45, 0.6, 0.9,
];

/** Build the bar entities for the current stage. */
function makeBars(
    pValues: number[],
    current: number,
    rejected: boolean[],
    showRejection: boolean,
): VisualEntity[] {
    return pValues.map((value, index) => {
        let state: EntityState = "idle";
        if (showRejection && rejected[index]) {
            state = "sorted";
        } else if (index === current) {
            state = "comparing";
        } else if (current >= 0 && index < current) {
            state = "visited";
        }
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: value.toFixed(3),
            value,
            state,
            x: index * 14,
            y: 0,
            width: 12,
            height: value * 200,
            metadata: { index },
        };
    });
}

/** The Storey q-value generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as StoreyInput | null) ?? {};
    const raw = Array.isArray(task.pValues)
        ? task.pValues.map(Number).filter((value) => Number.isFinite(value)).map((value) => Math.min(1, Math.max(0, value)))
        : defaultPValues;
    const pValues = raw.length > 0 ? raw : defaultPValues;
    const m = pValues.length;
    const lambda = Math.min(0.999, Math.max(0.01, Number(task.lambda ?? 0.5) || 0.5));
    const alpha = Math.min(1, Math.max(0.001, Number(task.alpha ?? 0.1) || 0.1));

    const base = { m, lambda, alpha };
    const sorted = [...pValues].sort((a, b) => a - b);

    yield {
        stepNumber: 0,
        entities: makeBars(pValues, -1, [], false),
        edges: [],
        description: `Read ${m} p-values with lambda = ${lambda} and alpha = ${alpha}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...base, phase: "read" },
    };

    yield {
        stepNumber: 1,
        entities: makeBars(sorted, -1, [], false),
        edges: [],
        description: `Sorted the p-values from ${sorted[0]?.toFixed(4)} to ${sorted[m - 1]?.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { ...base, phase: "sort", sorted: sorted.slice() },
    };

    let step = 2;
    let above = 0;
    for (let i = 0; i < m; i += 1) {
        const value = sorted[i] ?? 0;
        if (value > lambda) above += 1;
        yield {
            stepNumber: step,
            entities: makeBars(sorted, i, [], false),
            edges: [],
            description: `p_( ${i + 1} ) = ${value.toFixed(4)} is ${value > lambda ? "above" : "not above"} lambda; ${above} above so far.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { ...base, phase: "count", current: i, above },
        };
        step += 1;
    }

    const pi0 = Math.min(1, above / (m * (1 - lambda)));
    yield {
        stepNumber: step,
        entities: makeBars(sorted, -1, [], false),
        edges: [],
        description: `Estimated pi0 = ${above} / (${m} * ${(1 - lambda).toFixed(3)}) = ${pi0.toFixed(4)}, capped at one.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { ...base, phase: "pi0", above, pi0 },
    };
    step += 1;

    const rawQ = sorted.map((value, index) => (pi0 * m * value) / (index + 1));
    for (let j = 0; j < m; j += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(sorted, j, [], false),
            edges: [],
            description: `Raw q at rank ${j + 1}: pi0 * ${m} * ${(sorted[j] ?? 0).toFixed(4)} / ${j + 1} = ${(rawQ[j] ?? 0).toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { ...base, phase: "raw", current: j, pi0, rawQ: rawQ.slice() },
        };
        step += 1;
    }

    const qValues = new Array(m).fill(Infinity) as number[];
    for (let j = m - 1; j >= 0; j -= 1) {
        qValues[j] = Math.min(rawQ[j] ?? Infinity, j + 1 < m ? (qValues[j + 1] ?? Infinity) : Infinity);
        yield {
            stepNumber: step,
            entities: makeBars(sorted, j, [], false),
            edges: [],
            description: `Monotone pass at rank ${j + 1}: q = ${(qValues[j] ?? 0).toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { ...base, phase: "monotone", current: j, pi0, qValues: qValues.slice() },
        };
        step += 1;
    }

    const rejected = qValues.map((value) => value <= alpha);
    const rejectedCount = rejected.filter(Boolean).length;
    yield {
        stepNumber: step,
        entities: makeBars(sorted, -1, rejected, true),
        edges: [],
        description: `${rejectedCount} of ${m} hypotheses have q <= ${alpha} and are rejected.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { ...base, phase: "reject", pi0, qValues: qValues.slice(), rejected: rejected.slice(), rejectedCount },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(sorted, -1, rejected, true),
        edges: [],
        description: `Done: pi0 = ${pi0.toFixed(4)}, ${rejectedCount} rejection(s) at FDR ${alpha}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: {
            ...base,
            phase: "done",
            pi0,
            above,
            rawQ: rawQ.slice(),
            qValues: qValues.slice(),
            rejected: rejected.slice(),
            rejectedCount,
            sorted: sorted.slice(),
        },
    };
}

/** The Storey q-value module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If you test a thousand hypotheses and most of them are truly null, their p-values look uniform, so a large share land above any moderate threshold like one half. Counting those upper p-values estimates how many nulls there are, and that estimate shrinks the multiple-testing penalty. The q-value of a result is the smallest false discovery rate at which it would be called significant.",
        invariants: [
            "pi0 lies between zero and one after the cap.",
            "The q-values are nondecreasing in the sorted p-values after the monotone pass.",
            "Each q-value is at most its raw value pi0 * m * p_(j) / j.",
        ],
        correctness:
            "Under the null the p-values are uniform, so the expected fraction above lambda is (1 - lambda) times the null count, making the estimator of pi0 consistent when lambda is chosen appropriately. The monotone enforcement makes the rejection region an upper set, which is exactly the form needed for FDR control. The test recomputes pi0 and every q-value from the definition and checks monotonicity.",
        complexityRationale:
            "Sorting m p-values costs O(m log m); every later pass is linear. The storage is the sorted list plus the raw and adjusted q arrays, all O(m).",
        uses: [
            "Differential expression in genomics",
            "Multiple-comparison control in A/B testing",
            "Mass-spectrometry and neuroimaging pipelines",
        ],
        references: [
            "Storey, A Direct Approach to False Discovery Rates, JRSS-B, 2002",
            "Benjamini and Hochberg, Controlling the False Discovery Rate, 1995",
        ],
        workedExample:
            "With twenty p-values, only the two largest exceed lambda equal to one half, so pi0 is estimated at two over ten, capped to one if larger. The small p-values then have q-values well below a tenth and are rejected, while the p-values near one half are not.",
    },
    id: "storey-q-value",
    name: "Storey q-Value",
    category: "statistics-probability",
    complexity: { time: "O(m log m)", space: "O(m)" },
    defaultInput: { lambda: 0.5, alpha: 0.1 },
    visualType: "array",
    run,
    pseudocode: [
        "read the m p-values, the tuning lambda, and the level alpha",
        "sort the p-values in increasing order",
        "count how many p-values exceed lambda",
        "estimate pi0 = count / (m (1 - lambda)), capped at one",
        "compute the raw q-value pi0 * m * p_(j) / j for each rank j",
        "enforce monotonicity from the largest rank downward",
        "reject every hypothesis whose q-value is at most alpha",
        "done: report the q-values and the rejection set",
    ],
};

export default module;
