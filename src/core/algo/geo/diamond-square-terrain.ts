/**
 * diamond-square-terrain.ts - Diamond-Square Terrain
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Diamond-square generates a fractal heightfield on a (2^k + 1) square grid.
 * The four corners start at random heights. Each round halves the cell size:
 *
 *   diamond step: the center of every square gets the average of its four
 *                  corners plus a random displacement;
 *   square step:  every edge midpoint gets the average of its known neighbors
 *                  plus a random displacement.
 *
 * The displacement shrinks by a roughness factor each round, so large features
 * appear first and fine detail later. The result looks like natural terrain.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²)
 *   Space: O(n²)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The heightfield is a grid of cells.
 *   - Corners are PINK (highlight) and newly displaced cells are YELLOW.
 *   - The normalized terrain is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The four corners are never overwritten.
 *   - Smaller roughness gives smoother terrain.
 *   - A fixed seed reproduces the same heightfield exactly.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Small deterministic PRNG.
 *
 * @param seed Initial state.
 * @returns A function producing values in [0, 1).
 */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Build cells for a heightfield.
 *
 * @param grid Heights by row and column.
 * @param states Optional "row,col" to state overrides.
 * @returns Cell entities.
 */
function makeCells(grid: number[][], states: Map<string, EntityState> = new Map()): VisualEntity[] {
    const cells: VisualEntity[] = [];
    grid.forEach((row, r) => {
        row.forEach((height, c) => {
            cells.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: height.toFixed(2),
                value: height,
                state: states.get(`${r},${c}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return cells;
}

/**
 * The diamond-square generator.
 *
 * @param input `{ size, roughness, seed }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { size?: number; roughness?: number; seed?: number } | null) ?? {};
    const requested = Math.max(2, Math.min(129, Math.floor(task.size ?? 9)));
    const roughness = typeof task.roughness === "number" ? task.roughness : 0.55;
    const seed = typeof task.seed === "number" ? task.seed : 7;

    let side = 1;
    while (side < requested - 1) side *= 2;
    const n = side + 1;

    const random = mulberry32(seed);
    const grid: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const corners: Array<[number, number]> = [
        [0, 0],
        [0, n - 1],
        [n - 1, 0],
        [n - 1, n - 1],
    ];
    for (const [r, c] of corners) {
        grid[r]![c] = random();
    }

    let step = n - 1;
    let scale = 1;
    let iteration = 0;
    let frameStep = 0;

    const cornerStates = (): Map<string, EntityState> =>
        new Map(corners.map(([r, c]) => [`${r},${c}`, "highlight" as EntityState]));

    const frame = (
        codeLineNumber: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        meta: Record<string, number | number[][]> = {},
    ): VisualFrame => ({
        stepNumber: frameStep++,
        entities: makeCells(grid, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { size: n, ...meta },
    });

    yield frame(0, `Seed the four corners of a ${n} by ${n} grid.`, cornerStates());

    yield frame(
        1,
        `Start with step ${step} and displacement scale ${scale.toFixed(3)}.`,
        cornerStates(),
        {
            step,
            scale,
        },
    );

    while (step > 1) {
        iteration += 1;
        const half = step / 2;
        yield frame(2, `Round ${iteration}: cells are ${step} apart.`, cornerStates(), {
            step,
            scale,
        });

        for (let y = half; y < n; y += step) {
            for (let x = half; x < n; x += step) {
                const average =
                    ((grid[y - half]?.[x - half] ?? 0) +
                        (grid[y - half]?.[x + half] ?? 0) +
                        (grid[y + half]?.[x - half] ?? 0) +
                        (grid[y + half]?.[x + half] ?? 0)) /
                    4;
                grid[y]![x] = average + (random() * 2 - 1) * scale;
            }
        }
        const diamondStates = new Map<string, EntityState>();
        for (let y = half; y < n; y += step) {
            for (let x = half; x < n; x += step) diamondStates.set(`${y},${x}`, "comparing");
        }
        yield frame(
            3,
            `Diamond step: square centers displaced by up to ${scale.toFixed(3)}.`,
            diamondStates,
            {
                step,
            },
        );

        for (let y = 0; y < n; y += half) {
            for (let x = (y + half) % step; x < n; x += step) {
                let sum = 0;
                let count = 0;
                for (const [dy, dx] of [
                    [-half, 0],
                    [half, 0],
                    [0, -half],
                    [0, half],
                ] as Array<[number, number]>) {
                    const ny = y + dy;
                    const nx = x + dx;
                    if (ny >= 0 && ny < n && nx >= 0 && nx < n) {
                        sum += grid[ny]?.[nx] ?? 0;
                        count += 1;
                    }
                }
                grid[y]![x] = sum / Math.max(1, count) + (random() * 2 - 1) * scale;
            }
        }
        const squareStates = new Map<string, EntityState>();
        for (let y = 0; y < n; y += half) {
            for (let x = (y + half) % step; x < n; x += step)
                squareStates.set(`${y},${x}`, "comparing");
        }
        yield frame(4, `Square step: edge midpoints displaced.`, squareStates, { step });

        step = half;
        scale *= roughness;
        yield frame(
            5,
            `Halve the step to ${step} and scale to ${scale.toFixed(3)}.`,
            cornerStates(),
            {
                step,
                scale,
            },
        );
    }

    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (const row of grid) {
        for (const value of row) {
            min = Math.min(min, value);
            max = Math.max(max, value);
        }
    }
    const range = max - min || 1;
    const normalized = grid.map((row) => row.map((value) => (value - min) / range));
    for (let r = 0; r < n; r += 1) {
        for (let c = 0; c < n; c += 1) {
            grid[r]![c] = normalized[r]?.[c] ?? 0;
        }
    }

    yield frame(
        6,
        `Normalized heights into [0, 1] (range ${min.toFixed(3)} to ${max.toFixed(3)}).`,
        cornerStates(),
        {
            min,
            max,
            heights: normalized,
        },
    );

    const doneStates = new Map<string, EntityState>();
    for (let r = 0; r < n; r += 1) {
        for (let c = 0; c < n; c += 1) doneStates.set(`${r},${c}`, "sorted");
    }
    yield frame(7, "Done: fractal terrain heightfield.", doneStates, { heights: normalized });
}

/** The diamond-square module, registered with the engine. */
const module: AlgorithmModule = {
    id: "diamond-square-terrain",
    name: "Diamond-Square Terrain",
    category: "geometry",
    complexity: { time: "O(n²)", space: "O(n²)" },
    defaultInput: { size: 9, roughness: 0.55, seed: 7 },
    visualType: "grid",
    run,
    pseudocode: [
        "grid of size N with seeded corner heights",
        "step <- N-1 and noise scale from roughness",
        "while step > 1",
        "  diamond: square centers <- average of corners + random offset",
        "  square: edge midpoints <- average of neighbors + random offset",
        "  step <- step / 2 and shrink the offset",
        "normalize heights to [0, 1]",
        "done: fractal terrain heightfield",
    ],
    education: {
        intuition:
            "Diamond-square fills a grid from coarse to fine. Known corner heights determine square centers, and the new centers plus old corners determine edge midpoints. Each round adds finer detail with a smaller random offset, producing self-similar terrain.",
        invariants: [
            "The four corner heights never change.",
            "After each round every cell is filled at the current resolution.",
            "The random offset shrinks geometrically by the roughness factor.",
        ],
        correctness:
            "The diamond step is the midpoint rule in two dimensions: the expected height of a square center is the average of its corners, and the random offset adds fractal detail. The square step applies the same rule to edge midpoints using the known neighbors. Because every cell is assigned exactly once per resolution level, the grid is complete at the end, and the displacement schedule controls the spectral slope of the result.",
        complexityRationale:
            "At each level the number of newly filled cells is proportional to the grid area, and there are O(log n) levels, but each level touches fewer remaining cells so the total is O(n²). The grid itself needs O(n²) space.",
        uses: [
            "Procedural terrain and cloud textures",
            "Heightfield generation for games",
            "Teaching fractal midpoint displacement",
        ],
        references: [
            "Fournier, Fussell, and Carpenter, Computer Rendering of Stochastic Models, Communications of the ACM 1982",
            "Miller, The Definition and Rendering of Terrain Maps, SIGGRAPH 1986",
        ],
        workedExample:
            "On a 3 by 3 grid with corner heights 0, 1, 1, 0, the center becomes the average 0.5 plus noise, and the four edge midpoints average their two adjacent corners and the center. A roughness of 0.5 halves the noise each round, while 1.0 keeps the terrain equally rough at every scale.",
    },
};

export default module;
