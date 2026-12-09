/**
 * turning-function-polygon-similarity.ts - Turning-function shape distance
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The turning function T(s) of a polygon records the direction of the boundary
 * as a function of normalized arc length s: it is constant along each edge and
 * jumps by the exterior angle at each vertex. For a closed polygon the total
 * jump is 2 pi. Two shapes are compared by the L2 distance between their
 * turning functions, minimized over a cyclic shift (which starting vertex is
 * matched) and a constant offset (a global rotation):
 *
 *   d(A, B)^2 = min over t, theta of integral (T_A(s) - T_B(s + t) - theta)^2 ds
 *
 * For a fixed shift the best theta is the mean difference, so the integral
 * has a closed form. The measure is invariant to translation and scaling and
 * only depends on shape.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n_A n_B (n_A + n_B)) for the sampled shifts
 *   Space: O(n_A + n_B)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Polygon A vertices are BLUE (visited).
 *   - Polygon B vertices are GRAY (idle) except the aligned one (PINK).
 *   - The vertex of A aligned with it is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - d(A, A) = 0.
 *   - d is invariant to translation, rotation, and uniform scaling.
 *   - d is symmetric up to the shift search.
 */

import type {
    AlgorithmModule,
    MetaValue,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Pt = [number, number];

interface Task {
    a?: Pt[];
    b?: Pt[];
}

interface Steps {
    breaks: number[];
    values: number[];
}

/**
 * Build the turning function of a polygon as a step function.
 *
 * @param polygon Vertices in order.
 * @returns Normalized breakpoints and the direction on each interval.
 */
function turningSteps(polygon: Pt[]): Steps {
    const n = polygon.length;
    const lengths: number[] = [];
    const directions: number[] = [];
    for (let k = 0; k < n; k += 1) {
        const a = polygon[k] as Pt;
        const b = polygon[(k + 1) % n] as Pt;
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        lengths.push(Math.hypot(dx, dy));
        directions.push(Math.atan2(dy, dx));
    }
    const total = lengths.reduce((sum, value) => sum + value, 0) || 1;

    const values: number[] = [];
    let previous = directions[0] ?? 0;
    values.push(previous);
    for (let k = 1; k < n; k += 1) {
        const raw = directions[k] ?? 0;
        let delta = raw - previous;
        while (delta > Math.PI) delta -= 2 * Math.PI;
        while (delta <= -Math.PI) delta += 2 * Math.PI;
        previous += delta;
        values.push(previous);
    }

    const breaks: number[] = [0];
    let accumulated = 0;
    for (let k = 0; k < n; k += 1) {
        accumulated += lengths[k] ?? 0;
        breaks.push(accumulated / total);
    }
    breaks[breaks.length - 1] = 1;
    return { breaks, values };
}

function valueAt(steps: Steps, s: number): number {
    const clamped = s >= 1 ? s - Math.floor(s) : s < 0 ? s - Math.floor(s) : s;
    for (let k = 0; k < steps.values.length; k += 1) {
        const lo = steps.breaks[k] ?? 0;
        const hi = steps.breaks[k + 1] ?? 1;
        if (clamped >= lo && clamped < hi) return steps.values[k] ?? 0;
    }
    return steps.values[steps.values.length - 1] ?? 0;
}

/**
 * Integrate the squared difference for one shift and return the best offset.
 *
 * @param a Steps of polygon A.
 * @param b Steps of polygon B.
 * @param shift Cyclic shift applied to B.
 * @returns The mean offset and the residual integral.
 */
function integrate(a: Steps, b: Steps, shift: number): { theta: number; integral: number } {
    const endpoints = new Set<number>([0, 1]);
    for (const brk of a.breaks) endpoints.add(brk);
    for (const brk of b.breaks) {
        const shifted = ((brk - shift) % 1 + 1) % 1;
        endpoints.add(shifted);
    }
    const sorted = [...endpoints].sort((x, y) => x - y);

    let mean = 0;
    let square = 0;
    for (let k = 0; k < sorted.length - 1; k += 1) {
        const lo = sorted[k] ?? 0;
        const hi = sorted[k + 1] ?? 1;
        const width = hi - lo;
        if (width <= 0) continue;
        const mid = (lo + hi) / 2;
        const ta = valueAt(a, mid);
        const position = mid + shift;
        const wrapped = position >= 1 ? 1 : 0;
        const tb = valueAt(b, position - wrapped) + wrapped * 2 * Math.PI;
        const difference = ta - tb;
        mean += difference * width;
        square += difference * difference * width;
    }
    return { theta: mean, integral: Math.max(0, square - mean * mean) };
}

/**
 * The turning-function generator.
 *
 * @param input `{ a, b }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const polygonA: Pt[] = (
        task.a ?? [
            [0, 0],
            [2, 0],
            [2, 2],
            [0, 2],
        ]
    ).map(([x, y]) => [Number(x), Number(y)] as Pt);
    const polygonB: Pt[] = (
        task.b ?? [
            [0, 0],
            [1.9, 0.7],
            [1.1, 2.6],
            [-0.7, 1.6],
        ]
    ).map(([x, y]) => [Number(x), Number(y)] as Pt);

    const stepsA = turningSteps(polygonA);
    const stepsB = turningSteps(polygonB);

    const totalTurn = (steps: Steps): number => {
        let total = 0;
        for (let k = 1; k < steps.values.length; k += 1) {
            let delta = (steps.values[k] ?? 0) - (steps.values[k - 1] ?? 0);
            while (delta > Math.PI) delta -= 2 * Math.PI;
            while (delta <= -Math.PI) delta += 2 * Math.PI;
            total += delta;
        }
        let closing = (steps.values[0] ?? 0) - (steps.values[steps.values.length - 1] ?? 0);
        while (closing > Math.PI) closing -= 2 * Math.PI;
        while (closing <= -Math.PI) closing += 2 * Math.PI;
        return total + closing;
    };

    const critical: Array<{ shift: number; i: number; j: number }> = [];
    const seen = new Set<number>();
    for (let i = 0; i < polygonA.length; i += 1) {
        for (let j = 0; j < polygonB.length; j += 1) {
            const shift = (((stepsA.breaks[i] ?? 0) - (stepsB.breaks[j] ?? 0)) % 1 + 1) % 1;
            if (!seen.has(shift)) {
                seen.add(shift);
                critical.push({ shift, i, j });
            }
        }
    }
    critical.sort((p, q) => p.shift - q.shift);
    if ((critical[0]?.shift ?? 0) > 0) critical.unshift({ shift: 0, i: 0, j: 0 });
    critical.push({ shift: 1, i: 0, j: 0 });

    const evaluate = (shift: number): { theta: number; integral: number } =>
        integrate(stepsA, stepsB, shift);

    // Minimize the piecewise-smooth residual on one interval: a coarse scan
    // picks a bracket, then ternary search refines it.
    const minimizeOn = (lo: number, hi: number): { shift: number; theta: number; integral: number } => {
        const probes = 8;
        let bestShift = lo;
        let bestValue = Number.POSITIVE_INFINITY;
        let bestIndex = 0;
        for (let k = 0; k <= probes; k += 1) {
            const t = lo + ((hi - lo) * k) / probes;
            const value = evaluate(t).integral;
            if (value < bestValue) {
                bestValue = value;
                bestShift = t;
                bestIndex = k;
            }
        }
        let left = lo + ((hi - lo) * Math.max(0, bestIndex - 1)) / probes;
        let right = lo + ((hi - lo) * Math.min(probes, bestIndex + 1)) / probes;
        for (let iteration = 0; iteration < 60; iteration += 1) {
            const third = (right - left) / 3;
            const m1 = left + third;
            const m2 = right - third;
            if (evaluate(m1).integral < evaluate(m2).integral) {
                right = m2;
            } else {
                left = m1;
            }
        }
        const refined = (left + right) / 2;
        const result = evaluate(refined);
        return result.integral < bestValue
            ? { shift: refined, theta: result.theta, integral: result.integral }
            : { shift: bestShift, theta: evaluate(bestShift).theta, integral: bestValue };
    };

    let step = 0;
    let aligned: { i: number; j: number } | null = null;
    let bestShift = 0;
    let bestIntegral = Number.POSITIVE_INFINITY;
    let bestTheta = 0;

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        polygonA.forEach((point, index) => {
            entities.push({
                id: `a-${index}`,
                type: "node" as const,
                label: `A${index}`,
                value: [point[0], point[1]],
                state: aligned && aligned.i === index ? "comparing" : "visited",
                x: point[0] * 40,
                y: -point[1] * 40,
                width: 0,
                height: 0,
                metadata: { polygon: "A", index, x: point[0], y: point[1] },
            });
        });
        polygonB.forEach((point, index) => {
            entities.push({
                id: `b-${index}`,
                type: "node" as const,
                label: `B${index}`,
                value: [point[0] + 6, point[1]],
                state: aligned && aligned.j === index ? "highlight" : "idle",
                x: (point[0] + 6) * 40,
                y: -point[1] * 40,
                width: 0,
                height: 0,
                metadata: { polygon: "B", index, x: point[0], y: point[1] },
            });
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                verticesA: polygonA.length,
                verticesB: polygonB.length,
                totalTurnA: totalTurn(stepsA),
                totalTurnB: totalTurn(stepsB),
                bestShift,
                bestIntegral,
                distance: Math.sqrt(Math.max(0, bestIntegral)),
                ...extra,
            },
        };
    };

    yield frame(0, "Compute edge lengths and directions for both polygons.", {
        stepCountA: stepsA.values.length,
        stepCountB: stepsB.values.length,
    });
    yield frame(1, `Turning function of A: ${stepsA.values.map((value) => value.toFixed(2)).join(", ")} (radians per edge).`);
    yield frame(1, `Turning function of B: ${stepsB.values.map((value) => value.toFixed(2)).join(", ")} (radians per edge).`);

    for (let k = 0; k < critical.length - 1; k += 1) {
        const lo = critical[k] as { shift: number; i: number; j: number };
        const hi = critical[k + 1] as { shift: number; i: number; j: number };
        if (hi.shift - lo.shift < 1e-12) continue;
        aligned = { i: lo.i, j: lo.j };
        yield frame(
            2,
            `Consider shifts from ${lo.shift.toFixed(4)} to ${hi.shift.toFixed(4)} between consecutive vertex alignments.`,
            { shiftLo: lo.shift, shiftHi: hi.shift, alignedA: lo.i, alignedB: lo.j },
        );
        const candidate = minimizeOn(lo.shift, hi.shift);
        yield frame(3, `Best inside the interval: theta = ${candidate.theta.toFixed(4)} radians.`, {
            shift: candidate.shift,
            theta: candidate.theta,
        });
        yield frame(4, `Residual integral = ${candidate.integral.toFixed(6)}.`, {
            shift: candidate.shift,
            theta: candidate.theta,
            integral: candidate.integral,
        });
        const improved = candidate.integral < bestIntegral;
        if (improved) {
            bestIntegral = candidate.integral;
            bestShift = candidate.shift;
            bestTheta = candidate.theta;
        }
        yield frame(
            5,
            improved
                ? `New best shift ${bestShift.toFixed(4)} with integral ${bestIntegral.toFixed(6)}.`
                : `Not better than the current best ${bestIntegral.toFixed(6)}.`,
            { shift: candidate.shift, integral: candidate.integral, improved },
        );
    }

    aligned = null;
    yield frame(
        6,
        `Turning-function distance = ${Math.sqrt(Math.max(0, bestIntegral)).toFixed(6)} at shift ${bestShift.toFixed(4)} (theta ${bestTheta.toFixed(4)}).`,
        { answer: Math.sqrt(Math.max(0, bestIntegral)), theta: bestTheta },
    );
}

/** The turning-function module, registered with the engine. */
const module: AlgorithmModule = {
    id: "turning-function-polygon-similarity",
    name: "Turning-Function Polygon Similarity",
    category: "geometry",
    complexity: { time: "O(n_A n_B (n_A + n_B))", space: "O(n_A + n_B)" },
    defaultInput: {
        a: [
            [0, 0],
            [2, 0],
            [2, 2],
            [0, 2],
        ],
        b: [
            [0, 0],
            [1.9, 0.7],
            [1.1, 2.6],
            [-0.7, 1.6],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "compute edge lengths and directions for both polygons",
        "build each turning function as a step function of normalized arc length",
        "for each interval between consecutive vertex alignments, search for the best shift",
        "for a shift, compute theta as the mean height difference",
        "integrate (T_A(s) - T_B(s + shift) - theta)^2 over one period",
        "keep the shift with the smallest integral",
        "return the square root as the turning-function distance",
    ],
    education: {
        intuition:
            "Walk around a polygon and write down which way you are facing at every fraction of the perimeter. Similar shapes produce similar direction profiles, differing only by a rotation (a constant offset) and by where you started walking (a cyclic shift). So compare the profiles after choosing the best offset and the best starting point. This captures shape independent of position, size, and orientation.",
        invariants: [
            "The turning function is constant on each edge and jumps by the exterior angle at each vertex.",
            "For a closed polygon the total jump is plus or minus 2 pi.",
            "For a fixed shift, the optimal constant offset is the mean of the difference.",
        ],
        correctness:
            "The squared L2 distance for a fixed shift is integral (D - theta)^2 = integral D^2 - 2 theta integral D + theta^2, a convex quadratic in theta minimized at theta = integral D. Substituting gives the residual integral D^2 - (integral D)^2 used here. The turning function determines a polygon's edge directions up to rotation and starting point, and combined with edge lengths it determines the shape up to translation and scaling, so the minimized distance is zero exactly for similar polygons. The shift search examines vertex-to-vertex alignments, where the piecewise-constant distance attains its minimum.",
        complexityRationale:
            "Each polygon has O(n) steps. There are O(n_A n_B) candidate shifts, and each integration merges O(n_A + n_B) breakpoints, giving O(n_A n_B (n_A + n_B)) time. The two step functions and the merged breakpoint list use O(n_A + n_B) space.",
        uses: [
            "Shape retrieval and matching in computer vision",
            "Comparing map boundaries and coastlines",
            "Quality control for manufactured parts",
            "Clustering silhouettes in handwriting recognition",
        ],
        references: [
            "Arkin, E. M. et al., 'An efficiently computable metric for comparing polygonal shapes', IEEE Transactions on Pattern Analysis and Machine Intelligence 13, 1991",
            "Latecki, L. J. and Lakamper, R., 'Shape similarity measure based on correspondence of visual parts', IEEE PAMI, 2000",
            "Veltkamp, R. C., 'Shape matching: similarity measures and algorithms', SMI 2001",
        ],
        workedExample:
            "For a unit square the turning function is 0 on the first edge, pi/2 on the second, pi on the third, and 3 pi/2 on the fourth. Rotating the square by 30 degrees adds the same constant to every value, so the optimal theta cancels it and the distance is zero. A long thin rectangle has a very different profile, with two long low steps and two short high jumps, so its distance from the square is clearly positive.",
    },
};

export default module;
