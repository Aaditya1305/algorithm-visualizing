/**
 * scanline-polygon-fill.ts – Scanline Polygon Fill (even-odd rule)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Rasterize the interior of a simple polygon onto a pixel grid. For each
 * horizontal scanline we intersect it with every polygon edge, sort the x
 * values, and fill the pixels between consecutive intersection pairs. Toggling
 * "inside" at every crossing is the even-odd rule, which handles concave
 * polygons and holes without any special casing.
 *
 *   x_intersection = xa + (y - ya) · (xb - xa) / (yb - ya)
 *
 * Edges are treated half-open, (ya > y) ≠ (yb > y), so a vertex shared by two
 * edges is counted exactly once and no scanline double-counts it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(H · E log E) for H scanlines and E edges (sorting per row)
 *   Space: O(W · H) for the pixel grid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One row of cells is one scanline.
 *   - Pixels inside the polygon are GREEN (sorted).
 *   - The span being filled on this pass is BLUE (active).
 *   - Everything outside stays GREY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The filled set equals the point-in-polygon test at every pixel center.
 *   - Filling is idempotent: overlapping spans never double-count.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

/**
 * Build a grid of cell entities for a frame.
 *
 * @param rows Number of pixel rows.
 * @param cols Number of pixel columns.
 * @param filled Which pixels are inside the polygon.
 * @param states Optional `row,col` → state overrides.
 * @returns Cell entities with row/col metadata (grid layout).
 */
function makeCells(
    rows: number,
    cols: number,
    filled: boolean[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            const inside = filled[row]?.[col] ?? false;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: inside ? "1" : "0",
                value: inside ? 1 : 0,
                state: states.get(`${row},${col}`) ?? (inside ? "sorted" : "unvisited"),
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
 * The Scanline Polygon Fill generator.
 *
 * @param input `{ vertices }` – polygon vertices in order.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { vertices?: Pt[] } | null) ?? {};
    const polygon: Pt[] = (task.vertices ?? [
        [2, 2],
        [8, 2],
        [8, 5],
        [5, 5],
        [5, 8],
        [2, 8],
    ]).map(([x, y]) => [Number(x), Number(y)] as Pt);
    let step = 0;

    if (polygon.length < 3) {
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "A polygon needs at least three vertices – nothing to fill.",
            codeLineNumber: 7,
            layout: "grid",
            meta: { area: 0 },
        };
        return;
    }

    const xs = polygon.map((p) => p[0]);
    const ys = polygon.map((p) => p[1]);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const maxX = Math.max(...xs);
    const maxY = Math.max(...ys);
    const cols = Math.max(1, Math.ceil(maxX - minX));
    const rows = Math.max(1, Math.ceil(maxY - minY));
    const filled: boolean[][] = Array.from({ length: rows }, () =>
        new Array<boolean>(cols).fill(false),
    );

    const countFilled = (): number =>
        filled.reduce((sum, row) => sum + row.filter(Boolean).length, 0);

    const emit = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState> = new Map(),
        meta: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(rows, cols, filled, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { rows, cols, filled: countFilled(), ...meta },
    });

    yield emit(`Scan-convert a ${polygon.length}-vertex polygon onto a ${cols}×${rows} pixel grid.`, 0, new Map(), {
        area: countFilled(),
    });

    for (let row = 0; row < rows; row += 1) {
        const sampleY = minY + row + 0.5;
        const rowStates = new Map<string, EntityState>();
        for (let col = 0; col < cols; col += 1) {
            rowStates.set(`${row},${col}`, filled[row]?.[col] ? "sorted" : "comparing");
        }

        yield emit(`Scanline ${row}: sample at y = ${sampleY}.`, 1, rowStates, { row, sampleY });

        const crossings: number[] = [];
        for (let i = 0; i < polygon.length; i += 1) {
            const a = polygon[i] as Pt;
            const b = polygon[(i + 1) % polygon.length] as Pt;
            if ((a[1] > sampleY) !== (b[1] > sampleY)) {
                const t = (sampleY - a[1]) / (b[1] - a[1]);
                crossings.push(a[0] + t * (b[0] - a[0]));
            }
        }

        yield emit(
            `Row ${row}: ${crossings.length} edge crossings at x = [${crossings.map((x) => x.toFixed(2)).join(", ")}].`,
            2,
            rowStates,
            { row, crossings: crossings.map((x) => Number(x.toFixed(3))) },
        );

        crossings.sort((p, q) => p - q);
        yield emit(
            `Sort crossings left to right: [${crossings.map((x) => x.toFixed(2)).join(", ")}].`,
            3,
            rowStates,
            { row },
        );

        for (let k = 0; k + 1 < crossings.length; k += 2) {
            const x1 = crossings[k] as number;
            const x2 = crossings[k + 1] as number;
            const span: number[] = [];
            for (let col = 0; col < cols; col += 1) {
                const centerX = minX + col + 0.5;
                if (centerX >= x1 && centerX < x2) {
                    span.push(col);
                }
            }

            const spanStates = new Map<string, EntityState>();
            for (const col of span) {
                spanStates.set(`${row},${col}`, "active");
            }
            yield emit(
                `Pair ${x1.toFixed(2)} → ${x2.toFixed(2)}: ${span.length} pixel centers lie inside.`,
                4,
                spanStates,
                { row, span: span.length },
            );

            for (const col of span) {
                filled[row]![col] = true;
            }
            yield emit(
                `Mark row ${row} columns ${span.length === 0 ? "(none)" : `${span[0]}..${span[span.length - 1]}`} as inside.`,
                5,
                new Map(span.map((col) => [`${row},${col}`, "sorted"] as [string, EntityState])),
                { row },
            );
        }
    }

    const area = countFilled();
    yield emit("All scanlines processed – the interior is complete.", 6, new Map(), { area });

    yield emit(`Answer: ${area} pixels inside the polygon.`, 7, new Map(), { area });
}

/** The Scanline Polygon Fill module, registered with the engine. */
const module: AlgorithmModule = {
    id: "scanline-polygon-fill",
    name: "Scanline Polygon Fill",
    category: "geometry",
    complexity: { time: "O(H·E log E)", space: "O(W·H)" },
    defaultInput: {
        vertices: [
            [2, 2],
            [8, 2],
            [8, 5],
            [5, 5],
            [5, 8],
            [2, 8],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up an empty pixel grid and the polygon edges",
        "for each scanline y through the grid",
        "collect x where an edge crosses y: x <- xa + (y - ya)(xb - xa)/(yb - ya)",
        "sort the crossing x values",
        "walk the crossings in pairs, toggling inside at each one",
        "fill every pixel center between a pair",
        "after the last scanline the interior is complete",
        "answer <- the filled grid",
    ],
    education: {
        intuition:
            "A horizontal line cuts a simple polygon into alternating outside and inside stretches. Crossing an edge flips the side, so sorting the intersections and filling between the first and second, third and fourth, and so on paints exactly the interior – even for concave shapes. Repeating this for every row rasterizes the polygon.",
        invariants: [
            "On a scanline, the parity of crossings to the left of a pixel tells whether it is inside.",
            "The half-open edge test counts a shared vertex exactly once.",
            "Filling a span only turns pixels on, never off, so passes are idempotent.",
        ],
        correctness:
            "For any point not on the boundary, a ray to the left crosses the polygon boundary an odd number of times exactly when the point is inside (Jordan curve theorem). The algorithm's sorted crossing pairs encode precisely those parity changes, so each pixel center is filled iff it is inside. Half-open edge tests remove the only ambiguity, at vertices.",
        complexityRationale:
            "Each of H scanlines tests E edges and sorts at most E crossings, giving O(H·E log E) time. The grid holds W·H pixels, each written at most once.",
        uses: [
            "Rasterizing vector graphics and fonts",
            "Filling polygons in CAD and game engines",
            "Mask generation for clipping and collision",
        ],
        references: [
            "Foley, van Dam, Feiner, and Hughes, Computer Graphics: Principles and Practice",
            "Hearn and Baker, Computer Graphics with OpenGL",
            "Pineda, 'A parallel algorithm for polygon rasterization', SIGGRAPH 1988",
        ],
        workedExample:
            "For the 6×6 grid around the L-shaped polygon, row 0 (y = 2.5) crosses the two vertical edges at x = 2 and x = 8, filling six pixels. Row 4 (y = 6.5) crosses at x = 2 and x = 5, filling three pixels. The total is 27, matching the polygon area 6·3 + 3·3.",
    },
};

export default module;
