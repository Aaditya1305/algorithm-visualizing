/**
 * seam-carving-dp.ts - Seam Carving (Minimum Energy Seam)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Seam carving resizes an image by removing the least noticeable vertical
 * seam: a connected path of one pixel per row whose total energy is minimal.
 * The energy of a pixel is the gradient magnitude of the image around it, so
 * flat regions are cheap and edges are expensive.
 *
 * With `e[r][c]` the energy and `dp[r][c]` the cheapest seam ending at (r, c):
 *
 *   dp[0][c] = e[0][c]
 *   dp[r][c] = e[r][c] + min(dp[r-1][c-1], dp[r-1][c], dp[r-1][c+1])
 *
 * The answer is the smallest value on the last row; following the recorded
 * parents upward recovers the seam itself.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(h · w)
 *   Space: O(h · w)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The matrix being filled is drawn as a grid of cells.
 *   - The cell under evaluation is YELLOW (comparing).
 *   - Candidate parents on the row above are PINK (highlight).
 *   - The removed seam is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A seam has exactly one pixel per row and adjacent rows differ by at
 *     most one column.
 *   - The DP is optimal because the best seam ending at a cell extends the
 *     best seam ending at one of its three upper neighbors.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build one cell entity per matrix entry.
 *
 * @param matrix Values to draw, row by row.
 * @param states Optional "row,col" to state overrides.
 * @returns Cell entities with zero geometry for the layout engine to fill.
 */
function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const values = matrix[row];
        if (!values) continue;
        for (let col = 0; col < values.length; col += 1) {
            const value = values[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/**
 * Gradient-magnitude energy of every pixel, with clamped borders.
 *
 * @param pixels Grayscale image as a rectangular matrix.
 * @returns The energy map of the same shape.
 */
function energyMap(pixels: number[][]): number[][] {
    const height = pixels.length;
    const width = pixels[0]?.length ?? 0;
    const energy: number[][] = [];
    for (let r = 0; r < height; r += 1) {
        const row = pixels[r] ?? [];
        const out: number[] = [];
        for (let c = 0; c < width; c += 1) {
            const center = row[c] ?? 0;
            const left = row[c - 1] ?? center;
            const right = row[c + 1] ?? center;
            const up = pixels[r - 1]?.[c] ?? center;
            const down = pixels[r + 1]?.[c] ?? center;
            out.push(Math.abs(left - right) + Math.abs(up - down));
        }
        energy.push(out);
    }
    return energy;
}

/**
 * The seam-carving generator.
 *
 * @param input `{ image }` where `image` is a grayscale matrix.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { image?: number[][] } | null) ?? {};
    const image: number[][] = task.image ?? [
        [3, 1, 4, 1, 5],
        [9, 2, 6, 5, 3],
        [5, 8, 9, 7, 9],
        [3, 2, 3, 8, 4],
        [6, 2, 6, 4, 3],
    ];
    const height = image.length;
    const width = height > 0 ? (image[0]?.length ?? 0) : 0;
    let step = 0;

    if (height === 0 || width === 0) {
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "Empty image - there is no seam to remove.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { rows: 0, cols: 0 },
        };
        return;
    }

    const frame = (
        matrix: number[][],
        codeLineNumber: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        meta: Record<string, number | number[] | number[][]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(matrix, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta,
    });

    yield frame(
        image,
        0,
        `${height} by ${width} grayscale image. Energy is the local gradient magnitude.`,
        new Map(),
        { rows: height, cols: width },
    );

    const energy = energyMap(image);
    yield frame(energy, 1, "Energy map computed from horizontal and vertical pixel differences.");

    const dp: number[][] = Array.from({ length: height }, () => new Array<number>(width).fill(0));
    const parent: number[][] = Array.from({ length: height }, () =>
        new Array<number>(width).fill(-1),
    );

    const firstRow = new Map<string, EntityState>();
    for (let c = 0; c < width; c += 1) {
        dp[0]![c] = energy[0]?.[c] ?? 0;
        parent[0]![c] = -1;
        firstRow.set(`0,${c}`, "comparing");
    }
    yield frame(dp, 2, "First row of dp equals the first row of energy.", firstRow, {
        dp: dp.map((row) => [...row]),
    });

    for (let r = 1; r < height; r += 1) {
        const rowStates = new Map<string, EntityState>();
        for (let c = 0; c < width; c += 1) rowStates.set(`${r},${c}`, "idle");
        yield frame(dp, 3, `Extending seams into row ${r}.`, rowStates, {
            row: r,
        });

        for (let c = 0; c < width; c += 1) {
            let best = dp[r - 1]?.[c] ?? Number.POSITIVE_INFINITY;
            let bestCol = c;
            if (c > 0 && (dp[r - 1]?.[c - 1] ?? Number.POSITIVE_INFINITY) < best) {
                best = dp[r - 1]?.[c - 1] ?? best;
                bestCol = c - 1;
            }
            if (c < width - 1 && (dp[r - 1]?.[c + 1] ?? Number.POSITIVE_INFINITY) < best) {
                best = dp[r - 1]?.[c + 1] ?? best;
                bestCol = c + 1;
            }
            dp[r]![c] = (energy[r]?.[c] ?? 0) + best;
            parent[r]![c] = bestCol;

            const states = new Map<string, EntityState>([
                [`${r},${c}`, "comparing"],
                [`${r - 1},${bestCol}`, "highlight"],
            ]);
            yield frame(
                dp,
                3,
                `dp[${r}][${c}] = ${energy[r]?.[c] ?? 0} + ${best} = ${dp[r]?.[c] ?? 0}.`,
                states,
                { row: r, col: c, parentCol: bestCol },
            );
        }

        yield frame(dp, 4, `Parents for row ${r} recorded.`, new Map(), {
            parent: parent[r] ? [...parent[r]!] : [],
        });
    }

    let endCol = 0;
    for (let c = 1; c < width; c += 1) {
        if ((dp[height - 1]?.[c] ?? 0) < (dp[height - 1]?.[endCol] ?? 0)) endCol = c;
    }
    yield frame(
        dp,
        5,
        `Minimum seam ends at column ${endCol} with cost ${dp[height - 1]?.[endCol] ?? 0}.`,
        new Map([[`${height - 1},${endCol}`, "sorted"]]),
        { minEnergy: dp[height - 1]?.[endCol] ?? 0 },
    );

    const seam: number[] = [];
    let col = endCol;
    for (let r = height - 1; r >= 0; r -= 1) {
        seam.unshift(col);
        const states = new Map<string, EntityState>();
        for (let k = r; k < height; k += 1) {
            states.set(`${k},${seam[k - r] ?? 0}`, "sorted");
        }
        yield frame(dp, 6, `Backtracking: row ${r} uses column ${col}.`, states, {
            seam: [...seam],
        });
        const next = parent[r]?.[col] ?? -1;
        col = next >= 0 ? next : col;
    }

    const total = dp[height - 1]?.[endCol] ?? 0;
    const finalStates = new Map<string, EntityState>();
    seam.forEach((seamCol, r) => finalStates.set(`${r},${seamCol}`, "sorted"));
    yield frame(dp, 7, `Minimum energy seam has total cost ${total}.`, finalStates, {
        minEnergy: total,
        seam,
    });
}

/** The seam carving module, registered with the engine. */
const module: AlgorithmModule = {
    id: "seam-carving-dp",
    name: "Seam Carving (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(h · w)", space: "O(h · w)" },
    defaultInput: {
        image: [
            [3, 1, 4, 1, 5],
            [9, 2, 6, 5, 3],
            [5, 8, 9, 7, 9],
            [3, 2, 3, 8, 4],
            [6, 2, 6, 4, 3],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "compute energy e[r][c] from pixel gradients",
        "dp[0][c] <- e[0][c] for the first row",
        "for each row r from 1 to height-1",
        "  dp[r][c] <- e[r][c] + min(dp[r-1][c-1], dp[r-1][c], dp[r-1][c+1])",
        "  record the parent column that achieved the minimum",
        "find the bottom cell with the smallest dp value",
        "walk upward following parents to mark the seam",
        "answer <- seam with minimum total energy",
    ],
    education: {
        intuition:
            "Seam carving removes a connected vertical path of pixels instead of a whole column, so the removed seam can dodge important edges. The cheapest seam is found by a simple grid DP: the cost of the best seam ending at a cell is its own energy plus the best of the three cells above it.",
        invariants: [
            "dp[r][c] is the minimum energy of any seam from the top row to (r, c).",
            "A seam moves at most one column between consecutive rows.",
            "parent[r][c] names an upper neighbor that attains dp[r][c].",
        ],
        correctness:
            "Every seam reaching (r, c) arrives from (r-1, c-1), (r-1, c), or (r-1, c+1). By optimal substructure, the cheapest such seam extends the cheapest seam to one of those cells, which is exactly the recurrence. The minimum over the last row is therefore the cheapest complete seam, and the parent pointers reconstruct it.",
        complexityRationale:
            "Each of the h by w cells is filled once with a constant number of comparisons, so time is O(h·w). The dp and parent tables each hold h·w entries, giving O(h·w) space.",
        uses: [
            "Content-aware image resizing",
            "Removing objects or blemishes from photos",
            "Retargeting images for different aspect ratios",
        ],
        references: [
            "Avidan and Shamir, Seam Carving for Content-Aware Image Resizing, SIGGRAPH 2007",
            "Cormen et al., Introduction to Algorithms, Chapter 15",
        ],
        workedExample:
            "For a 2 by 2 energy map [[1, 3], [2, 1]], the first row is [1, 3]. The second row becomes [2+1, 1+1] = [3, 2]. The minimum is 2 at column 1, and its parent is column 0, so the seam is (0, 0) followed by (1, 1).",
    },
};

export default module;
