/**
 * krippendorff-alpha.ts - Krippendorff's Alpha (Nominal)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Alpha measures agreement among any number of raters, with missing values
 * allowed. It builds a coincidence matrix: every unit contributes its ordered
 * pairs of ratings, each weighted by one over the number of ratings in that
 * unit minus one. Observed disagreement is the off-diagonal mass of that
 * matrix; expected disagreement is what the same marginals would produce by
 * chance. Alpha is one minus their ratio, so 1 means perfect agreement and 0
 * means chance-level agreement.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(units * raters^2 + values^2)
 *   Space: O(values^2) for the coincidence matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The top block is the units-by-raters table, one cell per rating.
 *   - The lower block is the coincidence matrix, one cell per value pair.
 *   - The current unit and the pairs it adds are highlighted.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface AlphaInput {
    ratings?: Array<Array<number | null>>;
}

function normalizeRatings(value: unknown): Array<Array<number | null>> {
    if (!Array.isArray(value)) {
        return [
            [1, 1, 1, null],
            [2, 2, 2, 2],
            [3, 3, null, 3],
            [1, 2, 1, 2],
            [2, 3, 3, 3],
            [1, 1, 2, 2],
        ];
    }
    return value
        .filter((row): row is unknown[] => Array.isArray(row))
        .map((row) =>
            row.map((entry) => {
                const number = Number(entry);
                return entry === null || entry === undefined || !Number.isFinite(number) ? null : number;
            }),
        );
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as AlphaInput | null) ?? {};
    const ratings = normalizeRatings(task.ratings);
    const units = ratings.length;
    const raters = Math.max(0, ...ratings.map((row) => row.length));
    const values = [...new Set(ratings.flat().filter((value): value is number => value !== null))].sort((a, b) => a - b);
    const valueIndex = new Map<number, number>(values.map((value, index) => [value, index]));
    const size = values.length;
    const coincidence: number[][] = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    const processed = new Set<number>();
    let currentUnit = -1;
    let currentPairs = new Set<string>();
    let step = 0;

    const marginals = (): number[] => coincidence.map((row) => row.reduce((sum, value) => sum + value, 0));

    const makeEntities = (final: boolean): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let u = 0; u < units; u += 1) {
            for (let r = 0; r < raters; r += 1) {
                const rating = ratings[u]?.[r] ?? null;
                let state: EntityState = rating === null ? "unvisited" : "idle";
                if (u === currentUnit && !final) {
                    state = rating === null ? "unvisited" : "comparing";
                } else if (processed.has(u) && rating !== null) {
                    state = "visited";
                }
                if (final && rating !== null) {
                    state = "sorted";
                }
                entities.push({
                    id: `rating-${u}-${r}`,
                    type: "cell",
                    label: rating === null ? "." : `${rating}`,
                    value: rating ?? "missing",
                    state,
                    x: r,
                    y: u,
                    width: 0,
                    height: 0,
                    metadata: { row: u, col: r, role: "rating", unit: u, rater: r, rating: rating ?? "missing" },
                });
            }
        }
        for (let c = 0; c < size; c += 1) {
            for (let k = 0; k < size; k += 1) {
                const count = coincidence[c]?.[k] ?? 0;
                const pair = `${c}-${k}`;
                let state: EntityState = count > 0 ? "visited" : "idle";
                if (currentPairs.has(pair) && !final) {
                    state = "highlight";
                }
                if (final && count > 0) {
                    state = "sorted";
                }
                entities.push({
                    id: `coincidence-${c}-${k}`,
                    type: "cell",
                    label: count.toFixed(2),
                    value: count,
                    state,
                    x: k,
                    y: units + 1 + c,
                    width: 0,
                    height: 0,
                    metadata: {
                        row: units + 1 + c,
                        col: k,
                        role: "coincidence",
                        valueFrom: values[c] ?? c,
                        valueTo: values[k] ?? k,
                        count,
                    },
                });
            }
        }
        return entities;
    };

    const observed = (): number =>
        coincidence.reduce(
            (sum, row, c) => sum + row.reduce((rowSum, value, k) => rowSum + (c === k ? 0 : value), 0),
            0,
        );
    const expected = (): number => {
        const n = marginals().reduce((sum, value) => sum + value, 0);
        if (n <= 1) {
            return 0;
        }
        const marginal = marginals();
        let total = 0;
        for (let c = 0; c < size; c += 1) {
            for (let k = 0; k < size; k += 1) {
                if (c !== k) {
                    total += (marginal[c] ?? 0) * (marginal[k] ?? 0);
                }
            }
        }
        return total / (n - 1);
    };
    const alpha = (): number => {
        const doValue = observed();
        const deValue = expected();
        return deValue > 0 ? 1 - doValue / deValue : 1;
    };

    const emit = (line: number, description: string, final = false): VisualFrame => {
        const marginal = marginals();
        const n = marginal.reduce((sum, value) => sum + value, 0);
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(final),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: units + 1 + size,
                cols: Math.max(raters, size, 1),
                units,
                raters,
                values,
                coincidence: coincidence.map((row) => [...row]),
                marginals: marginal,
                totalRatings: n,
                currentUnit,
                observedDisagreement: observed(),
                expectedDisagreement: expected(),
                alpha: alpha(),
                metric: "nominal",
                pairable: n > 1,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Krippendorff's alpha for ${units} units and up to ${raters} raters over values ${values.join(", ")}.`);

    for (let u = 0; u < units; u += 1) {
        const row = ratings[u] ?? [];
        const available = row.filter((value): value is number => value !== null);
        currentUnit = u;
        currentPairs = new Set<string>();
        yield emit(1, `Unit ${u} has ${available.length} available rating(s)${available.length < 2 ? " and contributes no pairs" : ""}.`);
        if (available.length >= 2) {
            const weight = 1 / (available.length - 1);
            for (let i = 0; i < row.length; i += 1) {
                for (let j = 0; j < row.length; j += 1) {
                    if (i === j) {
                        continue;
                    }
                    const from = row[i];
                    const to = row[j];
                    if (from === null || from === undefined || to === null || to === undefined) {
                        continue;
                    }
                    const c = valueIndex.get(from) ?? 0;
                    const k = valueIndex.get(to) ?? 0;
                    coincidence[c]![k] = (coincidence[c]![k] ?? 0) + weight;
                    currentPairs.add(`${c}-${k}`);
                }
            }
        }
        processed.add(u);
        yield emit(2, `Added the ordered pairs of unit ${u} to the coincidence matrix with weight ${available.length >= 2 ? (1 / (available.length - 1)).toFixed(3) : 0}.`);
    }

    currentUnit = -1;
    currentPairs = new Set<string>();
    const marginal = marginals();
    yield emit(3, `Value marginals are ${marginal.map((value, index) => `${values[index]}:${value.toFixed(2)}`).join(", ")}.`);
    yield emit(4, `Observed disagreement Do = ${observed().toFixed(4)} from the off-diagonal coincidence mass.`);
    yield emit(5, `Expected disagreement De = ${expected().toFixed(4)} from the same marginals under chance.`);
    yield emit(6, `Alpha = 1 - Do / De = ${alpha().toFixed(4)}.`);
    yield emit(7, "The completed rating table and coincidence matrix are shown together.");
    yield emit(8, `Done: Krippendorff's alpha = ${alpha().toFixed(4)} on ${marginal.reduce((sum, value) => sum + value, 0)} pairable ratings.`, true);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Agreement should not be inflated just because some categories are common. Count how often raters actually disagree, then count how often they would disagree if each rater used the same categories independently with the same frequencies. Alpha compares the two, so a value near one means the raters agree far more than chance and a value near zero means they do not.",
        invariants: [
            "The coincidence matrix is symmetric and its total equals the number of pairable ratings.",
            "Each unit's ordered pairs are weighted by one over its rating count minus one, so every unit contributes its rating count in total.",
            "Observed disagreement depends only on off-diagonal coincidence mass for the nominal metric.",
            "Expected disagreement is fixed by the marginals, and alpha never exceeds one.",
        ],
        correctness:
            "Summing a unit's weighted ordered pairs gives each rating total weight one, so the coincidence marginals equal the observed value frequencies. For nominal data, chance agreement is the probability that two independently drawn ratings from those marginals match, which yields the expected disagreement n_c n_k over n minus one. Subtracting the observed over expected ratio from one is exactly the definition of alpha, so perfect agreement gives one and chance agreement gives zero.",
        complexityRationale:
            "Every unit with m ratings contributes m(m-1) ordered pairs, bounded by units times raters squared. The disagreement sums scan the value-by-value coincidence matrix, giving O(values^2). The matrix is the only large structure, so space is O(values^2).",
        uses: [
            "Inter-rater reliability for content analysis and annotation",
            "Agreement studies with missing ratings or a varying number of raters",
            "Quality control for human-labeled machine learning data",
        ],
        references: [
            "Krippendorff, Content Analysis: An Introduction to Its Methodology, 3rd edition, 2013",
            "Krippendorff, Reliability in Content Analysis: Some Common Misconceptions and Recommendations, Human Communication Research, 2004",
        ],
        workedExample:
            "Two raters score three units as (1,1), (1,2) and (2,2). The coincidence matrix has diagonal mass two and off-diagonal mass two. Observed disagreement is 2/3 and the marginals are both 2, giving expected disagreement 4/3. Alpha is 1 - (2/3)/(4/3) = 0.5, reflecting agreement on two of the three units but disagreement on the ambiguous middle one.",
    },
    id: "krippendorff-alpha",
    name: "Krippendorff's Alpha",
    category: "statistics-probability",
    complexity: { time: "O(units * raters^2 + values^2)", space: "O(values^2)" },
    defaultInput: {
        ratings: [
            [1, 1, 1, null],
            [2, 2, 2, 2],
            [3, 3, null, 3],
            [1, 2, 1, 2],
            [2, 3, 3, 3],
            [1, 1, 2, 2],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the units-by-raters matrix, treating missing entries as absent",
        "for each unit, count its available ratings",
        "add each ordered pair to the coincidence matrix, weighted by one over count minus one",
        "sum the coincidence rows to get the value marginals",
        "compute the observed disagreement from the coincidence matrix",
        "compute the expected disagreement from the marginals",
        "form alpha as one minus observed over expected",
        "draw the ratings and the coincidence matrix",
        "done: report Krippendorff's alpha",
    ],
};

export default module;
