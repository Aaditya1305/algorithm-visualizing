/**
 * collatz.ts - The Collatz (3n + 1) Sequence.
 *
 * Starting from a positive integer, halve it when it is even and replace it
 * with 3n + 1 when it is odd. The orbit is conjectured (but not proved) to
 * reach 1 from every starting value; this module follows it until it does or
 * until a step budget runs out.
 *
 *   Time:  O(steps)
 *   Space: O(steps) for the recorded sequence
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function bars(sequence: number[]): VisualEntity[] {
    return sequence.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${value}`,
        value,
        state: (index === sequence.length - 1 ? "active" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; maxSteps?: number } | null) ?? {};
    let n = typeof task.n === "number" && Number.isFinite(task.n) ? Math.trunc(task.n) : 27;
    if (n < 1) n = 1;
    if (n > 100000) n = 100000;
    const maxSteps = typeof task.maxSteps === "number"
        ? Math.max(1, Math.min(500, Math.trunc(task.maxSteps)))
        : 200;

    const sequence: number[] = [n];
    let step = 0;

    yield {
        stepNumber: step,
        entities: bars(sequence),
        edges: [],
        description: `Start the Collatz orbit at ${n}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, steps: 0, length: 1, peak: n },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(sequence),
        edges: [],
        description: `Check whether ${n} is already 1; otherwise apply one Collatz step at a time.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { n, steps: 0, length: 1, peak: n },
    };
    step += 1;

    let current = n;
    let used = 0;
    let peak = n;
    while (current !== 1 && used < maxSteps) {
        const even = current % 2 === 0;
        const next = even ? current / 2 : 3 * current + 1;
        yield {
            stepNumber: step,
            entities: bars(sequence),
            edges: [],
            description: even
                ? `${current} is even, so halve it: ${current} / 2 = ${next}.`
                : `${current} is odd, so triple and add one: 3*${current} + 1 = ${next}.`,
            codeLineNumber: even ? 2 : 3,
            layout: "array",
            meta: { from: current, next, even, steps: used },
        };
        step += 1;

        current = next;
        used += 1;
        peak = Math.max(peak, current);
        sequence.push(current);
        yield {
            stepNumber: step,
            entities: bars(sequence),
            edges: [],
            description: `Append ${current}; the sequence now has ${sequence.length} terms after ${used} step(s).`,
            codeLineNumber: 4,
            layout: "array",
            meta: { value: current, steps: used, length: sequence.length, peak },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: bars(sequence),
        edges: [],
        description: current === 1
            ? `Done: the orbit reached 1 after ${used} step(s); the peak was ${peak}.`
            : `Stopped after the ${maxSteps}-step budget at ${current}; the peak was ${peak}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { steps: used, length: sequence.length, peak, reachedOne: current === 1, sequence: sequence.slice() },
    };
}

const module: AlgorithmModule = {
    id: "collatz",
    name: "Collatz Sequence",
    category: "math",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { n: 27, maxSteps: 200 },
    visualType: "array",
    run,
    pseudocode: [
        "start with a positive integer n and the sequence [n]",
        "while n is not 1 and the step budget is not exhausted:",
        "if n is even, set n = n / 2",
        "otherwise set n = 3*n + 1",
        "append n to the sequence and count one step",
        "done: report the sequence, its peak, and whether it reached 1",
    ],
    education: {
        intuition:
            "The rule is tiny: even numbers shrink by half, odd numbers jump up before becoming even. The surprise is how chaotic the orbit looks while every tested starting value eventually collapses to the 4, 2, 1 cycle. Visualizing the terms as bars shows the repeated rises and falls before the final descent.",
        invariants: [
            "Every term after the first is produced by exactly one application of the rule.",
            "The recorded sequence is the true orbit prefix, so replaying the rule reproduces it.",
            "Once a term equals 1 the orbit enters the cycle 4, 2, 1 and the loop stops.",
        ],
        correctness:
            "The update is a direct transcription of the definition, and the loop condition checks the term before each update, so each appended value follows from the previous one. Termination is guaranteed here by the step budget; reaching 1 is a conjecture for all starting values that has been verified computationally over an enormous range but never proved in general.",
        complexityRationale:
            "Each step performs one parity test and one arithmetic operation, so the running time is proportional to the number of steps taken. Storing the whole orbit for display costs one number per step, and the sequence is the only growing structure.",
        uses: [
            "Recreational and research mathematics on unsolved dynamics",
            "Teaching iteration, branching, and empirical verification",
            "Generating deceptively irregular test data",
        ],
        references: [
            "Lagarias, The 3x+1 Problem and Its Generalizations, American Mathematical Monthly, 1985",
            "Terras, A Stopping Time Problem on the Positive Integers, Acta Arithmetica, 1976",
        ],
        workedExample:
            "Starting at 6: 6 is even so 3, 3 is odd so 10, 10 is even so 5, 5 is odd so 16, then 8, 4, 2, 1. The orbit has eight terms after the start and peaks at 16.",
    },
};

export default module;
