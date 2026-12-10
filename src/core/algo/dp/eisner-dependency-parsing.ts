/**
 * eisner-dependency-parsing.ts - Projective Dependency Parsing (Eisner).
 *
 * A dependency tree is projective when its arcs can be drawn above a sentence
 * without crossings. Eisner's algorithm fills two charts for every span: an
 * incomplete span whose endpoints are linked by one arc, and a complete span
 * whose head sits at one end. Splitting each span at every interior point and
 * combining the charts explores every projective tree in O(n^3) time.
 *
 * Time O(n^3), space O(n^2).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    tokens?: string[];
    scores?: number[][];
}

type Chart = number[][][];

function makeChart(n: number): Chart {
    return Array.from({ length: 2 }, () =>
        Array.from({ length: n }, () => new Array<number>(n).fill(-Infinity)),
    );
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const tokens = task.tokens ?? ["ROOT", "I", "saw", "her"];
    const n = tokens.length;
    const scores =
        task.scores ??
        [
            [-999, 0, 3, 0],
            [1, -999, 1, 0],
            [2, 2, -999, 2],
            [0, 0, 1, -999],
        ];
    const score = (head: number, dependent: number): number => {
        if (head === dependent || dependent === 0) return -Infinity;
        return scores[head]?.[dependent] ?? 0;
    };

    const incomplete = makeChart(n);
    const complete = makeChart(n);
    for (let i = 0; i < n; i += 1) {
        (complete[0] as number[][])[i]![i] = 0;
        (complete[1] as number[][])[i]![i] = 0;
    }

    const spans: Array<[number, number]> = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) spans.push([i, j]);
    }
    const spanIndex = new Map(spans.map(([i, j], index) => [`${i},${j}`, index]));
    const ROWS = ["I left", "I right", "C left", "C right"];

    let step = 0;
    const snap = (
        description: string,
        line: number,
        active: [number, number] | null,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < ROWS.length; row += 1) {
            for (let col = 0; col < spans.length; col += 1) {
                const [i, j] = spans[col] as [number, number];
                const chart = row < 2 ? incomplete : complete;
                const direction = row % 2;
                const value = chart[direction]?.[i]?.[j] ?? -Infinity;
                const known = Number.isFinite(value);
                const isActive = active !== null && active[0] === row && active[1] === col;
                const state: EntityState = isActive ? "comparing" : known ? "sorted" : "idle";
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell",
                    label: known ? value.toFixed(0) : "-",
                    value: known ? value : 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row,
                        col,
                        chart: row < 2 ? "incomplete" : "complete",
                        direction,
                        span: `${i}-${j}`,
                        known,
                    },
                });
            }
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                tokens: [...tokens],
                rows: ROWS.length,
                cols: spans.length,
                spans: spans.map(([i, j]) => `${i}-${j}`),
                bestScore: Number.isFinite(complete[0]?.[0]?.[n - 1] ?? -Infinity)
                    ? (complete[0]?.[0]?.[n - 1] ?? 0)
                    : 0,
                ...extra,
            },
        };
    };

    yield snap("Empty complete spans of length zero have score zero.", 0, null);
    step += 1;

    for (let i = 0; i + 1 < n; i += 1) {
        const left = score(i, i + 1);
        const right = score(i + 1, i);
        (incomplete[0] as number[][])[i]![i + 1] = left;
        (incomplete[1] as number[][])[i]![i + 1] = right;
        (complete[0] as number[][])[i]![i + 1] = left;
        (complete[1] as number[][])[i]![i + 1] = right;
        yield snap(
            `Length-one span ${i}-${i + 1}: arc ${i}->${i + 1} scores ${Number.isFinite(left) ? left.toFixed(0) : "-"}, the reverse scores ${Number.isFinite(right) ? right.toFixed(0) : "-"}.`,
            1,
            [0, spanIndex.get(`${i},${i + 1}`) ?? 0],
        );
        step += 1;
    }

    for (let width = 2; width < n; width += 1) {
        yield snap(`Combining spans of width ${width}.`, 2, null);
        step += 1;
        for (let i = 0; i + width < n; i += 1) {
            const j = i + width;
            const col = spanIndex.get(`${i},${j}`) ?? 0;
            yield snap(`Span ${i}-${j} (${tokens[i]} to ${tokens[j]}).`, 3, [0, col]);
            step += 1;

            let bestLeft = -Infinity;
            let bestRight = -Infinity;
            let bestLeftSplit = -1;
            for (let k = i; k < j; k += 1) {
                const base =
                    (complete[0]?.[i]?.[k] ?? -Infinity) + (complete[1]?.[k + 1]?.[j] ?? -Infinity);
                const left = base + score(i, j);
                const right = base + score(j, i);
                if (left > bestLeft) {
                    bestLeft = left;
                    bestLeftSplit = k;
                }
                if (right > bestRight) bestRight = right;
                yield snap(
                    `Split ${k}: incomplete ${i}->${j} scores ${Number.isFinite(left) ? left.toFixed(0) : "-"}; incomplete ${j}->${i} scores ${Number.isFinite(right) ? right.toFixed(0) : "-"}.`,
                    4,
                    [0, col],
                );
                step += 1;
                (incomplete[0] as number[][])[i]![j] = bestLeft;
                (incomplete[1] as number[][])[i]![j] = bestRight;
                yield snap(
                    `Keep the best outer arc for span ${i}-${j}: left ${Number.isFinite(bestLeft) ? bestLeft.toFixed(0) : "-"}, right ${Number.isFinite(bestRight) ? bestRight.toFixed(0) : "-"}.`,
                    5,
                    [1, col],
                    { split: bestLeftSplit },
                );
                step += 1;
            }

            let bestCompleteLeft = -Infinity;
            let bestCompleteRight = -Infinity;
            for (let k = i + 1; k <= j; k += 1) {
                const left = (incomplete[0]?.[i]?.[k] ?? -Infinity) + (complete[0]?.[k]?.[j] ?? -Infinity);
                bestCompleteLeft = Math.max(bestCompleteLeft, left);
                yield snap(
                    `Complete split ${k}: attach incomplete ${i}->${k} to the right-headed complete span ${k}-${j} for ${Number.isFinite(left) ? left.toFixed(0) : "-"}.`,
                    6,
                    [2, col],
                );
                step += 1;
                (complete[0] as number[][])[i]![j] = bestCompleteLeft;
                yield snap(
                    `Store left-headed complete span ${i}-${j}: ${Number.isFinite(bestCompleteLeft) ? bestCompleteLeft.toFixed(0) : "-"}.`,
                    7,
                    [2, col],
                );
                step += 1;
            }
            for (let k = i; k < j; k += 1) {
                const right = (complete[1]?.[i]?.[k] ?? -Infinity) + (incomplete[1]?.[k]?.[j] ?? -Infinity);
                bestCompleteRight = Math.max(bestCompleteRight, right);
                yield snap(
                    `Complete split ${k}: attach left-headed complete span ${i}-${k} to incomplete ${k}->${j} for ${Number.isFinite(right) ? right.toFixed(0) : "-"}.`,
                    6,
                    [3, col],
                );
                step += 1;
                (complete[1] as number[][])[i]![j] = bestCompleteRight;
                yield snap(
                    `Store right-headed complete span ${i}-${j}: ${Number.isFinite(bestCompleteRight) ? bestCompleteRight.toFixed(0) : "-"}.`,
                    7,
                    [3, col],
                );
                step += 1;
            }
        }
    }

    yield snap(
        `Done: the best projective tree over ${tokens.length} tokens scores ${Number.isFinite(complete[0]?.[0]?.[n - 1] ?? -Infinity) ? (complete[0]?.[0]?.[n - 1] ?? 0).toFixed(0) : "-"}.`,
        8,
        [2, spanIndex.get(`0,${n - 1}`) ?? spans.length - 1],
        { finalScore: complete[0]?.[0]?.[n - 1] ?? 0 },
    );
}

const module: AlgorithmModule = {
    id: "eisner-dependency-parsing",
    name: "Eisner Projective Dependency Parsing",
    category: "dynamic-programming",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: {
        tokens: ["ROOT", "I", "saw", "her"],
        scores: [
            [-999, 0, 3, 0],
            [1, -999, 1, 0],
            [2, 2, -999, 2],
            [0, 0, 1, -999],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize every complete span of length zero to score zero",
        "for each length-one span set both incomplete and complete charts to the two directed arc scores",
        "for each span width from two to the whole sentence",
        "for each span of that width",
        "try each interior split for the incomplete chart",
        "combine the left and right complete charts and add the outer arc",
        "try each interior split for the complete chart",
        "attach a complete left part to an incomplete right part, or the mirror image",
        "done: the root complete span is the best projective dependency tree",
    ],
    education: {
        intuition:
            "A projective tree never has crossing arcs, so every subtree covers a contiguous span of words. Eisner's algorithm records two shapes for each span: an incomplete span, where the two ends are joined by one arc, and a complete span, where one end is the head. Combining a left complete span with a right complete span creates an incomplete one, and attaching an incomplete span to a complete one closes a larger complete span. Trying every split covers all projective trees.",
        invariants: [
            "Every chart entry for span i..j only depends on spans strictly inside i..j.",
            "An incomplete span always has an arc between its two endpoints.",
            "A complete span always has its head at the indicated endpoint and contains a full subtree over the span.",
        ],
        correctness:
            "Every projective tree over i..j has a unique outermost split: either the head at one end dominates a complete left part and an incomplete right part (or the mirror), or the two endpoints are joined and split the rest into two complete parts. The recurrences try every such split, and by induction each sub-span is optimal. Because the split is exhaustive and the subproblems are independent given it, the maximum over splits is the optimal projective tree, and the root span at the full sentence is the answer.",
        complexityRationale:
            "There are O(n^2) spans and each is split at O(n) interior points, with constant work per split and four chart entries per span, so the time is O(n^3). The two charts with two directions each store O(n^2) numbers.",
        uses: [
            "Dependency parsing in natural language processing",
            "Projective alignment and bracketing in computational linguistics",
            "Teaching the inside algorithm on a non-CFG structure",
        ],
        references: [
            "Eisner, Three New Probabilistic Models for Dependency Parsing: An Exploration, COLING 1996",
            "Kubler, McDonald, and Nivre, Dependency Parsing, Morgan and Claypool, 2009",
            "Jurafsky and Martin, Speech and Language Processing, dependency parsing chapter",
        ],
        workedExample:
            "On ROOT I saw her with the given scores, the tree ROOT->saw, saw->I, saw->her scores 3 + 2 + 2 = 7. The arcs nest without crossing, so Eisner's charts can build the left subtree I under saw, the right subtree her under saw, and finally attach saw to ROOT, and no crossing tree scores higher.",
    },
};

export default module;
