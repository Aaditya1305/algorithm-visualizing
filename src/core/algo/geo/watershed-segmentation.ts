/**
 * watershed-segmentation.ts – Marker-based watershed by priority flooding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Treat the image as a terrain where bright values are high ground. Each seed
 * starts a flood with its own label. A priority queue always expands the
 * lowest cell on the frontier, so a basin fills from the bottom up and stops
 * at ridges. When two floods meet on a ridge, the first one to arrive keeps
 * the cell, which is exactly the catchment boundary of the terrain.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rows * cols * log(rows * cols)) – heap operations per cell
 *   Space: O(rows * cols) for labels and the frontier
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Seed cells are GREEN (sorted).
 *   - The cell popped from the queue is YELLOW (active).
 *   - Labeled cells are BLUE (visited); unlabeled cells stay gray.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A cell is labeled at most once.
 *   - The first flood to reach a cell crossed the lowest possible ridge.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Cell = [number, number];

interface Item {
    h: number;
    r: number;
    c: number;
    label: number;
}

function less(a: Item, b: Item): boolean {
    if (a.h !== b.h) return a.h < b.h;
    if (a.r !== b.r) return a.r < b.r;
    if (a.c !== b.c) return a.c < b.c;
    return a.label < b.label;
}

function ridgeHeights(rows: number, cols: number, seeds: Cell[]): number[][] {
    return Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
            let best = Number.POSITIVE_INFINITY;
            for (const [sr, sc] of seeds) best = Math.min(best, Math.hypot(r - sr, c - sc));
            return Math.round(best * 10);
        }),
    );
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { heights?: number[][]; seeds?: Cell[] } | null) ?? {};
    const seeds: Cell[] = (task.seeds ?? [
        [1, 1],
        [7, 7],
    ]).map(([r, c]) => [Math.max(0, Math.floor(r)), Math.max(0, Math.floor(c))] as Cell);
    const heights = task.heights ?? ridgeHeights(9, 9, seeds);
    const rows = heights.length;
    const cols = heights[0]?.length ?? 0;
    const labels: number[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => -1));
    seeds.forEach(([r, c], index) => {
        if (r < rows && c < cols) (labels[r] as number[])[c] = index;
    });

    const heap: Item[] = [];
    const push = (item: Item): void => {
        heap.push(item);
        let i = heap.length - 1;
        while (i > 0) {
            const parent = (i - 1) >> 1;
            if (!less(heap[i] as Item, heap[parent] as Item)) break;
            [heap[i], heap[parent]] = [heap[parent] as Item, heap[i] as Item];
            i = parent;
        }
    };
    const pop = (): Item => {
        const top = heap[0] as Item;
        const last = heap.pop() as Item;
        if (heap.length > 0) {
            heap[0] = last;
            let i = 0;
            for (;;) {
                const left = 2 * i + 1;
                const right = left + 1;
                let best = i;
                if (left < heap.length && less(heap[left] as Item, heap[best] as Item)) best = left;
                if (right < heap.length && less(heap[right] as Item, heap[best] as Item)) best = right;
                if (best === i) break;
                [heap[i], heap[best]] = [heap[best] as Item, heap[i] as Item];
                i = best;
            }
        }
        return top;
    };

    let step = 0;
    const seedSet = new Set(seeds.map(([r, c]) => `${r},${c}`));
    const snapshot = (
        current: Cell | null,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | string[]> = {},
    ): VisualFrame => {
        const labeled = labels.flat().filter((value) => value >= 0).length;
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const label = labels[r]?.[c] ?? -1;
                const isCurrent = current !== null && current[0] === r && current[1] === c;
                const state: EntityState = isCurrent
                    ? "active"
                    : seedSet.has(`${r},${c}`)
                      ? "sorted"
                      : label >= 0
                        ? "visited"
                        : "unvisited";
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell" as const,
                    label: label >= 0 ? String(label) : ".",
                    value: heights[r]?.[c] ?? 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c, height: heights[r]?.[c] ?? 0, label },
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
            meta: { rows, cols, seeds: seeds.length, labeled, ...meta },
        };
    };

    yield snapshot(null, `Seed ${seeds.length} label(s) on a ${rows}x${cols} terrain.`, 0, {
        labels: labels.map((row) => row.join(",")),
    });

    for (let index = 0; index < seeds.length; index += 1) {
        const [r, c] = seeds[index] as Cell;
        for (const [dr, dc] of [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
        ] as Cell[]) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
            push({ h: heights[nr]?.[nc] ?? 0, r: nr, c: nc, label: index });
        }
    }
    yield snapshot(null, `Push the neighbors of every seed onto the frontier.`, 1, {
        frontier: heap.length,
    });

    while (heap.length > 0) {
        const item = pop();
        yield snapshot([item.r, item.c], `Pop cell (${item.r}, ${item.c}) at height ${item.h}.`, 2, {
            row: item.r,
            col: item.c,
            height: item.h,
        });
        if ((labels[item.r]?.[item.c] ?? -1) >= 0) {
            yield snapshot([item.r, item.c], `Cell (${item.r}, ${item.c}) already has a label; skip.`, 3, {
                row: item.r,
                col: item.c,
            });
            continue;
        }
        (labels[item.r] as number[])[item.c] = item.label;
        yield snapshot([item.r, item.c], `Label cell (${item.r}, ${item.c}) with ${item.label}.`, 4, {
            row: item.r,
            col: item.c,
            label: item.label,
        });

        let pushed = 0;
        for (const [dr, dc] of [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
        ] as Cell[]) {
            const nr = item.r + dr;
            const nc = item.c + dc;
            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
            if ((labels[nr]?.[nc] ?? -1) >= 0) continue;
            push({ h: heights[nr]?.[nc] ?? 0, r: nr, c: nc, label: item.label });
            pushed += 1;
        }
        yield snapshot([item.r, item.c], `Push ${pushed} unlabeled neighbor(s) with label ${item.label}.`, 5, {
            row: item.r,
            col: item.c,
            pushed,
            frontier: heap.length,
        });
    }

    yield snapshot(null, `Frontier is empty after ${step} step(s).`, 6);
    yield snapshot(null, `Watershed complete: ${labels.flat().filter((value) => value >= 0).length} of ${rows * cols} cells labeled.`, 7, {
        labels: labels.map((row) => row.join(",")),
        regions: seeds.length,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine rain falling on a terrain and each seed starting a colored lake. Water rises everywhere at the same rate, so a lake only spills over a ridge when the water is high enough. The lowest frontier cell is always the next one to be flooded, which means the first lake to touch a cell got there over the lowest possible ridge. Where two lakes meet, the ridge line becomes the boundary.",
        invariants: [
            "Every cell is labeled at most once.",
            "The frontier holds only unlabeled cells adjacent to labeled ones.",
            "The popped cell has the smallest height (then row, column, label) on the frontier.",
        ],
        correctness:
            "Priority flooding is a best-first search where the path cost is the maximum height crossed. When a cell is popped, every path with a lower maximum has already been explored, because all cells on such a path would have been popped earlier. So the label that reaches the cell first attains the minimum bottleneck distance to any seed, and the boundary between labels lies on the ridges that separate the catchments.",
        complexityRationale:
            "Each cell enters the heap at most once per adjacent labeled neighbor, a constant number of times, and each heap operation costs O(log(rows * cols)). Labels and the frontier each use O(rows * cols) memory.",
        uses: [
            "Splitting microscopy images into touching objects",
            "Terrain and remote-sensing catchment delineation",
            "Seeding interactive image segmentation",
        ],
        references: [
            "Beucher and Lantuejoul, Use of Watersheds in Contour Detection, Proc. Image Processing (1979)",
            "Meyer, Color Image Segmentation, Proc. ICIP (1992)",
            "Soille, Morphological Image Analysis, Springer",
        ],
        workedExample:
            "On a 3x3 terrain with heights [[0,1,0],[1,2,1],[0,1,0]] and seeds at the two corners of height 0, the center ridge of height 2 is claimed by whichever flood reaches it first; the other seed keeps the three cells on its side. Both regions are connected and contain their seed.",
    },
    id: "watershed-segmentation",
    name: "Watershed Segmentation",
    category: "geometry",
    complexity: { time: "O(rows * cols * log(rows * cols))", space: "O(rows * cols)" },
    defaultInput: {
        seeds: [
            [1, 1],
            [7, 7],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "mark each seed with a distinct label; leave every other cell unlabeled",
        "push the neighbors of every seed into a priority queue ordered by height",
        "pop the lowest cell from the queue",
        "if the cell is already labeled, skip it",
        "otherwise give it the label of the flood that pushed it",
        "push its unlabeled neighbors with the same label",
        "repeat until the queue is empty",
        "done: every cell belongs to the catchment of one seed",
    ],
};

export default module;
