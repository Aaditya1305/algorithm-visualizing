/**
 * moller-trumbore-ray-triangle.ts – Möller–Trumbore Ray/Triangle Intersection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a ray O + t·D (t > 0) and a triangle (V0, V1, V2), find whether they
 * meet and where. Write the hit as V0 + u·E1 + v·E2 with E1 = V1 - V0 and
 * E2 = V2 - V0. The point is inside the triangle exactly when u ≥ 0, v ≥ 0,
 * and u + v ≤ 1.
 *
 * The algorithm solves the barycentric system with Cramer's rule:
 *
 *   h   = D × E2
 *   det = E1 · h
 *   u   = (S · h) / det,          S = O - V0
 *   q   = S × E1
 *   v   = (D · q) / det
 *   t   = (E2 · q) / det
 *
 * A near-zero determinant means the ray is parallel to the triangle's plane.
 * The test is cheap because it rejects early on u, v, or t without ever
 * building the plane equation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1)
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Triangle vertices are labelled v0..v2 and the ray runs from O.
 *   - Entities used by the current step are YELLOW (comparing).
 *   - The hit point is GREEN (sorted) with edges to each vertex.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - u, v are barycentric coordinates, so the hit is (1-u-v)·V0 + u·V1 + v·V2.
 *   - A hit requires t > 0; intersections behind the origin are rejected.
 *   - The result is unchanged by translating the ray and triangle together.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Vec3 = [number, number, number];

const EPS = 1e-9;

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];

/** Read a 3D vector from loose input, falling back when it is malformed. */
function toVec3(value: unknown, fallback: Vec3): Vec3 {
    if (Array.isArray(value) && value.length >= 3) {
        const [x, y, z] = value.map(Number) as [number, number, number];
        if ([x, y, z].every(Number.isFinite)) {
            return [x, y, z];
        }
    }
    return fallback;
}

/** Project a 3D point onto the drawing plane (x right, y up). */
const project = (p: Vec3): [number, number] => [p[0] * 50, -p[1] * 50];

/**
 * Build the nodes and edges for one frame.
 *
 * @param triangle The three vertices.
 * @param origin Ray origin.
 * @param direction Ray direction.
 * @param hit Whether an intersection exists.
 * @param point The intersection point when it exists.
 * @param u Barycentric weight of V1.
 * @param v Barycentric weight of V2.
 * @param active Ids highlighted by the current step.
 * @returns Nodes for the geometry and edges for the triangle and ray.
 */
function makeEntities(
    triangle: Vec3[],
    origin: Vec3,
    direction: Vec3,
    hit: boolean,
    point: Vec3,
    u: number,
    v: number,
    active: Set<string>,
): { entities: VisualEntity[]; edges: VisualFrame["edges"] } {
    const entities: VisualEntity[] = [];
    const edges: VisualFrame["edges"] = [];

    const node = (
        id: string,
        label: string,
        position: [number, number],
        kind: string,
        extra: Record<string, number | string | boolean> = {},
    ): void => {
        const state: EntityState = active.has(id) ? "comparing" : id === "hit" ? "sorted" : "idle";
        entities.push({
            id,
            type: "node" as const,
            label,
            value: kind,
            state,
            x: position[0],
            y: position[1],
            width: 0,
            height: 0,
            metadata: { kind, ...extra },
        });
    };

    triangle.forEach((vertex, index) => {
        node(`v-${index}`, `v${index}`, project(vertex), "vertex", {
            index,
            x: vertex[0],
            y: vertex[1],
            z: vertex[2],
        });
    });

    const tip = add(origin, scale(direction, 3));
    node("ray-origin", "O", project(origin), "origin", {
        x: origin[0],
        y: origin[1],
        z: origin[2],
    });
    node("ray-tip", "D", project(tip), "ray", {
        x: tip[0],
        y: tip[1],
        z: tip[2],
    });

    const edge = (id: string, a: string, b: string, label = ""): void => {
        edges.push({
            id,
            sourceId: a,
            targetId: b,
            label,
            state: active.has(id) ? "highlight" : "idle",
            directed: false,
        });
    };
    edge("tri-0-1", "v-0", "v-1");
    edge("tri-1-2", "v-1", "v-2");
    edge("tri-2-0", "v-2", "v-0");
    edge("ray-edge", "ray-origin", "ray-tip", "D");

    if (hit) {
        node("hit", `u=${u.toFixed(2)}, v=${v.toFixed(2)}`, project(point), "hit", {
            x: point[0],
            y: point[1],
            z: point[2],
            u,
            v,
        });
        for (let index = 0; index < 3; index += 1) {
            edges.push({
                id: `hit-v${index}`,
                sourceId: "hit",
                targetId: `v-${index}`,
                label: "",
                state: "path",
                directed: false,
            });
        }
    }

    return { entities, edges };
}

/**
 * The Möller–Trumbore generator.
 *
 * @param input `{ origin, direction, triangle }` – the ray and the triangle.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { origin?: Vec3; direction?: Vec3; triangle?: Vec3[] } | null) ?? {};
    const origin = toVec3(task.origin, [0, 0, -2]);
    const direction = toVec3(task.direction, [0.2, 0.1, 1]);
    const rawTriangle = Array.isArray(task.triangle) ? task.triangle : [];
    const triangle: Vec3[] = [
        toVec3(rawTriangle[0], [-1, -1, 1]),
        toVec3(rawTriangle[1], [2, -0.5, 1]),
        toVec3(rawTriangle[2], [-0.5, 2, 1]),
    ];
    const v0 = triangle[0] as Vec3;
    const v1 = triangle[1] as Vec3;
    const v2 = triangle[2] as Vec3;

    let step = 0;
    let hit = false;
    let u = 0;
    let v = 0;
    let t = 0;
    let det = 0;
    let point: Vec3 = [0, 0, 0];

    const emit = (
        line: number,
        description: string,
        active: Set<string> = new Set(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const { entities, edges } = makeEntities(triangle, origin, direction, hit, point, u, v, active);
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                hit,
                t,
                u,
                v,
                det,
                x: point[0],
                y: point[1],
                z: point[2],
                ...extra,
            },
        };
    };

    yield emit(0, "Intersect ray O + t·D with triangle v0, v1, v2.", new Set(["ray-edge"]));

    const edge1 = sub(v1, v0);
    const edge2 = sub(v2, v0);
    yield emit(1, `edge1 = v1 - v0 = (${edge1.join(", ")}), edge2 = v2 - v0 = (${edge2.join(", ")}).`, new Set([
        "tri-0-1",
        "tri-2-0",
    ]));

    const h = cross(direction, edge2);
    det = dot(edge1, h);
    if (Math.abs(det) < EPS) {
        yield emit(2, "det = 0: the ray is parallel to the triangle plane, so there is no hit.", new Set(["tri-0-1"]));
        yield emit(8, "Answer: no intersection (parallel ray).", new Set(), { answer: 0 });
        return;
    }
    yield emit(2, `det = edge1 · (D × edge2) = ${det.toFixed(4)} ≠ 0, so the ray meets the plane.`, new Set(["tri-0-1"]));

    const invDet = 1 / det;
    const s = sub(origin, v0);
    yield emit(3, `invDet = ${invDet.toFixed(4)}; s = O - v0 = (${s.join(", ")}).`, new Set(["ray-origin", "v-0"]));

    u = invDet * dot(s, h);
    if (u < 0 || u > 1) {
        yield emit(4, `u = ${u.toFixed(4)} is outside [0, 1]: the plane point is outside the triangle.`, new Set(["v-1"]));
        yield emit(8, "Answer: no intersection (u outside the triangle).", new Set(), { answer: 0 });
        return;
    }
    yield emit(4, `u = ${u.toFixed(4)} lies in [0, 1].`, new Set(["v-1"]));

    const q = cross(s, edge1);
    v = invDet * dot(direction, q);
    yield emit(5, `q = s × edge1; v = ${v.toFixed(4)}.`, new Set(["v-2"]));

    if (v < 0 || u + v > 1) {
        yield emit(6, `v = ${v.toFixed(4)} with u + v = ${(u + v).toFixed(4)} fails the inside test.`, new Set(["v-2"]));
        yield emit(8, "Answer: no intersection (v outside the triangle).", new Set(), { answer: 0 });
        return;
    }
    yield emit(6, `v ≥ 0 and u + v = ${(u + v).toFixed(4)} ≤ 1: the point is inside.`, new Set(["v-2"]));

    t = invDet * dot(edge2, q);
    if (t > EPS) {
        hit = true;
        point = add(origin, scale(direction, t));
        yield emit(7, `t = ${t.toFixed(4)} > 0: hit at (${point.map((c) => c.toFixed(3)).join(", ")}).`, new Set(["hit"]));
    } else {
        yield emit(7, `t = ${t.toFixed(4)} ≤ 0: the triangle is behind the ray origin.`, new Set());
    }

    yield emit(
        8,
        hit
            ? `Answer: hit at t = ${t.toFixed(3)} with barycentric weights (${(1 - u - v).toFixed(3)}, ${u.toFixed(3)}, ${v.toFixed(3)}).`
            : "Answer: no intersection ahead of the origin.",
        new Set(),
        { answer: hit ? 1 : 0 },
    );
}

/** The Möller–Trumbore module, registered with the engine. */
const module: AlgorithmModule = {
    id: "moller-trumbore-ray-triangle",
    name: "Möller–Trumbore Ray/Triangle Intersection",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: {
        origin: [0, 0, -2],
        direction: [0.2, 0.1, 1],
        triangle: [
            [-1, -1, 1],
            [2, -0.5, 1],
            [-0.5, 2, 1],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "edge1 <- v1 - v0, edge2 <- v2 - v0",
        "h <- D × edge2, det <- edge1 · h",
        "if |det| < epsilon: the ray is parallel, report a miss",
        "invDet <- 1/det, s <- O - v0",
        "u <- invDet * (s · h); if u < 0 or u > 1: report a miss",
        "q <- s × edge1, v <- invDet * (D · q)",
        "if v < 0 or u + v > 1: report a miss",
        "t <- invDet * (edge2 · q); if t > epsilon: hit at O + t·D",
        "answer <- the hit point and barycentric weights (1-u-v, u, v), or no hit",
    ],
    education: {
        intuition:
            "A point on the triangle is a blend of its three vertices, and a point on the ray is a blend of the origin and direction. Setting the two expressions equal gives a small linear system. Cramer's rule solves it directly, and the barycentric weights tell you both where the point is and whether it lies inside the triangle.",
        invariants: [
            "u and v are the barycentric weights of v1 and v2, so the weight of v0 is 1-u-v.",
            "The determinant is nonzero exactly when the ray is not parallel to the triangle plane.",
            "A reported hit has u ≥ 0, v ≥ 0, u+v ≤ 1, and t > 0.",
        ],
        correctness:
            "The hit condition O + tD = V0 + uE1 + vE2 is a 3×3 linear system in (t, u, v) with columns D, -E1, -E2. Its determinant is det = E1 · (D × E2), and Cramer's rule yields exactly the u, v, t expressions used here. The inside tests u ≥ 0, v ≥ 0, u+v ≤ 1 are the standard barycentric characterization of a triangle, and t > 0 selects the forward ray. Hence a reported hit is a genuine intersection and every genuine forward intersection passes the tests.",
        complexityRationale:
            "The computation is a fixed number of vector operations, so time and extra space are constant. No triangle data is modified.",
        uses: [
            "Ray tracing and GPU intersection kernels",
            "Picking objects in 3D editors",
            "Collision queries between rays and triangle meshes",
        ],
        references: [
            "Möller, T. and Trumbore, B., 'Fast, Minimum Storage Ray/Triangle Intersection', Journal of Graphics Tools 2(1), 1997",
            "Eberly, D., Geometric Tools for Computer Graphics, Morgan Kaufmann",
            "Ericson, C., Real-Time Collision Detection, CRC Press",
        ],
        workedExample:
            "For O = (0,0,-2), D = (0.2,0.1,1), and triangle (-1,-1,1), (2,-0.5,1), (-0.5,2,1): the plane z = 1 is reached at t = 3, so the hit is (0.6,0.3,1). Solving the barycentric system gives u ≈ 0.474 and v ≈ 0.354, and u+v ≈ 0.829 ≤ 1, so the point is inside the triangle with weights (0.171, 0.474, 0.354).",
    },
};

export default module;
