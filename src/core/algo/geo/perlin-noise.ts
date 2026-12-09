/**
 * perlin-noise.ts - Perlin Gradient Noise (2D)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Perlin noise interpolates random gradients on an integer lattice. For a
 * point inside a unit cell with local offsets (dx, dy):
 *
 *   n_corner = gradient(corner) · (dx, dy) offset to that corner
 *   u = fade(dx), v = fade(dy), fade(t) = t³(t(6t - 15) + 10)
 *   value = lerp(v, lerp(u, n00, n10), lerp(u, n01, n11))
 *
 * The fade polynomial makes the field smooth across cell borders, and the dot
 * products make it zero at every lattice point.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) per sample
 *   Space: O(1) per sample
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Lattice corners are nodes carrying a gradient direction.
 *   - The four corners of the current cell are YELLOW (comparing).
 *   - Computed field values are cells colored by sign (GREEN positive).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The value is zero at every integer lattice point.
 *   - The value lies in [-1, 1] after the √2 scaling.
 *   - The field is continuous and deterministic for a fixed seed.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const SPACING = 50;

/**
 * Hash a lattice coordinate and seed to an unsigned 32-bit integer.
 *
 * @param ix Integer x.
 * @param iy Integer y.
 * @param seed Seed value.
 * @returns A well-mixed 32-bit hash.
 */
function hash2(ix: number, iy: number, seed: number): number {
    let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return h >>> 0;
}

/**
 * Unit gradient at a lattice corner.
 *
 * @param ix Integer x.
 * @param iy Integer y.
 * @param seed Seed value.
 * @returns A unit vector.
 */
function gradientAt(ix: number, iy: number, seed: number): [number, number] {
    const angle = (hash2(ix, iy, seed) / 4294967296) * Math.PI * 2;
    return [Math.cos(angle), Math.sin(angle)];
}

/**
 * Smoothstep-style fade used by Perlin noise.
 *
 * @param t Fraction in [0, 1].
 * @returns The faded fraction.
 */
function fade(t: number): number {
    return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Two-dimensional Perlin noise.
 *
 * @param x Continuous x.
 * @param y Continuous y.
 * @param seed Seed value.
 * @returns A value in roughly [-1, 1].
 */
export function perlin2(x: number, y: number, seed: number): number {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const dx = x - x0;
    const dy = y - y0;
    const u = fade(dx);
    const v = fade(dy);

    const dot = (ix: number, iy: number, ox: number, oy: number): number => {
        const g = gradientAt(ix, iy, seed);
        return g[0] * ox + g[1] * oy;
    };

    const n00 = dot(x0, y0, dx, dy);
    const n10 = dot(x0 + 1, y0, dx - 1, dy);
    const n01 = dot(x0, y0 + 1, dx, dy - 1);
    const n11 = dot(x0 + 1, y0 + 1, dx - 1, dy - 1);

    const nx0 = n00 + u * (n10 - n00);
    const nx1 = n01 + u * (n11 - n01);
    return Math.SQRT2 * (nx0 + v * (nx1 - nx0));
}

/**
 * The Perlin noise generator.
 *
 * @param input `{ cells, seed }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { cells?: number; seed?: number } | null) ?? {};
    const cells = Math.max(2, Math.min(8, Math.floor(task.cells ?? 5)));
    const seed = Math.floor(task.seed ?? 7);
    const field: number[][] = Array.from({ length: cells }, () => new Array<number>(cells).fill(0));
    const done: boolean[][] = Array.from({ length: cells }, () =>
        new Array<boolean>(cells).fill(false),
    );
    let step = 0;

    const gradients = (active: Set<string>): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let iy = 0; iy <= cells; iy += 1) {
            for (let ix = 0; ix <= cells; ix += 1) {
                const g = gradientAt(ix, iy, seed);
                const id = `g-${ix}-${iy}`;
                out.push({
                    id,
                    type: "node" as const,
                    label: "",
                    value: [g[0], g[1]],
                    state: (active.has(id) ? "comparing" : "idle") as EntityState,
                    x: ix * SPACING,
                    y: iy * SPACING,
                    width: 0,
                    height: 0,
                    metadata: { ix, iy, gx: g[0], gy: g[1] },
                });
            }
        }
        return out;
    };

    const valueCells = (): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let j = 0; j < cells; j += 1) {
            for (let i = 0; i < cells; i += 1) {
                if (!done[j]?.[i]) continue;
                const value = field[j]?.[i] ?? 0;
                out.push({
                    id: `c-${i}-${j}`,
                    type: "cell" as const,
                    label: value.toFixed(2),
                    value,
                    state: (value >= 0 ? "sorted" : "visited") as EntityState,
                    x: (i + 0.5) * SPACING,
                    y: (j + 0.5) * SPACING,
                    width: 40,
                    height: 40,
                    metadata: { i, j, value },
                });
            }
        }
        return out;
    };

    const queryNode = (i: number, j: number, state: EntityState): VisualEntity => ({
        id: "query",
        type: "node" as const,
        label: "",
        value: [i + 0.5, j + 0.5],
        state,
        x: (i + 0.5) * SPACING,
        y: (j + 0.5) * SPACING,
        width: 0,
        height: 0,
        metadata: { i, j },
    });

    const frame = (
        line: number,
        active: Set<string>,
        query: VisualEntity | null,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: [...gradients(active), ...valueCells(), ...(query ? [query] : [])],
        edges: [],
        description,
        codeLineNumber: line,
        layout: "point",
        meta,
    });

    yield frame(
        0,
        new Set(),
        null,
        `Set up ${(cells + 1) ** 2} lattice gradients from seed ${seed}.`,
        {
            seed,
            cells,
        },
    );

    for (let j = 0; j < cells; j += 1) {
        for (let i = 0; i < cells; i += 1) {
            const corners = new Set([
                `g-${i}-${j}`,
                `g-${i + 1}-${j}`,
                `g-${i}-${j + 1}`,
                `g-${i + 1}-${j + 1}`,
            ]);
            yield frame(
                1,
                corners,
                queryNode(i, j, "comparing"),
                `Sample cell (${i},${j}): locate its four corners.`,
                {
                    i,
                    j,
                },
            );

            const dx = 0.5;
            const dy = 0.5;
            const cornersWithOffset: Array<[number, number, number, number]> = [
                [i, j, dx, dy],
                [i + 1, j, dx - 1, dy],
                [i, j + 1, dx, dy - 1],
                [i + 1, j + 1, dx - 1, dy - 1],
            ];
            const dots = cornersWithOffset.map(([cx, cy, ox, oy]) => {
                const g = gradientAt(cx, cy, seed);
                return g[0] * ox + g[1] * oy;
            });
            yield frame(
                2,
                corners,
                queryNode(i, j, "active"),
                "Dot each corner gradient with the offset to the sample.",
                {
                    i,
                    j,
                    dot00: dots[0] ?? 0,
                    dot10: dots[1] ?? 0,
                    dot01: dots[2] ?? 0,
                    dot11: dots[3] ?? 0,
                },
            );

            const u = fade(dx);
            const v = fade(dy);
            yield frame(
                3,
                corners,
                queryNode(i, j, "highlight"),
                `Fade weights u = ${u.toFixed(3)}, v = ${v.toFixed(3)}.`,
                {
                    i,
                    j,
                    u,
                    v,
                },
            );

            const nx0 = (dots[0] ?? 0) + u * ((dots[1] ?? 0) - (dots[0] ?? 0));
            const nx1 = (dots[2] ?? 0) + u * ((dots[3] ?? 0) - (dots[2] ?? 0));
            const value = Math.SQRT2 * (nx0 + v * (nx1 - nx0));
            field[j]![i] = value;
            done[j]![i] = true;
            yield frame(
                4,
                corners,
                queryNode(i, j, "sorted"),
                `Value = ${value.toFixed(4)} from the bilinear blend.`,
                {
                    i,
                    j,
                    value,
                },
            );
        }
    }

    yield frame(5, new Set(), null, `Sampled ${cells * cells} points; the field is complete.`, {
        cells,
    });
    yield frame(6, new Set(), null, "Done: the Perlin noise height field.", {
        field: field.map((row) => row.map((value) => Number(value.toFixed(6)))),
    });
}

/** The Perlin noise module, registered with the engine. */
const module: AlgorithmModule = {
    id: "perlin-noise",
    name: "Perlin Noise",
    category: "geometry",
    complexity: { time: "O(1) per sample", space: "O(1) per sample" },
    defaultInput: { cells: 5, seed: 7 },
    visualType: "point",
    run,
    pseudocode: [
        "set up a seeded gradient at every lattice corner",
        "for each sample point: find the unit cell containing it and the local offsets",
        "for each of the four corners: dot the corner gradient with the offset to the point",
        "blend the four dot products with the smoothstep fade weights u and v",
        "value <- bilinear interpolation of the corner contributions, scaled to [-1,1]",
        "repeat over the whole grid to build the noise field",
        "done: the Perlin noise height field",
    ],
    education: {
        intuition:
            "Random values per lattice point look blocky. Perlin noise instead stores a random direction at each corner and asks how much the offset to the sample agrees with that direction. Neighboring cells share corners, so the field joins smoothly, and the fade polynomial flattens the blend at the borders.",
        invariants: [
            "The field is exactly zero at integer lattice points.",
            "Each corner contributes a dot product of a unit gradient with the sample offset.",
            "The fade weights are 0 and 1 with zero slope at the cell borders.",
        ],
        correctness:
            "Within one cell the value is a bilinear blend of four dot-product terms. As the sample approaches a border, the fade weight tends to 0 or 1, so the blend reduces to the neighboring pair of corners and the shared edge values match from both sides; hence the field is continuous. At an integer point all offsets are zero or axis-aligned, and the dot products cancel pairwise, so the value is zero.",
        complexityRationale:
            "Each sample evaluates four hashes, four dot products, and a fixed number of arithmetic operations, so time and space per sample are O(1). Building an N by N field costs O(N²).",
        uses: [
            "Procedural terrain, textures, and clouds",
            "Organic displacement in modeling",
            "Teaching gradient noise and interpolation",
        ],
        references: [
            "Perlin, An Image Synthesizer, SIGGRAPH 1985",
            "Perlin, Improving Noise, SIGGRAPH 2002",
        ],
        workedExample:
            "At (0.5, 0.5) the four corners are the integer points around the sample, the offsets are all 0.5 in magnitude, and the fade weight is fade(0.5) = 0.5. The result is the average of the four corner dot products times √2.",
    },
};

export default module;
