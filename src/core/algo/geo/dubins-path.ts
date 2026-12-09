/**
 * dubins-path.ts - Dubins Shortest Path
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Finds the shortest path for a car that moves forward only and turns with
 * radius at least r, between two poses (x, y, heading). Every optimal path is
 * one of six words over {L, R, S}: LSL, LSR, RSL, RSR, RLR, LRL. Each word is
 * built from the two turning circles at the endpoints plus a tangent segment
 * (for S) or a third circle (for the curved middle), and the shortest valid
 * word wins.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) candidates, O(k) to sample the winner
 *   Space: O(k)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The start and goal poses are nodes.
 *   - Turning-circle centers and tangent points appear as each word is tried.
 *   - The winning polyline is GREEN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The path length is at least the straight-line distance.
 *   - The chosen word is never longer than any other valid word.
 *   - The path starts and ends at the requested poses.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Vec {
    x: number;
    y: number;
}

interface Pose extends Vec {
    theta: number;
}

type Segment =
    | { kind: "arc"; center: Vec; radius: number; start: number; delta: number }
    | { kind: "line"; from: Vec; to: Vec };

interface Candidate {
    word: string;
    valid: boolean;
    length: number;
    segments: Segment[];
    centers: Vec[];
    middle: Vec | null;
    tangent: Vec[];
}

const TAU = Math.PI * 2;

function add(a: Vec, b: Vec): Vec {
    return { x: a.x + b.x, y: a.y + b.y };
}

function sub(a: Vec, b: Vec): Vec {
    return { x: a.x - b.x, y: a.y - b.y };
}

function scale(a: Vec, k: number): Vec {
    return { x: a.x * k, y: a.y * k };
}

function length(a: Vec): number {
    return Math.hypot(a.x, a.y);
}

function unit(a: Vec): Vec {
    const l = length(a);
    return l < 1e-12 ? { x: 0, y: 0 } : { x: a.x / l, y: a.y / l };
}

function mid(a: Vec, b: Vec): Vec {
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function rotate(v: Vec, angle: number): Vec {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}

function mod2pi(angle: number): number {
    const out = angle % TAU;
    return out < 0 ? out + TAU : out;
}

/**
 * Center of the turning circle on one side of a pose.
 *
 * @param p Pose.
 * @param side +1 for a left turn, -1 for a right turn.
 * @param r Turning radius.
 * @returns Circle center.
 */
function circleCenter(p: Pose, side: number, r: number): Vec {
    return { x: p.x - side * r * Math.sin(p.theta), y: p.y + side * r * Math.cos(p.theta) };
}

/**
 * Signed sweep angle from one point on a circle to another.
 *
 * @param center Circle center.
 * @param from Start point.
 * @param to End point.
 * @param dir +1 counterclockwise, -1 clockwise.
 * @returns Signed angle in the requested direction.
 */
function arcDelta(center: Vec, from: Vec, to: Vec, dir: number): number {
    const a0 = Math.atan2(from.y - center.y, from.x - center.x);
    const a1 = Math.atan2(to.y - center.y, to.x - center.x);
    return dir * mod2pi((a1 - a0) * dir);
}

/**
 * Build one of the six Dubins words.
 *
 * @param word Three-character word.
 * @param start Start pose.
 * @param goal Goal pose.
 * @param r Turning radius.
 * @returns The candidate geometry and length.
 */
function buildCandidate(word: string, start: Pose, goal: Pose, r: number): Candidate {
    const first = word[0] === "L" ? 1 : -1;
    const last = word[2] === "L" ? 1 : -1;
    const c1 = circleCenter(start, first, r);
    const c3 = circleCenter(goal, last, r);
    const startPoint: Vec = { x: start.x, y: start.y };
    const goalPoint: Vec = { x: goal.x, y: goal.y };
    const result: Candidate = {
        word,
        valid: false,
        length: Infinity,
        segments: [],
        centers: [c1, c3],
        middle: null,
        tangent: [],
    };

    if (word[1] === "S") {
        const delta = sub(c3, c1);
        const d = length(delta);
        if (d < 1e-9) return result;
        const e = unit(delta);
        let n: Vec;
        let straight: number;
        let p1: Vec;
        let p2: Vec;
        if (first === last) {
            n = rotate(e, (-first * Math.PI) / 2);
            straight = d;
            p1 = add(c1, scale(n, r));
            p2 = add(c3, scale(n, r));
        } else {
            const inside = d * d - 4 * r * r;
            if (inside <= 0) return result;
            straight = Math.sqrt(inside);
            const angle = Math.atan2(straight, 2 * r);
            n = rotate(e, -first * angle);
            p1 = add(c1, scale(n, r));
            p2 = sub(c3, scale(n, r));
        }
        const a1 = arcDelta(c1, startPoint, p1, first);
        const a3 = arcDelta(c3, p2, goalPoint, last);
        const totalLength = Math.abs(a1) * r + straight + Math.abs(a3) * r;
        result.valid = true;
        result.length = totalLength;
        result.tangent = [p1, p2];
        result.segments = [
            {
                kind: "arc",
                center: c1,
                radius: r,
                start: Math.atan2(p1.y - c1.y, p1.x - c1.x) - a1,
                delta: a1,
            },
            { kind: "line", from: p1, to: p2 },
            {
                kind: "arc",
                center: c3,
                radius: r,
                start: Math.atan2(p2.y - c3.y, p2.x - c3.x),
                delta: a3,
            },
        ];
        return result;
    }

    const c2 = circleCenter(goal, first, r);
    const d = length(sub(c2, c1));
    if (d < 1e-9 || d > 4 * r) return result;
    const center = mid(c1, c2);
    const h = Math.sqrt(Math.max(0, (2 * r) ** 2 - (d / 2) ** 2));
    const e = unit(sub(c2, c1));
    let best: Candidate | null = null;
    for (const sign of [1, -1]) {
        const m = add(center, scale(rotate(e, (sign * Math.PI) / 2), h));
        const p1 = mid(c1, m);
        const p2 = mid(m, c2);
        const a1 = arcDelta(c1, startPoint, p1, first);
        const a2 = arcDelta(m, p1, p2, -first);
        const a3 = arcDelta(c2, p2, goalPoint, first);
        if (Math.abs(a2) < 1e-9) continue;
        const total = (Math.abs(a1) + Math.abs(a2) + Math.abs(a3)) * r;
        const candidate: Candidate = {
            word,
            valid: true,
            length: total,
            centers: [c1, c2],
            middle: m,
            tangent: [p1, p2],
            segments: [
                {
                    kind: "arc",
                    center: c1,
                    radius: r,
                    start: Math.atan2(p1.y - c1.y, p1.x - c1.x) - a1,
                    delta: a1,
                },
                {
                    kind: "arc",
                    center: m,
                    radius: r,
                    start: Math.atan2(p1.y - m.y, p1.x - m.x),
                    delta: a2,
                },
                {
                    kind: "arc",
                    center: c2,
                    radius: r,
                    start: Math.atan2(p2.y - c2.y, p2.x - c2.x),
                    delta: a3,
                },
            ],
        };
        if (!best || candidate.length < best.length) best = candidate;
    }
    return best ?? result;
}

/**
 * Sample a segment into points.
 *
 * @param segment Arc or line.
 * @param count Number of intervals.
 * @returns Sampled points including both ends.
 */
function sampleSegment(segment: Segment, count: number): Vec[] {
    const points: Vec[] = [];
    for (let i = 0; i <= count; i += 1) {
        const t = i / count;
        if (segment.kind === "line") {
            points.push({
                x: segment.from.x + (segment.to.x - segment.from.x) * t,
                y: segment.from.y + (segment.to.y - segment.from.y) * t,
            });
        } else {
            const angle = segment.start + segment.delta * t;
            points.push({
                x: segment.center.x + segment.radius * Math.cos(angle),
                y: segment.center.y + segment.radius * Math.sin(angle),
            });
        }
    }
    return points;
}

/**
 * The Dubins path generator.
 *
 * @param input `{ start, goal, radius }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { start?: Pose; goal?: Pose; radius?: number } | null) ?? {};
    const start: Pose = task.start ?? { x: 100, y: 300, theta: 0 };
    const goal: Pose = task.goal ?? { x: 420, y: 120, theta: Math.PI / 2 };
    const radius = Math.max(10, task.radius ?? 60);
    const words = ["LSL", "LSR", "RSL", "RSR", "RLR", "LRL"];
    const candidates: Candidate[] = [];
    let step = 0;

    const poseNode = (id: string, p: Pose, state: EntityState, label: string): VisualEntity => ({
        id,
        type: "node" as const,
        label,
        value: [p.x, p.y, p.theta],
        state,
        x: p.x,
        y: p.y,
        width: 0,
        height: 0,
        metadata: { x: p.x, y: p.y, theta: p.theta },
    });

    const pointNode = (id: string, p: Vec, state: EntityState, label: string): VisualEntity => ({
        id,
        type: "node" as const,
        label,
        value: [p.x, p.y],
        state,
        x: p.x,
        y: p.y,
        width: 0,
        height: 0,
        metadata: { x: p.x, y: p.y },
    });

    const base = (): VisualEntity[] => [
        poseNode("s", start, "highlight", "start"),
        poseNode("g", goal, "comparing", "goal"),
    ];

    yield {
        stepNumber: step++,
        entities: base(),
        edges: [],
        description: `Set up start (${start.x},${start.y},${start.theta.toFixed(2)}) and goal (${goal.x},${goal.y},${goal.theta.toFixed(2)}) with radius ${radius}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { radius },
    };

    let best: Candidate | null = null;
    for (const word of words) {
        const candidate = buildCandidate(word, start, goal, radius);
        candidates.push(candidate);

        yield {
            stepNumber: step++,
            entities: [
                ...base(),
                ...candidate.centers.map((c, k) => pointNode(`c-${k}`, c, "active", "c")),
            ],
            edges: [],
            description: `${word}: build the endpoint turning circles.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { word },
        };

        if (word[1] === "S") {
            yield {
                stepNumber: step++,
                entities: [
                    ...base(),
                    ...candidate.centers.map((c, k) => pointNode(`c-${k}`, c, "active", "c")),
                    ...candidate.tangent.map((p, k) => pointNode(`t-${k}`, p, "comparing", "t")),
                ],
                edges: [],
                description: candidate.valid
                    ? `${word}: tangent length ${length(sub(candidate.tangent[1] ?? { x: 0, y: 0 }, candidate.tangent[0] ?? { x: 0, y: 0 })).toFixed(2)}.`
                    : `${word}: no real tangent for this radius and pose pair.`,
                codeLineNumber: 2,
                layout: "point",
                meta: { word, valid: candidate.valid },
            };
        } else {
            yield {
                stepNumber: step++,
                entities: [
                    ...base(),
                    ...candidate.centers.map((c, k) => pointNode(`c-${k}`, c, "active", "c")),
                    ...(candidate.middle
                        ? [pointNode("m", candidate.middle, "comparing", "m")]
                        : []),
                ],
                edges: [],
                description: candidate.valid
                    ? `${word}: middle circle tangent to both end circles.`
                    : `${word}: the middle circle does not exist for these poses.`,
                codeLineNumber: 3,
                layout: "point",
                meta: { word, valid: candidate.valid },
            };
        }

        const improved = candidate.valid && (!best || candidate.length < best.length);
        if (improved) best = candidate;
        yield {
            stepNumber: step++,
            entities: base(),
            edges: [],
            description: candidate.valid
                ? `${word}: length ${candidate.length.toFixed(2)}${improved ? " (new best)" : ""}.`
                : `${word}: discarded as invalid.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { word, length: candidate.valid ? candidate.length : -1, improved },
        };
    }

    const winner = best ?? candidates.find((c) => c.valid) ?? candidates[0]!;
    const sampled: Vec[] = [];
    for (const segment of winner.segments) {
        const pts = sampleSegment(segment, 16);
        for (const p of pts) {
            const lastPoint = sampled[sampled.length - 1];
            if (!lastPoint || Math.hypot(p.x - lastPoint.x, p.y - lastPoint.y) > 1e-6)
                sampled.push(p);
        }
    }

    const pathNodes: VisualEntity[] = sampled.map((p, i) =>
        pointNode(`p-${i}`, p, i === sampled.length - 1 ? "sorted" : "path", ""),
    );
    const pathEdges: VisualEdge[] = sampled.slice(0, -1).map((_, i) => ({
        id: `pe-${i}`,
        sourceId: `p-${i}`,
        targetId: `p-${i + 1}`,
        label: "",
        state: "path" as EntityState,
        directed: true,
    }));

    yield {
        stepNumber: step++,
        entities: [...base(), ...pathNodes],
        edges: pathEdges,
        description: `Sample the winning word ${winner.word} into ${sampled.length} points.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { word: winner.word, length: winner.length },
    };

    const firstPoint = sampled[0] ?? start;
    const lastPoint = sampled[sampled.length - 1] ?? goal;
    const validLengths = candidates.filter((c) => c.valid).map((c) => c.length);
    yield {
        stepNumber: step++,
        entities: [...base(), ...pathNodes],
        edges: pathEdges,
        description: `Done: ${winner.word} is shortest at ${winner.length.toFixed(2)}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: {
            best: winner.word,
            total: winner.length,
            lengths: candidates.map((c) => (c.valid ? c.length : -1)),
            words: candidates.map((c) => c.word),
            minimum: validLengths.length > 0 ? Math.min(...validLengths) : -1,
            startPoint: [firstPoint.x, firstPoint.y],
            endPoint: [lastPoint.x, lastPoint.y],
        } satisfies Record<string, MetaValue>,
    };
}

/** The Dubins path module, registered with the engine. */
const module: AlgorithmModule = {
    id: "dubins-path",
    name: "Dubins Path",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(k)" },
    defaultInput: {
        start: { x: 100, y: 300, theta: 0 },
        goal: { x: 420, y: 120, theta: Math.PI / 2 },
        radius: 60,
    },
    visualType: "point",
    run,
    pseudocode: [
        "set up the start pose, goal pose, and turning radius r",
        "for each of the six words (LSL, LSR, RSL, RSR, RLR, LRL): build the two turning circles",
        "for a straight middle, take the external or internal tangent and its length",
        "for a curved middle (RLR or LRL), place the middle circle tangent to both end circles",
        "total length <- first arc + middle segment + last arc; keep the shortest valid word",
        "sample the winning word into a polyline",
        "done: the shortest bounded-curvature Dubins path",
    ],
    education: {
        intuition:
            "A car that cannot turn sharper than radius r drives along circular arcs of radius r and straight lines. Any shortest route alternates at most three such pieces, and the turning direction on each arc is what the six words enumerate. Comparing their lengths picks the optimum.",
        invariants: [
            "Every arc has radius exactly r and every straight piece is tangent to its arcs.",
            "Each candidate starts and ends at the requested poses.",
            "The winner is no longer than any other valid candidate.",
        ],
        correctness:
            "Dubins proved that a shortest path consists of at most three pieces, each a left arc, right arc, or straight segment, so one of the six words is optimal. For each word the tangent construction gives the unique path short of full-circle degeneracies, and the lengths are compared exactly. Hence the minimum over the six is the global shortest bounded-curvature path in the plane.",
        complexityRationale:
            "The six words are evaluated with constant-size arithmetic, so selection is O(1). Sampling the winner into k points costs O(k) time and space.",
        uses: [
            "Vehicle and robot motion planning",
            "UAV and missile trajectory generation",
            "Teaching shortest paths with curvature constraints",
        ],
        references: [
            "Dubins, On Curves of Minimal Length with a Constraint on Average Curvature, 1957",
            "Shkel and Lumelsky, Classification of the Dubins Set, 2001",
        ],
        workedExample:
            "From (100, 300) facing east to (420, 120) facing north with r = 60, the shortest word is one of the six; the straight-line distance is about 367, and the bounded-curvature path is a little longer.",
    },
};

export default module;
