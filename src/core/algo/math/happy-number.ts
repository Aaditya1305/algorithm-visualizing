/**
 * happy-number.ts - Happy Number Test with Floyd Cycle Detection.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Replace a positive integer by the sum of the squares of its decimal digits
 * and repeat. Happy numbers eventually reach 1; unhappy numbers fall into the
 * cycle 4, 16, 37, 58, 89, 145, 42, 20. Floyd's tortoise-and-hare detects the
 * meeting point with two pointers and constant extra memory, so the test needs
 * no set of visited values.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log n) expected steps, O(1) memory per step
 *   Space: O(1) auxiliary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the digits of the slow pointer value.
 *   - Row 1 shows the digits of the fast pointer value.
 *   - The two pointers are YELLOW (comparing) while they differ.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - All numbers eventually enter 1 or the eight-value cycle.
 *   - The digit-square-sum map is deterministic, so Floyd always terminates.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Sum of the squares of the decimal digits. */
function digitSquareSum(value: number): number {
    let total = 0;
    let n = Math.abs(value);
    while (n > 0) {
        const digit = n % 10;
        total += digit * digit;
        n = Math.floor(n / 10);
    }
    return total;
}

/** One row of digit cells. */
function digitCells(label: string, value: number, row: number, done = false): VisualEntity[] {
    return String(value)
        .split("")
        .map((digit, index) => ({
            id: `row-${row}-digit-${index}`,
            type: "cell" as const,
            label: digit,
            value: digit,
            state: (done ? "sorted" : "unvisited") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row, col: index, kind: label },
        }));
}

/** Two rows: slow on top, fast below. */
function pointerRows(slow: number, fast: number, done = false): VisualEntity[] {
    return [...digitCells("slow", slow, 0, done), ...digitCells("fast", fast, 1, done)];
}

/**
 * The Happy Number generator.
 *
 * @param input `{ n }` - the number to test.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    let n = typeof task.n === "number" && Number.isFinite(task.n) ? Math.trunc(task.n) : 19;
    n = Math.max(1, Math.min(100000, n));

    let slow = n;
    let fast = n;
    let step = 0;
    let iterations = 0;

    // Frame 0: both pointers at n.
    yield {
        stepNumber: step,
        entities: pointerRows(slow, fast),
        edges: [],
        description: `Test ${n} for happiness: both pointers start at ${n}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, slow, fast, iterations },
    };
    step += 1;

    let guard = 0;
    while (guard < 100) {
        // Repeat header.
        yield {
            stepNumber: step,
            entities: pointerRows(slow, fast),
            edges: [],
            description: `Round ${guard + 1}: advance slow once and fast twice.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { n, slow, fast, iterations },
        };
        step += 1;

        slow = digitSquareSum(slow);

        // Slow moves one transform.
        yield {
            stepNumber: step,
            entities: pointerRows(slow, fast),
            edges: [],
            description: `Slow → sum of digit squares = ${slow}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { n, slow, fast, iterations },
        };
        step += 1;

        fast = digitSquareSum(digitSquareSum(fast));

        // Fast moves two transforms.
        yield {
            stepNumber: step,
            entities: pointerRows(slow, fast),
            edges: [],
            description: `Fast → two transforms = ${fast}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { n, slow, fast, iterations },
        };
        step += 1;

        iterations += 1;
        guard += 1;
        const met = slow === fast;

        // Equality check.
        yield {
            stepNumber: step,
            entities: pointerRows(slow, fast),
            edges: [],
            description: met ? `Pointers meet at ${slow}.` : `Still apart: ${slow} vs ${fast}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { n, slow, fast, iterations, met },
        };
        step += 1;
        if (met) break;
    }

    const happy = slow === 1;

    // Final verdict.
    yield {
        stepNumber: step,
        entities: pointerRows(slow, fast, true),
        edges: [],
        description: happy
            ? `${n} is happy: the orbit reaches 1 after ${iterations} round(s).`
            : `${n} is unhappy: the orbit enters the cycle containing ${slow} after ${iterations} round(s).`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { n, slow, fast, iterations, happy },
    };
}

/** The Happy Number module, registered with the engine. */
const module: AlgorithmModule = {
    id: "happy-number",
    name: "Happy Number Test",
    category: "math",
    complexity: { time: "O(log n) per step", space: "O(1)" },
    defaultInput: { n: 19 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with slow ← n and fast ← n",
        "repeat the two-pointer walk:",
        "slow ← square-digit-sum(slow)",
        "fast ← square-digit-sum(square-digit-sum(fast))",
        "until slow = fast, the orbit has met its cycle",
        "done: n is happy exactly when slow = 1",
    ],
    education: {
        intuition:
            "The digit-square-sum map always shrinks a number with three or more digits, so the orbit is forced into a small range and must repeat. Floyd's two pointers find the repeat without remembering anything: the fast pointer closes the gap by one each round, so the two must eventually land on the same value.",
        invariants: [
            "The fast pointer is always a whole number of transforms ahead of the slow pointer.",
            "Both pointers follow the same deterministic map from n.",
            "The meeting value lies on the eventual cycle of the orbit.",
        ],
        correctness:
            "Because the state space is finite and the map is deterministic, the orbit eventually cycles. In a cycle the hare gains one position on the tortoise per round, so they meet, and they meet on the cycle itself. The orbit reaches 1 exactly when it is happy, and 1 is a fixed point, so a meeting at 1 certifies happiness while any other meeting certifies a nontrivial cycle.",
        complexityRationale:
            "Each transform costs time proportional to the number of digits, and the orbit length is tiny in practice, so the test is fast; only two integer pointers are stored, giving constant auxiliary space.",
        uses: [
            "Teaching cycle detection without extra memory",
            "Recreational number theory and coding interviews",
            "Any functional graph where a set would be wasteful",
        ],
        references: [
            "Floyd, Non-deterministic Algorithms, Journal of the ACM, 1967",
            "Sloane, OEIS A007770, the happy numbers",
        ],
        workedExample:
            "For 19: 1²+9² = 82, then 68, then 100, then 1, so 19 is happy. For 2: 4, then 16, then 37, then 58, then 89, then 145, then 42, then 20, then 4, which closes the unhappy cycle.",
    },
};

export default module;
