/**
 * booth-multiplication.ts - Binary multiplication by Booth recoding.
 *
 * Booth's recoding rewrites the multiplier as a signed-digit string so that a
 * run of ones becomes one addition and one subtraction. Reading bit i with the
 * previous bit to its right, the pair 10 means +1, the pair 01 means -1, and
 * 00 or 11 means 0. The product is the sum over i of digit_i * a * 2^i. This
 * halves the number of additions for dense runs of ones and works directly on
 * two's-complement values in hardware.
 *
 *   Time:  O(bits of the multiplier)
 *   Space: O(1)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the fixed row of cells that reports the recoding state.
 *
 * @param labels One label per cell.
 * @param states Optional column to state overrides.
 * @returns Cell entities for the grid layout.
 */
function makeCells(labels: string[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return labels.map((label, col) => ({
        id: `cell-${col}`,
        type: "cell" as const,
        label,
        value: label,
        state: states.get(col) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { col },
    }));
}

/**
 * The Booth multiplication generator.
 *
 * @param input `{ a, b }` with non-negative integers.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number; b?: number } | null) ?? {};
    const a = Math.max(0, Math.floor(typeof task.a === "number" ? task.a : 13));
    const b = Math.max(0, Math.floor(typeof task.b === "number" ? task.b : 11));

    const bitLength = b === 0 ? 0 : Math.floor(Math.log2(b)) + 1;
    let accumulator = 0;
    let previous = 0;
    let step = 0;

    const row = (
        bit: number,
        digit: number,
        partial: number,
        states: Map<number, EntityState>,
    ): VisualEntity[] =>
        makeCells(
            [
                `a = ${a}`,
                `b = ${b}`,
                `i = ${bit}`,
                `prev = ${previous}`,
                `digit = ${digit > 0 ? "+1" : digit < 0 ? "-1" : "0"}`,
                `partial = ${partial}`,
                `acc = ${accumulator}`,
            ],
            states,
        );

    yield {
        stepNumber: step,
        entities: row(0, 0, 0, new Map()),
        edges: [],
        description: `Multiplying ${a} by ${b} with Booth recoding.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { a, b, accumulator, previous },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: row(0, 0, 0, new Map([[0, "visited"]])),
        edges: [],
        description: `Scanning ${bitLength + 1} position(s) of the multiplier.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { a, b, accumulator, previous },
    };
    step += 1;

    for (let i = 0; i <= bitLength; i += 1) {
        const bit = i < bitLength ? (b >> i) & 1 : 0;
        const digit = previous - bit;
        const partial = digit * a * 2 ** i;

        yield {
            stepNumber: step,
            entities: row(
                i,
                digit,
                partial,
                new Map<number, EntityState>([
                    [3, "comparing"],
                    [4, "comparing"],
                ]),
            ),
            edges: [],
            description: `Bit ${i} is ${bit} and the previous bit is ${previous}: pair ${previous}${bit}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { i, bit, previous, digit, partial, accumulator },
        };
        step += 1;

        if (digit > 0) {
            accumulator += partial;
            yield {
                stepNumber: step,
                entities: row(
                    i,
                    digit,
                    partial,
                    new Map<number, EntityState>([
                        [5, "comparing"],
                        [6, "active"],
                    ]),
                ),
                edges: [],
                description: `Pair 10 adds ${partial} (a shifted by ${i}).`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { i, bit, previous, digit, partial, accumulator },
            };
            step += 1;
        } else if (digit < 0) {
            accumulator += partial;
            yield {
                stepNumber: step,
                entities: row(
                    i,
                    digit,
                    partial,
                    new Map<number, EntityState>([
                        [5, "comparing"],
                        [6, "active"],
                    ]),
                ),
                edges: [],
                description: `Pair 01 subtracts ${-partial} (a shifted by ${i}).`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { i, bit, previous, digit, partial, accumulator },
            };
            step += 1;
        }

        previous = bit;
        yield {
            stepNumber: step,
            entities: row(i, digit, partial, new Map<number, EntityState>([[6, "sorted"]])),
            edges: [],
            description: `Accumulator is now ${accumulator}; previous bit becomes ${previous}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { i, bit, previous, digit, partial, accumulator },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: row(bitLength, 0, 0, new Map([[6, "sorted"]])),
        edges: [],
        description: `Booth recoding gives ${a} * ${b} = ${accumulator}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { a, b, product: accumulator },
    };
}

/** The Booth multiplication module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A long run of ones in a multiplier is expensive to add bit by bit, but it equals a power of two minus a smaller power of two. Booth's recoding looks at each bit together with its right neighbor and emits +1 at the start of a run, -1 at the end, and 0 inside. The product becomes a signed sum of shifted copies of the multiplicand.",
        invariants: [
            "After position i, the accumulator equals the product of a with the multiplier bits below i, recoded.",
            "Each +1 is matched by a later -1 for the same run of ones.",
            "The digit is previous minus the current bit, so it lies in {-1, 0, 1}.",
            "One extra position flushes the final carry out of the top bit.",
        ],
        correctness:
            "Summing digit_i * 2^i telescopes: for any multiplier b, the signed digits satisfy sum digit_i * 2^i = b because adjacent digits share the bit they both reference. Multiplying that identity by a gives the accumulator at the end. The recoding is just a rearrangement of the binary expansion, so the product is exact.",
        complexityRationale:
            "The loop runs once per bit of the multiplier, and each iteration does constant work, so time is O(bits). Only the accumulator, the previous bit, and the index are kept, so space is O(1).",
        uses: [
            "Hardware multipliers, where fewer partial products save adders",
            "Two's-complement signed multiplication without separate sign handling",
            "Digital signal processing datapaths",
        ],
        references: [
            "Booth, A Signed Binary Multiplication Technique, Quarterly Journal of Mechanics and Applied Mathematics 4 (1951)",
            "Patterson and Hennessy, Computer Organization and Design, Chapter 3",
        ],
        workedExample:
            "For a = 13 and b = 11 = 1011, the pairs from the right are 01, 11, 10, 01, 10 with a leading zero. The digits are -1, 0, +1, -1, +1, giving -13 + 52 - 104 + 208 = 143, and 13 * 11 = 143.",
    },
    id: "booth-multiplication",
    name: "Booth Multiplication",
    category: "math",
    complexity: { time: "O(bits)", space: "O(1)" },
    defaultInput: { a: 13, b: 11 },
    visualType: "grid",
    run,
    pseudocode: [
        "set the accumulator to zero and the previous bit to zero",
        "for each bit i of the multiplier",
        "read the pair of the previous bit and bit i",
        "add the multiplicand shifted by i when the pair is 10",
        "subtract the multiplicand shifted by i when the pair is 01",
        "remember bit i as the previous bit",
        "done: the accumulator holds the product",
    ],
};

export default module;
