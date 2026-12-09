/**
 * fast-inverse-square-root.ts - The "magic constant" inverse square root.
 *
 * The bit pattern of a positive float is roughly a logarithm of its value, so
 * shifting it right by one halves that logarithm and subtracting the result
 * from a magic constant produces a surprisingly good first guess for
 * 1/sqrt(n). A couple of Newton iterations, x = x * (1.5 - 0.5 * n * x * x),
 * then converge to full precision. The trick became famous in real-time
 * graphics, where an approximate reciprocal square root had to be cheap.
 *
 *   Time:  O(iterations)
 *   Space: O(1)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const MAGIC = 0x5f3759df;

function hex32(bits: number): string {
    return (bits >>> 0).toString(16).padStart(8, "0");
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { value?: number; iterations?: number } | null) ?? {};
    const raw = typeof task.value === "number" ? task.value : 2;
    const value = raw > 0 ? raw : 1;
    const iterations = Math.min(5, Math.max(0, Math.trunc(task.iterations ?? 3)));

    const buffer = new ArrayBuffer(4);
    const floatView = new Float32Array(buffer);
    const intView = new Uint32Array(buffer);
    const toBits = (v: number): number => {
        floatView[0] = v;
        return intView[0];
    };
    const fromBits = (v: number): number => {
        intView[0] = v;
        return floatView[0];
    };

    const bits = toBits(value);
    const shifted = bits >>> 1;
    const magicBits = (MAGIC - shifted) >>> 0;
    let x = fromBits(magicBits);
    const guess = x;
    let iteration = 0;
    let frameStep = 0;

    const frame = (
        shownBits: number,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const hex = hex32(shownBits);
        const hexCells: VisualEntity[] = hex.split("").map((digit, index) => ({
            id: `hex-${index}`,
            type: "cell" as const,
            label: digit,
            value: digit,
            state: "comparing" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index },
        }));
        const registers: Array<[string, number]> = [
            ["n", value],
            ["x", x],
            ["guess", guess],
            ["iter", iteration],
            ["err", Math.abs(x * Math.sqrt(value) - 1)],
        ];
        const registerCells: VisualEntity[] = registers.map(([label, register], index) => ({
            id: `reg-${label}`,
            type: "cell" as const,
            label: `${label}=${register.toExponential(3)}`,
            value: register,
            state: (label === "x" ? "active" : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: index },
        }));
        return {
            stepNumber: frameStep++,
            entities: [...hexCells, ...registerCells],
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                rows: 2,
                cols: 8,
                value,
                iterations,
                iteration,
                bitsHex: hex32(bits),
                x,
                guess,
                relativeError: Math.abs(x * Math.sqrt(value) - 1),
                ...meta,
            },
        };
    };

    yield frame(bits, `Reinterpret ${value} as the 32-bit integer 0x${hex32(bits)}.`, 0);
    yield frame(shifted, `Shift right by one: 0x${hex32(shifted)}.`, 1);
    yield frame(magicBits, `Subtract from 0x${hex32(MAGIC)} and reinterpret: first guess x = ${x.toFixed(6)}.`, 2);

    for (let k = 0; k < iterations; k += 1) {
        x = x * (1.5 - 0.5 * value * x * x);
        iteration = k + 1;
        yield frame(magicBits, `Newton step ${iteration}: x = ${x.toFixed(8)}, relative error ${Math.abs(x * Math.sqrt(value) - 1).toExponential(2)}.`, 3);
    }

    yield frame(magicBits, `Refinement finished after ${iterations} iteration(s).`, 4);
    yield frame(
        magicBits,
        `Done: x = ${x.toFixed(10)} approximates 1/sqrt(${value}) = ${(1 / Math.sqrt(value)).toFixed(10)}.`,
        5,
        { relativeError: Math.abs(x * Math.sqrt(value) - 1) },
    );
}

const module: AlgorithmModule = {
    id: "fast-inverse-square-root",
    name: "Fast Inverse Square Root",
    category: "math",
    complexity: { time: "O(iterations)", space: "O(1)" },
    defaultInput: { value: 2, iterations: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "reinterpret the input as a 32-bit integer",
        "shift its bits right by one",
        "subtract from the magic constant 0x5f3759df and reinterpret as a float",
        "refine with x = x * (1.5 - 0.5 * n * x * x)",
        "repeat the refinement for the requested number of iterations",
        "done: x approximates 1/sqrt(n)",
    ],
    education: {
        intuition:
            "The exponent field of a float is already a logarithm, so halving the bit pattern roughly halves the exponent and taking a constant minus it gives an approximation of the negative half power. That crude estimate is accurate to a few percent, and Newton's method for the equation x^-2 = n doubles the number of correct digits on every step.",
        invariants: [
            "The bit pattern is reinterpreted between integer and float without changing the four bytes.",
            "Each Newton step preserves the sign of x: a positive guess stays positive.",
            "The relative error of x * sqrt(n) - 1 shrinks quadratically near the root.",
        ],
        correctness:
            "Newton's method applied to f(x) = 1/x^2 - n has update x - f(x)/f'(x) = x * (1.5 - 0.5 n x^2). Starting from any positive guess, the iteration converges to 1/sqrt(n), and the magic-constant guess merely places it close enough that two or three steps reach full single precision. The bit trick itself is a heuristic, but the refinement is the exact Newton recurrence.",
        complexityRationale:
            "A fixed number of arithmetic operations is performed per Newton step and the bit manipulation is constant time, so the cost is proportional to the requested iteration count with constant memory.",
        uses: [
            "Normalizing vectors in real-time graphics",
            "Cheap distance and lighting calculations on limited hardware",
            "A case study in floating-point bit tricks and Newton iteration",
        ],
        references: [
            "Lomont, Fast Inverse Square Root, 2003",
            "Eberly, Fast Inverse Square Root, Geometric Tools documentation",
        ],
        workedExample:
            "For n = 2 the bits are 0x40000000; halving gives 0x20000000 and the magic subtraction yields about 0x3f000000, whose float value is roughly 0.5. One Newton step brings the estimate to about 0.7069 and a second to 0.70710678, matching 1/sqrt(2).",
    },
};

export default module;
