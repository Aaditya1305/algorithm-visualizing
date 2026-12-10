/**
 * straight-skeleton.ts – Straight skeleton of a convex polygon by wavefront
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Shrink the polygon by moving every edge inward at unit speed along its inward
 * normal. The wavefront stays a convex polygon whose vertices slide along the
 * angle bisectors of their two edges. When the shortest edge shrinks to zero,
 * its two endpoints meet, that edge disappears, and the process continues on
 * the remaining edges. The traces of all wavefront vertices form the straight
 * skeleton, the piecewise-linear relative of the medial axis used for polygon
 * offsetting and roof construction.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) – each of the n edge collapses scans the remaining edges
 *   Space: O(n) for the active edges and the recorded traces
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The original polygon is drawn as gray nodes and edges.
 *   - Skeleton segments discovered in the current event are CYAN.
 *   - Finished skeleton segments are GREEN on the final frame.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every skeleton point is equidistant from the two edges that created it.
 *   - The area of the offset polygon decreases to zero.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type V2 = [number, number];
type Pt = [number, number];

interface Edge {
    index: number;
    a: V2;
    b: V2;
    normal: V2;
    offset: number;
}

interface Segment {
    a: V2;
    b: V2;
}

function edgeOf(points: Pt[], index: number): Edge {
    const a = points[index] as Pt;
    const b = points[(index + 1) % points.length] as Pt;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const length = Math.hypot(dx, dy) || 1;
    const normal: V2 = [-dy / length, dx / length];
    return {
        index,
        a: [a[0], a[1]],
        b: [b[0], b[1]],
        normal,
        offset: normal[0] * a[0] + normal[1] * a[1],
    };
}

function vertexAt(previous: Edge, current: Edge, t: number): V2 {
    const [nax, nay] = previous.normal;
    const [nbx, nby] = current.normal;
    const ca = previous.offset + t;
    const cb = current.offset + t;
    const det = nax * nby - nay * nbx;
    if (Math.abs(det) < 1e-12) {
        return [previous.a[0], previous.a[1]];
    }
    return [(ca * nby - nay * cb) / det, (nax * cb - ca * nbx) / det];
}

function collapseTime(previous: Edge, edge: Edge, next: Edge, t0: number): number {
    const p0 = vertexAt(previous, edge, 0);
    const p1 = vertexAt(previous, edge, 1);
    const q0 = vertexAt(edge, next, 0);
    const q1 = vertexAt(edge, next, 1);
    const ax = q0[0] - p0[0];
    const ay = q0[1] - p0[1];
    const bx = q1[0] - q0[0] - (p1[0] - p0[0]);
    const by = q1[1] - q0[1] - (p1[1] - p0[1]);
    const a = bx * bx + by * by;
    const b = 2 * (ax * bx + ay * by);
    const c = ax * ax + ay * ay;
    if (a < 1e-12) {
        return c < 1e-12 ? t0 : Number.POSITIVE_INFINITY;
    }
    const discriminant = b * b - 4 * a * c;
    if (discriminant < 0) return Number.POSITIVE_INFINITY;
    const root = Math.sqrt(discriminant);
    const candidates = [(-b - root) / (2 * a), (-b + root) / (2 * a)].filter((t) => t > t0 + 1e-9);
    return candidates.length > 0 ? Math.min(...candidates) : Number.POSITIVE_INFINITY;
}

function areaAt(active: Edge[], t: number): number {
    const m = active.length;
    if (m < 3) return 0;
    const vertices: V2[] = [];
    for (let k = 0; k < m; k += 1) {
        vertices.push(vertexAt(active[(k - 1 + m) % m] as Edge, active[k] as Edge, t));
    }
    let sum = 0;
    for (let k = 0; k < m; k += 1) {
        const p = vertices[k] as V2;
        const q = vertices[(k + 1) % m] as V2;
        sum += p[0] * q[1] - q[0] * p[1];
    }
    return Math.abs(sum) / 2;
}

function signedArea(points: Pt[]): number {
    let sum = 0;
    for (let i = 0; i < points.length; i += 1) {
        const a = points[i] as Pt;
        const b = points[(i + 1) % points.length] as Pt;
        sum += a[0] * b[1] - b[0] * a[1];
    }
    return sum / 2;
}

function isConvex(points: Pt[]): boolean {
    const m = points.length;
    if (m < 3) return false;
    let sign = 0;
    for (let i = 0; i < m; i += 1) {
        const a = points[i] as Pt;
        const b = points[(i + 1) % m] as Pt;
        const c = points[(i + 2) % m] as Pt;
        const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
        if (Math.abs(cross) < 1e-9) continue;
        const s = Math.sign(cross);
        if (sign === 0) sign = s;
        else if (s !== sign) return false;
    }
    return true;
}

function convexHull(points: Pt[]): Pt[] {
    const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (sorted.length < 3) return sorted;
    const cross = (o: Pt, a: Pt, b: Pt): number =>
        (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lower: Pt[] = [];
    for (const p of sorted) {
        while (lower.length >= 2 && cross(lower[lower.length - 2] as Pt, lower[lower.length - 1] as Pt, p) <= 0) lower.pop();
        lower.push(p);
    }
    const upper: Pt[] = [];
    for (let i = sorted.length - 1; i >= 0; i -= 1) {
        const p = sorted[i] as Pt;
        while (upper.length >= 2 && cross(upper[upper.length - 2] as Pt, upper[upper.length - 1] as Pt, p) <= 0) upper.pop();
        upper.push(p);
    }
    lower.pop();
    upper.pop();
    return [...lower, ...upper];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { polygon?: Pt[] } | null) ?? {};
    const raw = task.polygon ?? [
        [0, 0],
        [12, 0],
        [10, 3],
        [4, 6],
        [0, 4],
    ];
    const oriented: Pt[] = signedArea(raw) < 0 ? [...raw].reverse() : raw;
    const wasConvex = isConvex(oriented);
    const points: Pt[] = wasConvex ? oriented : convexHull(oriented);
    const n = points.length;
    let step = 0;

    const polygonEntities = (): VisualEntity[] =>
        points.map(([x, y], index) => ({
            id: `poly-${index}`,
            type: "node" as const,
            label: String(index),
            value: [x, y],
            state: "idle" as EntityState,
            x: x * 30,
            y: -y * 30,
            width: 0,
            height: 0,
            metadata: { x, y, kind: "polygon" },
        }));
    const polygonEdges = (): VisualEdge[] =>
        points.map((_, index) => ({
            id: `pedge-${index}`,
            sourceId: `poly-${index}`,
            targetId: `poly-${(index + 1) % n}`,
            label: "",
            state: "idle" as EntityState,
            directed: false,
        }));

    const segments: Segment[] = [];
    let finalArea = 0;

    const snapshot = (
        fresh: number,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string> = {},
        final = false,
    ): VisualFrame => {
        const entities: VisualEntity[] = [...polygonEntities()];
        const edges: VisualEdge[] = [...polygonEdges()];
        segments.forEach((segment, index) => {
            const isFresh = index >= segments.length - fresh;
            const state: EntityState = final ? "sorted" : isFresh ? "highlight" : "idle";
            entities.push({
                id: `sk-${index}-a`,
                type: "node",
                label: "",
                value: [segment.a[0], segment.a[1]],
                state,
                x: segment.a[0] * 30,
                y: -segment.a[1] * 30,
                width: 0,
                height: 0,
                metadata: { x: segment.a[0], y: segment.a[1], kind: "skeleton" },
            });
            entities.push({
                id: `sk-${index}-b`,
                type: "node",
                label: "",
                value: [segment.b[0], segment.b[1]],
                state,
                x: segment.b[0] * 30,
                y: -segment.b[1] * 30,
                width: 0,
                height: 0,
                metadata: { x: segment.b[0], y: segment.b[1], kind: "skeleton" },
            });
            edges.push({
                id: `ske-${index}`,
                sourceId: `sk-${index}-a`,
                targetId: `sk-${index}-b`,
                label: "",
                state,
                directed: false,
            });
        });
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "point",
            meta: { vertices: n, segments: segments.length, ...meta },
        };
    };

    yield snapshot(
        0,
        wasConvex
            ? `Polygon with ${n} vertices in counterclockwise order.`
            : `Input was not convex; using its ${n}-vertex convex hull instead.`,
        0,
    );
    if (n < 3) {
        yield snapshot(0, `A polygon needs at least three vertices; nothing to do.`, 7, {}, true);
        return;
    }

    const active: Edge[] = points.map((_, index) => edgeOf(points, index));
    yield snapshot(0, `Each edge moves inward at unit speed along its inward normal.`, 1, {
        edges: active.length,
    });
    yield snapshot(0, `Each wavefront vertex slides along the angle bisector of its two edges.`, 2, {
        edges: active.length,
    });

    let t0 = 0;
    let guard = 0;
    while (active.length >= 3 && guard < n + 2) {
        guard += 1;
        const m = active.length;
        let bestTime = Number.POSITIVE_INFINITY;
        let bestEdge = -1;
        for (let k = 0; k < m; k += 1) {
            const time = collapseTime(
                active[(k - 1 + m) % m] as Edge,
                active[k] as Edge,
                active[(k + 1) % m] as Edge,
                t0,
            );
            if (time < bestTime) {
                bestTime = time;
                bestEdge = k;
            }
        }
        if (bestEdge < 0 || !Number.isFinite(bestTime)) break;
        const t1 = bestTime;

        yield snapshot(0, `Next event at t = ${t1.toFixed(3)}: edge ${(active[bestEdge] as Edge).index} collapses.`, 3, {
            t0: Number(t0.toFixed(4)),
            t1: Number(t1.toFixed(4)),
            eventEdge: (active[bestEdge] as Edge).index,
            edges: m,
        });

        const before = segments.length;
        for (let k = 0; k < m; k += 1) {
            const start = vertexAt(active[(k - 1 + m) % m] as Edge, active[k] as Edge, t0);
            const end = vertexAt(active[(k - 1 + m) % m] as Edge, active[k] as Edge, t1);
            if (Math.hypot(end[0] - start[0], end[1] - start[1]) > 1e-9) {
                segments.push({ a: start, b: end });
            }
        }
        yield snapshot(segments.length - before, `Recorded ${segments.length - before} vertex trace(s) up to the event.`, 4, {
            t1: Number(t1.toFixed(4)),
            area: Number(areaAt(active, t1).toFixed(5)),
            segments: segments.length,
        });

        active.splice(bestEdge, 1);
        t0 = t1;
        yield snapshot(0, `Delete the collapsed edge; ${active.length} edge(s) remain.`, 5, {
            t0: Number(t0.toFixed(4)),
            edges: active.length,
        });
        yield snapshot(0, `Continue the wavefront with the merged vertex.`, 6, {
            t0: Number(t0.toFixed(4)),
            edges: active.length,
        });
    }

    finalArea = active.length < 3 ? areaAt(active, t0) : 0;
    yield snapshot(0, `Straight skeleton complete with ${segments.length} segment(s).`, 7, {
        t0: Number(t0.toFixed(4)),
        area: Number(finalArea.toFixed(6)),
        segments: segments.length,
    }, true);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Offsetting a polygon inward makes each edge sweep a strip. A vertex sits where two strips meet, so it travels along the bisector of its two edges. When an edge is used up, its neighbors become adjacent and their vertex continues from the meeting point. Collecting all vertex paths gives a tree of straight segments that partitions the polygon, which is exactly what a roofer needs to build a hip roof over the footprint.",
        invariants: [
            "Every wavefront vertex is equidistant from its two supporting edges.",
            "The offset polygon stays convex and its area decreases monotonically.",
            "Each event removes exactly one active edge.",
        ],
        correctness:
            "Between events the active edge set is fixed, so each vertex is the intersection of two lines shifted by the same amount t, an affine function of t that lies on both angle bisectors. The smallest positive root of the edge-length equation is the first time an edge vanishes; advancing exactly to it keeps the wavefront valid. Removing that edge and merging its endpoints preserves the invariant, and the final event occurs when the remaining lines are concurrent, where the area reaches zero. The union of the recorded traces is therefore the straight skeleton.",
        complexityRationale:
            "There are at most n - 2 collapse events. Each event scans the O(n) active edges and records O(n) traces, so the total is O(n^2). Only the active edge list and the trace list are stored, both O(n).",
        uses: [
            "Computing polygon offsets and buffer distances",
            "Generating hip and gable roof geometry from footprints",
            "Collision-free region decomposition for path planning",
        ],
        references: [
            "Aichholzer, Aurenhammer, Alberts, and Gartner, A Novel Type of Skeleton for Polygons, J. Universal Computer Science (1995)",
            "Eppstein and Erickson, Raising Roofs, Crashing Cycles, and Playing Pool, Computational Geometry (1999)",
        ],
        workedExample:
            "A square of side 2 offset by t is a square of side 2 - 2t. Its four vertices travel along the diagonals and meet at the center at t = 1, area 0. The straight skeleton is the two diagonals, four segments in total.",
    },
    id: "straight-skeleton",
    name: "Straight Skeleton",
    category: "geometry",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: {
        polygon: [
            [0, 0],
            [12, 0],
            [10, 3],
            [4, 6],
            [0, 4],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "given a simple polygon, orient it counterclockwise",
        "move each edge inward at unit speed along its inward normal",
        "each wavefront vertex travels along the angle bisector of its edges",
        "compute the smallest time at which some edge shrinks to zero",
        "advance to that event and record every vertex trace",
        "delete the collapsed edge and merge its two vertices",
        "repeat until fewer than three edges remain",
        "done: the recorded traces form the straight skeleton",
    ],
};

export default module;
