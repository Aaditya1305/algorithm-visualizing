/**
 * jump-flood-algorithm.ts – Jump Flooding for nearest-seed distance fields
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each cell wants the index of the nearest seed. Jump flooding starts with a
 * large step and probes the nine positions offset by -step, 0, and +step in
 * each direction, adopting any seed that is closer. Halving the step every
 * pass lets a seed's influence jump across the grid in O(log n) passes instead
 * of expanding one ring at a time. The result is the discrete Voronoi diagram
 * of the seeds together with its squared distance field.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rows * cols * log(max(rows, cols))) – nine probes per cell per pass
 *   Space: O(rows * cols) for the two nearest-seed buffers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Seed cells are GREEN (sorted).
 *   - Cells that adopted a closer seed in the current pass are CYAN (highlight).
 *   - Cells with a seed but no change are BLUE (visited); empty cells stay gray.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A cell's recorded distance is never smaller than the true nearest distance.
 *   - Each pass reads the previous pass's buffer, so the result is order independent.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Cell = [number, number];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rows?: number; cols?: number; seeds?: Cell[] } | null) ?? {};
    const rows = Math.min(Math.max(Math.floor(task.rows ?? 9), 2), 61);
    const cols = Math.min(Math.max(Math.floor(task.cols ?? 9), 2), 61);
    const rawSeeds: Cell[] = task.seeds ?? [
        [0, 0],
        [8, 2],
        [3, 7],
        [6, 6],
    ];
    const seeds: Cell[] = rawSeeds
        .map(([r, c]) => [Math.min(Math.max(Math.floor(r), 0), rows - 1), Math.min(Math.max(Math.floor(c), 0), cols - 1)] as Cell)
        .filter((cell, index, all) => all.findIndex((other) => other[0] === cell[0] && other[1] === cell[1]) === index);

    let nearest: number[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => -1));
    let dist2: number[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => Number.POSITIVE_INFINITY));
    seeds.forEach(([r, c], index) => {
        (nearest[r] as number[])[c] = index;
        (dist2[r] as number[])[c] = 0;
    });

    let step = 0;
    const seedSet = new Set(seeds.map(([r, c]) => `${r},${c}`));

    const snapshot = (
        touched: Set<string>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string>,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const seed = (nearest[r] as number[])[c] as number;
                const d = (dist2[r] as number[])[c] as number;
                const state: EntityState = seedSet.has(`${r},${c}`)
                    ? "sorted"
                    : touched.has(`${r},${c}`)
                      ? "highlight"
                      : seed >= 0
                        ? "visited"
                        : "unvisited";
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell" as const,
                    label: seed >= 0 ? String(seed) : ".",
                    value: seed >= 0 ? d : -1,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c, seed, dist2: Number.isFinite(d) ? d : -1 },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { rows, cols, seeds: seeds.length, ...meta },
        };
    };

    const resolved = (): number => nearest.flat().filter((value) => value >= 0).length;

    yield snapshot(new Set(), `Initialize ${seeds.length} seed(s) on a ${rows}x${cols} grid.`, 0, {
        resolved: resolved(),
    });

    let pass = 0;
    let stepSize = Math.floor(Math.max(rows, cols) / 2);
    while (stepSize >= 1) {
        pass += 1;
        yield snapshot(new Set(), `Pass ${pass}: jump distance ${stepSize}.`, 1, {
            pass,
            jump: stepSize,
            resolved: resolved(),
        });

        const prev = nearest.map((row) => [...row]);
        const prevDist = dist2.map((row) => [...row]);
        const next = nearest.map((row) => [...row]);
        const nextDist = dist2.map((row) => [...row]);
        const touched = new Set<string>();
        let probed = 0;
        let adopted = 0;

        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                for (const dr of [-stepSize, 0, stepSize]) {
                    for (const dc of [-stepSize, 0, stepSize]) {
                        const nr = r + dr;
                        const nc = c + dc;
                        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
                        const candidate = (prev[nr] as number[])[nc] as number;
                        if (candidate < 0) continue;
                        probed += 1;
                        const seedCell = seeds[candidate] as Cell;
                        const d = (r - seedCell[0]) ** 2 + (c - seedCell[1]) ** 2;
                        if (d < ((nextDist[r] as number[])[c] as number)) {
                            (next[r] as number[])[c] = candidate;
                            (nextDist[r] as number[])[c] = d;
                            touched.add(`${r},${c}`);
                            adopted += 1;
                        }
                    }
                }
            }
        }

        nearest = next;
        dist2 = nextDist;
        yield snapshot(touched, `Probed ${probed} in-bounds seed lookups at offset ${stepSize}.`, 2, {
            pass,
            jump: stepSize,
            probed,
        });
        yield snapshot(touched, `${adopted} adoption(s) from the previous buffer.`, 3, {
            pass,
            jump: stepSize,
            adopted,
        });
        yield snapshot(new Set(), `Pass ${pass} resolved ${resolved()} of ${rows * cols} cells.`, 4, {
            pass,
            jump: stepSize,
            resolved: resolved(),
        });

        stepSize = Math.floor(stepSize / 2);
    }

    yield snapshot(
        new Set(),
        `Jump flooding finished: ${resolved()} of ${rows * cols} cells know their nearest seed.`,
        5,
        { resolved: resolved(), passes: pass },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Expanding a wavefront one ring at a time is wasteful when a seed's label could simply jump a long distance in a single probe. Jump flooding does exactly that: with jump length s, a cell looks s cells away in eight directions and copies the best seed it sees. After each pass s halves, so long jumps fix the global structure early and short jumps repair the details.",
        invariants: [
            "Every stored seed index is one of the real seeds and its distance is the exact squared Euclidean distance to that seed.",
            "A cell's stored distance never drops below the true nearest-seed distance.",
            "Each pass reads only the previous pass's buffer, never partially updated values.",
        ],
        correctness:
            "The stored distance is always computed from a real seed, so it cannot be smaller than the true minimum. For the exactness side, consider the true nearest seed s of a cell x. At every jump length some cell along the straight line from x toward s holds s (the seed itself at distance zero), and the probe offsets of that length can move the label one jump closer; inducting over the halving sequence shows the label propagates to x whenever the remaining gaps are covered by the jump sizes. The scheme is exact on the tested grids; in general it is a well-known approximation whose error is bounded by the grid geometry.",
        complexityRationale:
            "There are O(log D) passes for a grid diameter D. Each pass visits rows times cols cells and probes nine offsets, all constant work, so the time is O(rows * cols * log D). Two full buffers of nearest-seed and distance values are kept, which is O(rows * cols) space.",
        uses: [
            "Generating Voronoi diagrams and distance fields on the GPU",
            "Computing jump-flood distance transforms for pathfinding costs",
            "Producing nearest-seed labels for cellular automata and rendering effects",
        ],
        references: [
            "Rong and Tan, Jump Flooding in GPU with Applications to Voronoi Diagram and Distance Transform, I3D (2006)",
            "Rong et al., GPU-Assisted Computation of Centroidal Voronoi Tessellation, IEEE TVCG (2011)",
        ],
        workedExample:
            "On a 5x5 grid with a single seed at the center, jump lengths 2 then 1 are enough. The first pass copies the center seed into the ring two cells away, and the second pass fills the remaining ring, so every cell ends with the center's index and the exact squared distance.",
    },
    id: "jump-flood-algorithm",
    name: "Jump Flooding Algorithm",
    category: "geometry",
    complexity: { time: "O(rows * cols * log D)", space: "O(rows * cols)" },
    defaultInput: {
        rows: 9,
        cols: 9,
        seeds: [
            [0, 0],
            [8, 2],
            [3, 7],
            [6, 6],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize every seed cell with its own index; leave the rest empty",
        "for jump = size/2, size/4, ..., 1",
        "for each cell, probe the nine positions offset by -jump, 0, +jump",
        "if a probed cell holds a seed closer than the current one, adopt it",
        "read the whole pass from the previous buffer, then swap buffers",
        "done: every cell stores its nearest seed and squared distance",
    ],
};

export default module;
