/**
 * canny-edge-detection.ts – Canny Edge Detection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The classic four-stage edge detector. A Gaussian blur suppresses noise, a
 * Sobel operator gives the gradient magnitude and direction, non-maximum
 * suppression thins the ridge to one pixel across, and hysteresis keeps weak
 * pixels only when they connect to a strong one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rows · cols) – every stage is a local filter
 *   Space: O(rows · cols) – one working grid per stage
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pixel being processed is YELLOW (comparing).
 *   - Strong pixels are GREEN (sorted), weak ones PINK (highlight).
 *   - Final edge pixels are BLUE (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A kept pixel is a local maximum along its gradient direction.
 *   - Every final edge pixel connects to at least one strong pixel.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Grid = number[][];
type Pixel = [number, number];

const SOBEL_X: Grid = [
    [-1, 0, 1],
    [-2, 0, 2],
    [-1, 0, 1],
];
const SOBEL_Y: Grid = [
    [-1, -2, -1],
    [0, 0, 0],
    [1, 2, 1],
];
const GAUSS: Grid = [
    [1, 2, 1],
    [2, 4, 2],
    [1, 2, 1],
];

const clamp = (value: number, lo: number, hi: number): number => Math.min(Math.max(value, lo), hi);

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { image?: Grid; highThreshold?: number; lowThreshold?: number } | null) ?? {};
    const image: Grid = task.image ?? [
        [10, 10, 10, 200, 200, 200],
        [10, 10, 10, 200, 200, 200],
        [10, 10, 10, 200, 200, 200],
        [10, 10, 10, 200, 200, 200],
        [10, 10, 10, 200, 200, 200],
        [10, 10, 10, 200, 200, 200],
    ];
    const high = task.highThreshold ?? 200;
    const low = task.lowThreshold ?? 60;
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    let step = 0;

    const makeCells = (
        values: Grid,
        states: Map<string, EntityState>,
        label: (value: number) => string,
    ): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const value = values[r]?.[c] ?? 0;
                cells.push({
                    id: `px-${r}-${c}`,
                    type: "cell" as const,
                    label: label(value),
                    value,
                    state: states.get(`${r},${c}`) ?? "idle",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c },
                });
            }
        }
        return cells;
    };

    const emit = (
        values: Grid,
        states: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue>,
        label: (value: number) => string = (value) => String(Math.round(value)),
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(values, states, label),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { rows, cols, ...meta },
    });

    if (rows === 0 || cols === 0) {
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "Empty image – no edges.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { rows, cols },
        };
        return;
    }

    yield emit(image, new Map(), `Input image ${rows} by ${cols}.`, 0, { stage: "input" });

    const blur: Grid = image.map((row, r) =>
        row.map((_, c) => {
            let sum = 0;
            for (let dr = -1; dr <= 1; dr += 1) {
                for (let dc = -1; dc <= 1; dc += 1) {
                    const rr = clamp(r + dr, 0, rows - 1);
                    const cc = clamp(c + dc, 0, cols - 1);
                    sum += (image[rr]?.[cc] ?? 0) * (GAUSS[dr + 1]?.[dc + 1] ?? 0);
                }
            }
            return sum / 16;
        }),
    );
    yield emit(blur, new Map(), "Gaussian blur smooths the image.", 1, { stage: "blur" });

    const gx: Grid = blur.map(() => new Array<number>(cols).fill(0));
    const gy: Grid = blur.map(() => new Array<number>(cols).fill(0));
    const mag: Grid = blur.map(() => new Array<number>(cols).fill(0));

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            let sx = 0;
            let sy = 0;
            for (let dr = -1; dr <= 1; dr += 1) {
                for (let dc = -1; dc <= 1; dc += 1) {
                    const rr = clamp(r + dr, 0, rows - 1);
                    const cc = clamp(c + dc, 0, cols - 1);
                    const value = blur[rr]?.[cc] ?? 0;
                    sx += value * (SOBEL_X[dr + 1]?.[dc + 1] ?? 0);
                    sy += value * (SOBEL_Y[dr + 1]?.[dc + 1] ?? 0);
                }
            }
            if (gx[r]) gx[r][c] = sx;
            if (gy[r]) gy[r][c] = sy;
            if (mag[r]) mag[r][c] = Math.hypot(sx, sy);
            yield emit(
                mag,
                new Map([[`${r},${c}`, "comparing"]]),
                `Sobel at (${r}, ${c}): gx ${sx.toFixed(1)}, gy ${sy.toFixed(1)}.`,
                2,
                { stage: "gradient" },
            );
        }
    }

    const nms: Grid = mag.map(() => new Array<number>(cols).fill(0));
    const at = (grid: Grid, r: number, c: number): number => {
        if (r < 0 || c < 0 || r >= rows || c >= cols) return 0;
        return grid[r]?.[c] ?? 0;
    };

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const angle = ((Math.atan2(at(gy, r, c), at(gx, r, c)) * 180) / Math.PI + 180) % 180;
            let a: Pixel;
            let b: Pixel;
            if (angle < 22.5 || angle >= 157.5) {
                a = [r, c - 1];
                b = [r, c + 1];
            } else if (angle < 67.5) {
                a = [r - 1, c + 1];
                b = [r + 1, c - 1];
            } else if (angle < 112.5) {
                a = [r - 1, c];
                b = [r + 1, c];
            } else {
                a = [r - 1, c - 1];
                b = [r + 1, c + 1];
            }
            const value = at(mag, r, c);
            const keep = value >= at(mag, a[0], a[1]) && value > at(mag, b[0], b[1]);
            if (nms[r]) nms[r][c] = keep ? value : 0;
            yield emit(
                nms,
                new Map([[`${r},${c}`, keep ? "sorted" : "comparing"]]),
                keep ? `Keep (${r}, ${c}) as a ridge pixel.` : `Suppress (${r}, ${c}).`,
                3,
                { stage: "nms" },
            );
        }
    }

    const strong = new Set<string>();
    const weak = new Set<string>();
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const value = at(nms, r, c);
            if (value >= high) strong.add(`${r},${c}`);
            else if (value >= low) weak.add(`${r},${c}`);
            const states = new Map<string, EntityState>();
            if (strong.has(`${r},${c}`)) states.set(`${r},${c}`, "sorted");
            else if (weak.has(`${r},${c}`)) states.set(`${r},${c}`, "highlight");
            else states.set(`${r},${c}`, "comparing");
            yield emit(
                nms,
                states,
                value >= high ? `(${r}, ${c}) is strong.` : value >= low ? `(${r}, ${c}) is weak.` : `(${r}, ${c}) is dropped.`,
                4,
                { stage: "threshold" },
            );
        }
    }

    const edge: Grid = nms.map((row) => row.map(() => 0));
    const queue: Pixel[] = [];
    for (const key of strong) {
        const [r, c] = key.split(",").map(Number) as Pixel;
        if (edge[r]) edge[r][c] = 1;
        queue.push([r, c]);
    }
    yield emit(edge, new Map(), `Hysteresis starts from ${queue.length} strong pixel(s).`, 5, { stage: "hysteresis" });

    let head = 0;
    while (head < queue.length) {
        const [r, c] = queue[head] ?? [0, 0];
        head += 1;
        for (let dr = -1; dr <= 1; dr += 1) {
            for (let dc = -1; dc <= 1; dc += 1) {
                const rr = r + dr;
                const cc = c + dc;
                if (!weak.has(`${rr},${cc}`)) continue;
                if ((edge[rr]?.[cc] ?? 0) === 1) continue;
                if (edge[rr]) edge[rr][cc] = 1;
                queue.push([rr, cc]);
                yield emit(
                    edge,
                    new Map([[`${rr},${cc}`, "path"]]),
                    `Grow edge to weak pixel (${rr}, ${cc}).`,
                    5,
                    { stage: "hysteresis" },
                );
            }
        }
    }

    const edges: number[][] = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            if ((edge[r]?.[c] ?? 0) === 1) edges.push([r, c]);
        }
    }
    const finalStates = new Map<string, EntityState>();
    for (const [r, c] of edges) finalStates.set(`${r},${c}`, "path");
    yield emit(
        edge,
        finalStates,
        `Done: ${edges.length} edge pixel(s).`,
        6,
        { stage: "final", edgeCount: edges.length, edges },
        (value) => (value === 1 ? "E" : "."),
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An edge is where brightness changes fastest, so the gradient magnitude marks candidates. Blurring first removes noise, thinning keeps only the crest of each ridge, and hysteresis stops faint noise from becoming an edge unless it grows out of a strong one.",
        invariants: [
            "Non-maximum suppression only keeps pixels that beat their neighbors along the gradient.",
            "Strong pixels always survive hysteresis.",
            "A weak pixel survives only if it is connected to a strong pixel.",
        ],
        correctness:
            "The Sobel operator is a finite-difference estimate of the image gradient, so its magnitude peaks across a boundary. Comparing against the two neighbors along the quantized gradient direction keeps exactly the ridge pixels. Hysteresis is a flood fill from strong seeds through weak pixels, which is precisely the connectivity rule, so the final set is closed under adjacency to the surviving component.",
        complexityRationale:
            "Blur, gradients, suppression, thresholds, and hysteresis each touch every pixel a constant number of times, so the total is O(rows · cols). Each stage stores one grid of the same size.",
        uses: [
            "Preprocessing for shape and line detection",
            "Object boundary extraction in vision pipelines",
            "Medical and satellite image segmentation",
        ],
        references: [
            "Canny, A Computational Approach to Edge Detection, PAMI 1986",
            "Gonzalez and Woods, Digital Image Processing, Chapter 10",
        ],
        workedExample:
            "On a vertical step from 10 to 200, the Sobel x response is largest at the two columns beside the jump. Non-maximum suppression keeps the crest, and hysteresis retains the whole vertical line because every pixel connects to a strong neighbor.",
    },
    id: "canny-edge-detection",
    name: "Canny Edge Detection",
    category: "geometry",
    complexity: { time: "O(rows · cols)", space: "O(rows · cols)" },
    defaultInput: {
        image: [
            [10, 10, 10, 200, 200, 200],
            [10, 10, 10, 200, 200, 200],
            [10, 10, 10, 200, 200, 200],
            [10, 10, 10, 200, 200, 200],
            [10, 10, 10, 200, 200, 200],
            [10, 10, 10, 200, 200, 200],
        ],
        highThreshold: 200,
        lowThreshold: 60,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start: read grayscale image I",
        "smooth <- Gaussian blur of I",
        "for each pixel: gx, gy <- Sobel gradients; mag <- hypot(gx, gy)",
        "keep a pixel only if mag is a local maximum along its gradient direction",
        "mark kept pixels strong when mag >= high, weak when low <= mag < high",
        "grow edges from strong pixels through connected weak pixels",
        "done: final edge map",
    ],
};

export default module;
