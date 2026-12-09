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
 * bell-numbers – Bell numbers via Aitken's triangle.
 * B(k) counts the set partitions of k elements. Each new row starts with the
 * last entry of the previous row and accumulates left plus above-left.
 * Time O(n^2), space O(n^2).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { n?: number } | null) ?? {};
    const n = Math.max(0, Math.min(10, typeof t.n === "number" ? Math.trunc(t.n) : 6));

    const rows: number[][] = [[1]];
    let step = 0;

    const frame = (line: number, description: string, activeRow: number): VisualFrame => ({
        stepNumber: step,
        entities: rows.flatMap((row, r) =>
            row.map((value, c) => C(r, c, `${value}`, value, r === activeRow ? "comparing" : c === 0 ? "sorted" : "idle")),
        ),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { bell: (rows[rows.length - 1]?.[0] ?? 1), rows: rows.map((row) => [...row]) },
    });

    yield frame(0, "Start the triangle with a single 1.", 0);
    step += 1;

    for (let k = 1; k <= n; k += 1) {
        const previous = rows[k - 1] as number[];
        const row: number[] = [previous[previous.length - 1] as number];
        rows.push(row);

        yield frame(1, `Row ${k} starts with ${row[0]} from the end of row ${k - 1}.`, k);
        step += 1;

        for (let j = 1; j <= k; j += 1) {
            row.push((row[j - 1] as number) + (previous[j - 1] ?? 0));
            yield frame(2, `Entry (${k}, ${j}) = ${row[j - 1]} + ${previous[j - 1] ?? 0} = ${row[j]}.`, k);
            step += 1;
        }

        yield frame(3, `Row ${k} complete: Bell(${k}) = ${row[0]}.`, k);
        step += 1;
    }

    yield frame(4, `Done: Bell(${n}) = ${rows[n]?.[0] ?? 1}.`, n);
}

const module: AlgorithmModule = {

    education: {
        "intuition": "The Bell number B(n) counts the ways to split n labeled items into any number of unlabeled groups. Aitken's triangle computes them with a simple rule: copy the last value of the previous row, then fill the rest by adding the entry to the left and the entry above-left.",
        "invariants": [
            "The first entry of row k equals the last entry of row k - 1 and equals B(k).",
            "Every entry is a sum of a prefix of the previous row.",
            "Row k has exactly k + 1 entries."
        ],
        "correctness": "The recurrence builds the same triangle that enumerates set partitions by the block containing the largest element: the copied value counts partitions of k - 1 items, and each diagonal addition refines that count by moving elements between blocks. Induction on k shows the first entry of row k equals the sum of the Stirling numbers S(k, j), which is exactly B(k).",
        "complexityRationale": "Row k takes O(k) time, so the triangle up to n costs O(n^2). Keeping every row uses O(n^2) space, which matches the grid shown in the visualization.",
        "uses": [
            "Counting set partitions and equivalence relations",
            "Moments of Poisson distributions",
            "Rhyme schemes and grouping problems"
        ],
        "references": [
            "Bell, Exponential Polynomials, 1934",
            "Aitken, A Problem in Combinations, 1933",
            "Graham, Knuth and Patashnik, Concrete Mathematics, Chapter 6"
        ],
        "workedExample": "The rows are 1; 1 2; 2 3 5; 5 7 10 15; 15 20 27 37 52. The first entry of the fifth row is 52, and indeed there are 52 partitions of a 5-element set."
    },
    id: "bell-numbers",
    name: "Bell Numbers",
    category: "math",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: { n: 6 },
    visualType: "grid",
    run,
    pseudocode: [
        "start the triangle with a single 1",
        "start a new row from the last entry of the previous row",
        "fill the row by adding the entry above-left to the previous entry",
        "the first entry of the row is the next Bell number",
        "done: return Bell(n)",
    ],
};
export default module;
