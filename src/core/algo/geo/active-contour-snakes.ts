/**
 * active-contour-snakes.ts – Greedy active contour (snake) energy minimization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A closed polyline is pulled toward image edges while internal forces keep it
 * smooth. Each point is scored with three terms: continuity (it should stay
 * close to its previous neighbor), curvature (it should not make sharp turns),
 * and external energy (it should sit where the image gradient is large). Points
 * are visited in order and each one moves to the best position in its 3x3
 * neighborhood, so the contour slithers onto the object boundary and stops.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * points * 9) – nine candidate positions per point
 *   Space: O(rows * cols) for the gradient plus O(points) for the contour
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The contour is a closed cycle of nodes.
 *   - The point being moved is YELLOW (comparing); moved points are CYAN.
 *   - The settled contour is GREEN (sorted) on the final frame.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The contour keeps a fixed number of points and stays closed.
 *   - Every move lowers that point's local energy against fixed neighbors.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const ROWS = 21;
const COLS = 21;
const CENTER = 10;
const OBJECT_RADIUS = 6;

function defaultImage(): number[][] {
    return Array.from({ length: ROWS }, (_, r) =>
        Array.from({ length: COLS }, (_, c) => {
            const d = Math.hypot(r - CENTER, c - CENTER);
            return Math.round(255 * Math.exp(-((d - OBJECT_RADIUS) ** 2) / 4));
        }),
    );
}

function defaultSnake(): Pt[] {
    const points: Pt[] = [];
    for (let i = 0; i < 12; i += 1) {
        const angle = (2 * Math.PI * i) / 12;
        points.push([Math.round(CENTER + 9 * Math.sin(angle)), Math.round(CENTER + 9 * Math.cos(angle))]);
    }
    return points;
}

function clampIndex(value: number, limit: number): number {
    return Math.min(Math.max(value, 0), limit - 1);
}

function gradientMagnitude(image: number[][]): number[][] {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const at = (r: number, c: number): number => image[clampIndex(r, rows)]?.[clampIndex(c, cols)] ?? 0;
    const magnitude = Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
            const gx = (at(r, c + 1) - at(r, c - 1)) / 2;
            const gy = (at(r + 1, c) - at(r - 1, c)) / 2;
            return Math.hypot(gx, gy);
        }),
    );
    const max = Math.max(1e-9, ...magnitude.flat());
    return magnitude.map((row) => row.map((value) => value / max));
}

function localEnergy(candidate: Pt, prev: Pt, next: Pt, external: number, alpha: number, beta: number, gamma: number): number {
    const continuity = (candidate[0] - prev[0]) ** 2 + (candidate[1] - prev[1]) ** 2;
    const curvature = (prev[0] - 2 * candidate[0] + next[0]) ** 2 + (prev[1] - 2 * candidate[1] + next[1]) ** 2;
    return alpha * continuity + beta * curvature - gamma * external;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as {
        points?: Pt[];
        image?: number[][];
        alpha?: number;
        beta?: number;
        gamma?: number;
        iterations?: number;
    } | null) ?? {};
    const image = task.image ?? defaultImage();
    const points: Pt[] = (task.points ?? defaultSnake()).map(([x, y]) => [Math.round(x), Math.round(y)] as Pt);
    const alpha = task.alpha ?? 0.5;
    const beta = task.beta ?? 0.5;
    const gamma = task.gamma ?? 3;
    const iterations = Math.min(Math.max(Math.floor(task.iterations ?? 5), 1), 50);
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const gradient = gradientMagnitude(image);
    const n = points.length;
    let step = 0;

    const snapshot = (
        current: number,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string> = {},
        final = false,
    ): VisualFrame => {
        const entities: VisualEntity[] = points.map(([x, y], index) => {
            const state: EntityState = final
                ? "sorted"
                : index === current
                  ? "comparing"
                  : "idle";
            return {
                id: `snake-${index}`,
                type: "node" as const,
                label: String(index),
                value: [x, y],
                state,
                x: x * 20,
                y: (rows - 1 - y) * 20,
                width: 0,
                height: 0,
                metadata: { index, x, y },
            };
        });
        const edges: VisualEdge[] = points.map((_, index) => ({
            id: `sedge-${index}`,
            sourceId: `snake-${index}`,
            targetId: `snake-${(index + 1) % n}`,
            label: "",
            state: final ? "sorted" : "idle",
            directed: false,
        }));
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "point",
            meta: { points: n, iterations, alpha, beta, gamma, ...meta },
        };
    };

    const meanRadius = (): number =>
        points.reduce((sum, [x, y]) => sum + Math.hypot(x - CENTER, y - CENTER), 0) / Math.max(1, n);

    yield snapshot(-1, `Start with a closed contour of ${n} points around the object.`, 0, {
        radius: Number(meanRadius().toFixed(3)),
    });
    yield snapshot(-1, `Gradient magnitude normalized to [0, 1] over a ${rows}x${cols} image.`, 1, {
        maxGradient: 1,
    });

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        yield snapshot(-1, `Iteration ${iteration}: begin a sweep around the contour.`, 2, {
            iteration,
            radius: Number(meanRadius().toFixed(3)),
        });
        for (let i = 0; i < n; i += 1) {
            const prev = points[(i - 1 + n) % n] as Pt;
            const next = points[(i + 1) % n] as Pt;
            const from = points[i] as Pt;
            const externalAt = (p: Pt): number => gradient[clampIndex(p[1], rows)]?.[clampIndex(p[0], cols)] ?? 0;
            const before = localEnergy(from, prev, next, externalAt(from), alpha, beta, gamma);
            yield snapshot(
                i,
                `Point ${i}: measure continuity, curvature, and edge energy.`,
                3,
                { iteration, point: i, energy: Number(before.toFixed(4)) },
            );

            let best: Pt = from;
            let bestEnergy = before;
            for (let dy = -1; dy <= 1; dy += 1) {
                for (let dx = -1; dx <= 1; dx += 1) {
                    const candidate: Pt = [clampIndex(from[0] + dx, cols), clampIndex(from[1] + dy, rows)];
                    const energy = localEnergy(candidate, prev, next, externalAt(candidate), alpha, beta, gamma);
                    if (energy < bestEnergy) {
                        bestEnergy = energy;
                        best = candidate;
                    }
                }
            }
            yield snapshot(
                i,
                `Point ${i}: tried nine positions; best energy ${bestEnergy.toFixed(4)}.`,
                4,
                { iteration, point: i, bestEnergy: Number(bestEnergy.toFixed(4)) },
            );

            points[i] = best;
            yield snapshot(
                i,
                `Point ${i}: move from (${from[0]}, ${from[1]}) to (${best[0]}, ${best[1]}).`,
                5,
                {
                    iteration,
                    point: i,
                    prevX: prev[0],
                    prevY: prev[1],
                    nextX: next[0],
                    nextY: next[1],
                    fromX: from[0],
                    fromY: from[1],
                    toX: best[0],
                    toY: best[1],
                    before: Number(before.toFixed(6)),
                    after: Number(bestEnergy.toFixed(6)),
                },
            );
        }
        yield snapshot(-1, `Iteration ${iteration}: contour still closed inside the image; mean radius ${meanRadius().toFixed(2)}.`, 6, {
            iteration,
            radius: Number(meanRadius().toFixed(3)),
        });
    }

    yield snapshot(-1, `Snake settled with mean radius ${meanRadius().toFixed(2)}.`, 7, {
        radius: Number(meanRadius().toFixed(3)),
    }, true);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of the contour as a rubber band with a taste for edges. The continuity term stops it from stretching, the curvature term stops it from kinking, and the edge term rewards sitting on strong gradients. Moving one point at a time to the best nearby spot is a simple coordinate descent: each move is an improvement, and the band slowly wraps around the object.",
        invariants: [
            "The contour always has the same number of points and remains closed.",
            "Every point stays inside the image bounds.",
            "A point moves only when the new local energy is strictly lower.",
        ],
        correctness:
            "For fixed neighbors, the nine candidate energies are evaluated exactly and the strict minimum is taken, so each move cannot increase that point's local energy. The total snake energy is the sum of these local terms; although moving one point changes the terms of its two neighbors, the per-point guarantee plus a bounded number of sweeps makes the process converge in practice to a local minimum of the discretized energy. The external term is maximized on the high-gradient boundary, so the fixed point lies on edges while the internal terms keep the curve smooth.",
        complexityRationale:
            "Each of the p points tests nine candidates per sweep, and there are T sweeps, for O(T * p * 9) = O(T * p) work. The gradient image is O(rows * cols) and the contour is O(p).",
        uses: [
            "Interactive object outlining in medical imaging",
            "Tracking a deformable boundary through video",
            "Refining cell and organ contours in microscopy",
        ],
        references: [
            "Kass, Witkin, and Terzopoulos, Snakes: Active Contour Models, IJCV (1988)",
            "Williams and Shah, A Fast Algorithm for Active Contours and Curvature Estimation, CVGIP (1992)",
        ],
        workedExample:
            "A point on a circle of radius 9 around a bright ring of radius 6 sees a stronger gradient one step inward. With modest curvature weight it moves inward, and after several sweeps the whole contour has shrunk from radius 9 to roughly the ring radius.",
    },
    id: "active-contour-snakes",
    name: "Active Contour (Snakes)",
    category: "geometry",
    complexity: { time: "O(iterations * points)", space: "O(rows * cols + points)" },
    defaultInput: {
        image: defaultImage(),
        points: defaultSnake(),
        alpha: 0.5,
        beta: 0.5,
        gamma: 3,
        iterations: 5,
    },
    visualType: "point",
    run,
    pseudocode: [
        "start with a closed polyline around the object",
        "compute the image gradient magnitude as the external energy",
        "repeat for a fixed number of iterations",
        "for each snake point, measure continuity, curvature, and edge energy",
        "try the nine positions in its 3x3 neighborhood",
        "move the point to the position with the lowest energy",
        "keep the polyline closed and inside the image",
        "done: the snake settles on the object boundary",
    ],
};

export default module;
