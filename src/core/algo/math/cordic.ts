/**
 * cordic.ts - CORDIC Rotation for Cosine and Sine.
 *
 * CORDIC (COordinate Rotation DIgital Computer) evaluates trigonometric
 * functions using only additions, shifts, and a table of precomputed angles.
 * The vector (x, y) starts on the x-axis scaled by the rotation gain K, and at
 * each step it is rotated by +/- atan(2^-i): the direction is chosen to drive
 * the residual angle z toward zero. Because atan(2^-i) shrinks geometrically,
 * after a few dozen steps z is tiny and (x, y) converges to (cos a, sin a).
 *
 *   Time:  O(iterations)
 *   Space: O(1) beyond the emitted frames
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Unit-circle reference points plus the target and the current vector tip. */
function makeEntities(x: number, y: number, targetX: number, targetY: number): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < 24; i += 1) {
        const angle = (2 * Math.PI * i) / 24;
        entities.push({
            id: `circle-${i}`,
            type: "node" as const,
            label: "",
            value: 0,
            state: "idle" as EntityState,
            x: Math.cos(angle),
            y: Math.sin(angle),
            width: 0,
            height: 0,
            metadata: { index: i },
        });
    }
    entities.push({
        id: "target",
        type: "node" as const,
        label: "target",
        value: 0,
        state: "sorted" as EntityState,
        x: targetX,
        y: targetY,
        width: 0,
        height: 0,
        metadata: { kind: "target" },
    });
    entities.push({
        id: "vector",
        type: "node" as const,
        label: `(${x.toFixed(3)}, ${y.toFixed(3)})`,
        value: x,
        state: "active" as EntityState,
        x,
        y,
        width: 0,
        height: 0,
        metadata: { kind: "vector", x, y },
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { angle?: number; iterations?: number } | null) ?? {};
    const rawAngle = typeof task.angle === "number" && Number.isFinite(task.angle) ? task.angle : Math.PI / 6;
    const angle = Math.atan2(Math.sin(rawAngle), Math.cos(rawAngle));
    const iterations = typeof task.iterations === "number"
        ? Math.max(1, Math.min(24, Math.trunc(task.iterations)))
        : 12;

    const targetX = Math.cos(angle);
    const targetY = Math.sin(angle);

    // CORDIC covers about +/-1.74 radians; fold larger angles into that range
    // with cos(a - pi) = -cos(a) and sin(a - pi) = -sin(a).
    let reduced = angle;
    let quadrantSign = 1;
    if (reduced > Math.PI / 2) {
        reduced -= Math.PI;
        quadrantSign = -1;
    } else if (reduced < -Math.PI / 2) {
        reduced += Math.PI;
        quadrantSign = -1;
    }

    let gain = 1;
    for (let i = 0; i < iterations; i += 1) gain /= Math.sqrt(1 + 2 ** (-2 * i));

    let x = gain;
    let y = 0;
    let z = reduced;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeEntities(x, y, targetX, targetY),
        edges: [],
        description: `Start the vector at (${x.toFixed(3)}, 0) and set the residual angle to ${reduced.toFixed(3)} radians${quadrantSign < 0 ? ` (target ${angle.toFixed(3)} after a half-turn)` : ""}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { iteration: -1, x, y, z, angle, targetX, targetY },
    };
    step += 1;

    for (let i = 0; i < iterations; i += 1) {
        const atan = Math.atan(2 ** -i);
        yield {
            stepNumber: step,
            entities: makeEntities(x, y, targetX, targetY),
            edges: [],
            description: `Iteration ${i}: residual angle ${z.toFixed(4)}, rotation size atan(2^-${i}) = ${atan.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { iteration: i, x, y, z, atan },
        };
        step += 1;

        const direction = z >= 0 ? 1 : -1;
        yield {
            stepNumber: step,
            entities: makeEntities(x, y, targetX, targetY),
            edges: [],
            description: `Residual angle is ${z >= 0 ? "nonnegative" : "negative"}, so rotate by ${direction > 0 ? "+" : "-"}atan(2^-${i}).`,
            codeLineNumber: 2,
            layout: "point",
            meta: { iteration: i, direction, z },
        };
        step += 1;

        const shift = 2 ** -i;
        const nextX = x - direction * y * shift;
        const nextY = y + direction * x * shift;
        x = nextX;
        y = nextY;
        yield {
            stepNumber: step,
            entities: makeEntities(x, y, targetX, targetY),
            edges: [],
            description: `Rotate with shifts: x = ${x.toFixed(4)}, y = ${y.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { iteration: i, x, y, z },
        };
        step += 1;

        z -= direction * atan;
        yield {
            stepNumber: step,
            entities: makeEntities(x, y, targetX, targetY),
            edges: [],
            description: `Subtract the rotation from the residual angle: z = ${z.toFixed(5)}.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { iteration: i, x, y, z },
        };
        step += 1;
    }

    const cosValue = quadrantSign * x;
    const sinValue = quadrantSign * y;
    yield {
        stepNumber: step,
        entities: makeEntities(cosValue, sinValue, targetX, targetY),
        edges: [],
        description: `Done: cos(${angle.toFixed(3)}) is about ${cosValue.toFixed(5)} and sin is about ${sinValue.toFixed(5)}; exact values are ${targetX.toFixed(5)} and ${targetY.toFixed(5)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { iteration: iterations, x, y, z, cos: cosValue, sin: sinValue, targetX, targetY },
    };
}

const module: AlgorithmModule = {
    id: "cordic",
    name: "CORDIC Rotation",
    category: "math",
    complexity: { time: "O(iterations)", space: "O(1)" },
    defaultInput: { angle: Math.PI / 6, iterations: 14 },
    visualType: "point",
    run,
    pseudocode: [
        "set x = K, y = 0, z = angle, where K = product of cos(atan(2^-i))",
        "for i = 0 to iterations-1:",
        "let d = +1 when z >= 0, otherwise -1",
        "rotate: (x, y) = (x - d*y*2^-i, y + d*x*2^-i)",
        "update the residual angle: z = z - d*atan(2^-i)",
        "done: x approximates cos(angle) and y approximates sin(angle)",
    ],
    education: {
        intuition:
            "Rotating by a fixed angle is easy if that angle is atan(2^-i), because the rotation matrix entries become powers of two that a computer applies with shifts. CORDIC performs a sequence of such tiny rotations, choosing the sign each time to push the leftover angle toward zero. The vector therefore ends at the requested angle, with a known gain that the starting value cancels.",
        invariants: [
            "After i rotations the vector has the requested angle minus the residual z.",
            "Every rotation multiplies the vector length by sqrt(1 + 2^-2i), independent of direction.",
            "The residual angle magnitude shrinks toward zero because the angles sum past any target in range.",
        ],
        correctness:
            "The rotation applied at step i is exactly the linear map for angle d*atan(2^-i), so the vector angle changes by that amount and the residual z records the remaining difference. The total of all atan(2^-i) covers the full range so the signs can always drive z toward zero. In the limit the vector points at the target angle, and since its length was initialized to the inverse of the accumulated gain, the coordinates are exactly the cosine and sine.",
        complexityRationale:
            "Each iteration performs a constant number of additions, shifts, and one table lookup, so the cost is linear in the iteration count. Only x, y, z, and the precomputed angle table are stored, which is O(1) auxiliary space for a fixed iteration count.",
        uses: [
            "Embedded calculators and FPGAs without floating-point multipliers",
            "Fixed-point trigonometry in digital signal processing",
            "Vector rotation in robotics and graphics on constrained hardware",
        ],
        references: [
            "Volder, The CORDIC Trigonometric Computing Technique, IRE Transactions on Electronic Computers, 1959",
            "Walther, A Unified Algorithm for Elementary Functions, Spring Joint Computer Conference, 1971",
        ],
        workedExample:
            "For angle pi/6 with a few iterations, the vector starts at (0.607, 0) and each step rotates it toward 30 degrees. The final coordinates settle near (0.866, 0.500), which are cos(pi/6) and sin(pi/6).",
    },
};

export default module;
