/**
 * robust-orientation-predicate.ts - Exact orientation test (orient2d)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given three points a, b, c, decide whether they turn left, turn right, or
 * are collinear by the sign of
 *
 *   det = (a.x - c.x)(b.y - c.y) - (a.y - c.y)(b.x - c.x)
 *
 * Evaluating that expression in floating point can return the wrong sign when
 * the points are nearly collinear, because the two products nearly cancel.
 * The robust version first evaluates the determinant with an error bound; if
 * the sign cannot be trusted it falls back to exact big-integer arithmetic on
 * the binary expansions of the inputs. This is the primitive every Delaunay
 * triangulation, convex hull, and polygon boolean operation depends on.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) per query, a few exact big-integer operations in the worst case
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The three queried points are YELLOW (comparing).
 *   - Their triangle is a CYAN path.
 *   - A query that needed the exact fallback is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The sign is positive for a counterclockwise turn.
 *   - Swapping two arguments flips the sign.
 *   - The result is exact for every finite double input.
 */

import type {
    AlgorithmModule,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Pt = [number, number];

interface Task {
    points?: Pt[];
    queries?: Array<[number, number, number]>;
}

interface Dyadic {
    m: bigint;
    e: number;
}

const EPSILON = 2 ** -53;

/**
 * Split a finite double into sign * mantissa * 2^exponent exactly.
 *
 * @param x A finite number.
 * @returns The dyadic representation.
 */
function decompose(x: number): Dyadic {
    if (!Number.isFinite(x) || x === 0) return { m: 0n, e: 0 };
    const view = new DataView(new ArrayBuffer(8));
    view.setFloat64(0, x, false);
    const hi = view.getUint32(0, false);
    const lo = view.getUint32(4, false);
    const sign = hi >>> 31 ? -1n : 1n;
    const exponent = (hi >>> 20) & 0x7ff;
    const fraction = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
    if (exponent === 0) return { m: sign * fraction, e: -1074 };
    return { m: sign * ((1n << 52n) | fraction), e: exponent - 1075 };
}

function subtract(a: Dyadic, b: Dyadic): Dyadic {
    const e = Math.min(a.e, b.e);
    return {
        m: (a.m << BigInt(a.e - e)) - (b.m << BigInt(b.e - e)),
        e,
    };
}

function multiply(a: Dyadic, b: Dyadic): Dyadic {
    return { m: a.m * b.m, e: a.e + b.e };
}

/**
 * Exact orientation sign using big-integer dyadic arithmetic.
 *
 * @returns 1 for counterclockwise, -1 for clockwise, 0 for collinear.
 */
function exactOrientation(a: Pt, b: Pt, c: Pt): number {
    const ax = decompose(a[0]);
    const ay = decompose(a[1]);
    const bx = decompose(b[0]);
    const by = decompose(b[1]);
    const cx = decompose(c[0]);
    const cy = decompose(c[1]);
    const left = multiply(subtract(ax, cx), subtract(by, cy));
    const right = multiply(subtract(ay, cy), subtract(bx, cx));
    const det = subtract(left, right);
    return det.m > 0n ? 1 : det.m < 0n ? -1 : 0;
}

function signName(sign: number): string {
    return sign > 0 ? "counterclockwise" : sign < 0 ? "clockwise" : "collinear";
}

/**
 * The orientation-predicate generator.
 *
 * @param input `{ points, queries }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const points: Pt[] = (
        task.points ?? [
            [0, 0],
            [1, 1],
            [2, 2],
            [3, 1],
            [1, 3],
            [5, 5],
            [7, 2],
        ]
    ).map(([x, y]) => [Number(x), Number(y)] as Pt);
    const queries: Array<[number, number, number]> =
        task.queries ?? [
            [0, 1, 2],
            [0, 1, 3],
            [0, 2, 5],
            [1, 3, 4],
            [2, 5, 6],
        ];

    let step = 0;
    let active: [number, number, number] | null = null;
    let activeState: VisualEntity["state"] = "comparing";

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = points.map((point, index) => {
            const inQuery = active?.includes(index) ?? false;
            return {
                id: `p-${index}`,
                type: "node" as const,
                label: String(index),
                value: [point[0], point[1]],
                state: inQuery ? activeState : "idle",
                x: point[0] * 40,
                y: -point[1] * 40,
                width: 0,
                height: 0,
                metadata: { index, x: point[0], y: point[1] },
            };
        });
        const edges: VisualEdge[] =
            active === null
                ? []
                : [
                      [active[0], active[1]],
                      [active[1], active[2]],
                      [active[2], active[0]],
                  ].map(([from, to]) => ({
                      id: `t-${from}-${to}`,
                      sourceId: `p-${from}`,
                      targetId: `p-${to}`,
                      label: "",
                      state: "path" as const,
                      directed: false,
                  }));
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                pointCount: points.length,
                query: active ? [active[0], active[1], active[2]] : null,
                ...extra,
            },
        };
    };

    yield frame(0, `Run ${queries.length} orientation queries on ${points.length} points.`);

    for (let index = 0; index < queries.length; index += 1) {
        const query = queries[index] as [number, number, number];
        const a = points[query[0]] ?? ([0, 0] as Pt);
        const b = points[query[1]] ?? ([0, 0] as Pt);
        const c = points[query[2]] ?? ([0, 0] as Pt);
        active = query;
        activeState = "comparing";

        yield frame(1, `Query ${index}: detleft = (a.x - c.x)(b.y - c.y).`, { queryIndex: index });
        const detleft = (a[0] - c[0]) * (b[1] - c[1]);
        const detright = (a[1] - c[1]) * (b[0] - c[0]);
        yield frame(2, `detright = (a.y - c.y)(b.x - c.x) = ${detright.toFixed(6)}.`, {
            queryIndex: index,
            detleft,
        });
        const det = detleft - detright;
        yield frame(3, `det = detleft - detright = ${det.toExponential(6)}.`, {
            queryIndex: index,
            detleft,
            detright,
            det,
        });
        const errbound = (3 + 16 * EPSILON) * EPSILON * (Math.abs(detleft) + Math.abs(detright));
        yield frame(4, `errbound = ${errbound.toExponential(6)}.`, {
            queryIndex: index,
            det,
            errbound,
        });

        const reliable = Math.abs(det) > errbound;
        if (reliable) {
            const sign = Math.sign(det);
            yield frame(5, `|det| > errbound, so the sign is trustworthy: ${signName(sign)}.`, {
                queryIndex: index,
                det,
                errbound,
                reliable: true,
                sign,
                exact: false,
            });
        } else {
            yield frame(5, `|det| <= errbound: the floating-point sign is not trustworthy.`, {
                queryIndex: index,
                det,
                errbound,
                reliable: false,
            });
            activeState = "highlight";
            yield frame(6, "Recompute the determinant exactly with big-integer dyadic arithmetic.", {
                queryIndex: index,
            });
            const sign = exactOrientation(a, b, c);
            yield frame(7, `Exact sign: ${signName(sign)}.`, {
                queryIndex: index,
                reliable: true,
                sign,
                exact: true,
            });
        }
    }

    active = null;
    activeState = "comparing";
}

/** The robust orientation module, registered with the engine. */
const module: AlgorithmModule = {
    id: "robust-orientation-predicate",
    name: "Robust Orientation Predicate",
    category: "geometry",
    complexity: { time: "O(1) per query", space: "O(1)" },
    defaultInput: {
        points: [
            [0, 0],
            [1, 1],
            [2, 2],
            [3, 1],
            [1, 3],
            [5, 5],
            [7, 2],
        ],
        queries: [
            [0, 1, 2],
            [0, 1, 3],
            [0, 2, 5],
            [1, 3, 4],
            [2, 5, 6],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the three points a, b, c",
        "detleft <- (a.x - c.x) (b.y - c.y)",
        "detright <- (a.y - c.y) (b.x - c.x)",
        "det <- detleft - detright",
        "errbound <- (3 + 16 eps) eps (|detleft| + |detright|)",
        "if |det| > errbound, return the sign of det",
        "else recompute det exactly with big integers",
        "return the exact sign of det",
    ],
    education: {
        intuition:
            "The orientation of three points is the signed area of their triangle: positive when they turn left, negative when they turn right, zero when they are in a line. The formula subtracts two nearly equal products, so rounding can flip the sign exactly when the answer matters most, namely for almost-collinear points. The robust predicate first asks whether the computed value is far enough from zero to trust, and only pays for exact arithmetic when it is not.",
        invariants: [
            "det is the exact signed area doubled, up to floating-point rounding.",
            "errbound bounds the absolute rounding error of the computed det.",
            "When the fallback runs, the returned sign is exact.",
        ],
        correctness:
            "The error analysis of floating-point determinants shows that the computed det differs from the true value by at most (3 + 16 eps) eps (|detleft| + |detright|) for round-to-nearest arithmetic. If |det| exceeds that bound, the sign of the computed value equals the sign of the true value. Otherwise the code converts each coordinate to an exact dyadic rational m * 2^e and evaluates the same determinant with big integers, where no rounding occurs, so the returned sign is exact for every finite double input.",
        complexityRationale:
            "The filter is a constant number of multiplications and comparisons. The exact stage performs a handful of big-integer shifts, multiplications, and one subtraction on numbers of at most a few hundred bits, which is O(1) in the word model. No memory beyond a few temporaries is used.",
        uses: [
            "Delaunay triangulation and convex hull construction",
            "Boolean operations on polygons and meshes",
            "Point-in-polygon and segment intersection tests",
            "Constrained triangulation and finite element meshing",
        ],
        references: [
            "Shewchuk, J. R., 'Adaptive Precision Floating-Point Arithmetic and Fast Robust Geometric Predicates', Discrete and Computational Geometry 18, 1997",
            "de Berg, M. et al., Computational Geometry: Algorithms and Applications, Springer, 2008",
            "Kettner, L. et al., 'Classroom Examples of Robustness Problems in Geometric Computations', Computational Geometry 40, 2008",
        ],
        workedExample:
            "For a = (0, 0), b = (1, 1), c = (2, 2): detleft = (0 - 2)(1 - 2) = 2, detright = (0 - 2)(1 - 2) = 2, so det = 0 and the points are collinear; the error bound is positive, so the exact stage confirms the zero. For a = (0, 0), b = (1, 0), c = (0, 1): detleft = (0 - 0)(0 - 1) = 0, detright = (0 - 1)(1 - 0) = -1, det = 1, a counterclockwise turn.",
    },
};

export default module;
