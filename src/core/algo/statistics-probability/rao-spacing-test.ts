/**
 * rao-spacing-test.ts - Rao's Spacing Test for Circular Uniformity
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Rao's spacing test checks whether angles are uniformly spread around a
 * circle. It sorts the angles, measures the gap between each consecutive pair
 * (wrapping around), and compares every gap with the expected gap 2 pi / n.
 * The statistic U is half the total absolute deviation. Under uniformity the
 * gaps are all close to the expected value, so U is small; clustering or a
 * lopsided arc makes some gaps large and others small, raising U.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) to sort the angles
 *   Space: O(n) for the sorted angles and spacings
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Nodes are the angles placed on a unit circle.
 *   - Edges join consecutive angles and are labeled with their spacing.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const TWO_PI = 2 * Math.PI;

interface RaoInput {
    angles?: number[];
}

function toRadians(degrees: number): number {
    return (degrees * Math.PI) / 180;
}

function node(id: string, label: string, value: number, radians: number, state: EntityState): VisualEntity {
    return {
        id,
        type: "node",
        label,
        value,
        state,
        x: Math.cos(radians) * 100,
        y: Math.sin(radians) * 100,
        width: 0,
        height: 0,
        metadata: { radians },
    };
}

function edge(id: string, source: string, target: string, label: string, state: EntityState): VisualEdge {
    return { id, sourceId: source, targetId: target, label, state, directed: false };
}

function makeEntities(
    sorted: number[],
    spacings: number[] | null,
    highlight: EntityState,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities = sorted.map((radians, i) =>
        node(`point-${i}`, `${radians.toFixed(2)} rad`, radians, radians, "sorted"),
    );
    const edges: VisualEdge[] = [];
    if (spacings) {
        spacings.forEach((spacing, i) => {
            const next = (i + 1) % sorted.length;
            edges.push(edge(`spacing-${i}`, `point-${i}`, `point-${next}`, spacing.toFixed(3), highlight));
        });
    }
    return { entities, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RaoInput | null) ?? {};
    const rawAngles = Array.isArray(task.angles) && task.angles.length > 1
        ? task.angles
        : [10, 40, 75, 110, 150, 200, 250, 300, 345];

    let step = 0;
    yield {
        stepNumber: step,
        ...makeEntities(rawAngles.map(toRadians), null, "idle"),
        description: `Read ${rawAngles.length} angles on the circle.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { n: rawAngles.length },
    };
    step += 1;

    const sorted = rawAngles.map((a) => ((toRadians(a) % TWO_PI) + TWO_PI) % TWO_PI).sort((a, b) => a - b);
    yield {
        stepNumber: step,
        ...makeEntities(sorted, null, "idle"),
        description: "Sorted the angles counterclockwise from zero.",
        codeLineNumber: 1,
        layout: "point",
        meta: { n: sorted.length, sorted },
    };
    step += 1;

    const n = sorted.length;
    const spacings = sorted.map((radians, i) => {
        const next = i + 1 < n ? sorted[i + 1]! : sorted[0]! + TWO_PI;
        return next - radians;
    });
    yield {
        stepNumber: step,
        ...makeEntities(sorted, spacings, "comparing"),
        description: `Formed the ${n} consecutive spacings (they sum to 2 pi).`,
        codeLineNumber: 2,
        layout: "point",
        meta: { n, sorted, spacings },
    };
    step += 1;

    const expected = TWO_PI / n;
    yield {
        stepNumber: step,
        ...makeEntities(sorted, spacings, "comparing"),
        description: `Expected spacing under uniformity is 2 pi / n = ${expected.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { n, sorted, spacings, expected },
    };
    step += 1;

    const deviations = spacings.map((spacing) => Math.abs(spacing - expected));
    const total = deviations.reduce((sum, value) => sum + value, 0);
    yield {
        stepNumber: step,
        ...makeEntities(sorted, spacings, "highlight"),
        description: `Summed absolute deviations from the expected spacing: ${total.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { n, sorted, spacings, expected, deviations, total },
    };
    step += 1;

    const u = 0.5 * total;
    yield {
        stepNumber: step,
        ...makeEntities(sorted, spacings, "highlight"),
        description: `Rao's U statistic is one half of the sum: U = ${u.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { n, sorted, spacings, expected, total, u },
    };
    step += 1;

    yield {
        stepNumber: step,
        ...makeEntities(sorted, spacings, "sorted"),
        description: `Done: U = ${u.toFixed(4)}; values near zero indicate uniformity.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { n, sorted, spacings, expected, u, uniform: u < 0.2, complete: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If points are uniform on a circle, the arc between neighbors should be about the same everywhere. Gaps much larger or much smaller than average reveal structure: a cluster leaves one huge empty gap and several tiny ones. Adding up the absolute differences is a simple way to score that imbalance without choosing a preferred direction.",
        invariants: [
            "The spacings are positive and sum to 2 pi.",
            "U is non-negative and is zero exactly when every spacing equals 2 pi / n.",
            "Rotating all angles by a constant does not change U.",
        ],
        correctness:
            "Each spacing is the circular difference to the next sorted angle, and the final spacing adds 2 pi to close the circle, so the sum telescopes to 2 pi. The absolute value is convex in each spacing with a minimum at the expected value, hence U is minimized at zero exactly for equally spaced points. Rotation invariance holds because both sorting order and differences are unchanged by a common shift modulo 2 pi.",
        complexityRationale:
            "Sorting dominates at O(n log n); forming spacings and summing deviations are linear passes. The generator stores the sorted angles and one spacing per angle.",
        uses: [
            "Testing whether event times or directions are uniform",
            "Checking angular data in biology and geology",
            "A complement to Rayleigh and Kuiper tests on the circle",
        ],
        references: [
            "Rao, A simple test for uniformity of a circular distribution, 1969",
            "Mardia and Jupp, Directional Statistics, Wiley",
        ],
        workedExample:
            "Four points at 0, 90, 180, 270 degrees have spacings pi/2 each. With expected pi/2 every deviation is zero, so U = 0. Moving one point close to another creates one large gap and one tiny gap whose deviations add to more than zero.",
    },
    id: "rao-spacing-test",
    name: "Rao's Spacing Test",
    category: "statistics-probability",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { angles: [10, 40, 75, 110, 150, 200, 250, 300, 345] },
    visualType: "point",
    run,
    pseudocode: [
        "read n angles and convert them to radians on the circle",
        "sort the angles and reduce them modulo 2 pi",
        "form the n spacings between consecutive points, wrapping around",
        "compute the expected spacing 2 pi / n",
        "sum the absolute deviations of the spacings from the expected value",
        "multiply the sum by one half to get Rao's U statistic",
        "done: report U, where values near zero indicate uniformity",
    ],
};

export default module;
