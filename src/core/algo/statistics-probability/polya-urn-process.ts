/**
 * polya-urn-process.ts - Polya Urn Reinforcement Process
 *
 * Start with an urn holding some red and blue balls. Each step draw one ball,
 * return it, and add one more ball of the same color. Because every draw makes
 * that color more likely, the process reinforces itself and converges to a
 * random limit proportion rather than a fixed value.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

/** Deterministic mulberry32 generator so every replay is identical. */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function makeBars(red: number, blue: number, active: "red" | "blue" | null): VisualEntity[] {
    return [
        {
            id: "red",
            type: "bar",
            label: `red=${red}`,
            value: red,
            state: active === "red" ? "highlight" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { color: "red", count: red },
        },
        {
            id: "blue",
            type: "bar",
            label: `blue=${blue}`,
            value: blue,
            state: active === "blue" ? "highlight" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { color: "blue", count: blue },
        },
    ];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { red?: number; blue?: number; draws?: number; seed?: number } | null) ?? {};
    let red = typeof task.red === "number" ? Math.max(0, Math.floor(task.red)) : 3;
    let blue = typeof task.blue === "number" ? Math.max(0, Math.floor(task.blue)) : 2;
    if (red + blue === 0) {
        red = 1;
    }
    const draws = typeof task.draws === "number" ? Math.max(1, Math.floor(task.draws)) : 10;
    const seed = typeof task.seed === "number" ? task.seed : 12345;
    const random = mulberry32(seed);

    const initialRed = red;
    const initialBlue = blue;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(red, blue, null),
        edges: [],
        description: `Start with an urn of ${red} red and ${blue} blue balls.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { red, blue, draws, seed, initialRed, initialBlue },
    };
    step += 1;

    for (let draw = 0; draw < draws; draw += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(red, blue, null),
            edges: [],
            description: `Draw ${draw + 1} of ${draws}: repeat the reinforce step.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { red, blue, draws, seed, draw },
        };
        step += 1;

        const total = red + blue;
        const colored = random() * total < red ? "red" : "blue";
        yield {
            stepNumber: step,
            entities: makeBars(red, blue, colored),
            edges: [],
            description: `Draw one ball uniformly from ${total}: it is ${colored}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { red, blue, draws, seed, draw, colored },
        };
        step += 1;

        if (colored === "red") {
            red += 1;
        } else {
            blue += 1;
        }
        yield {
            stepNumber: step,
            entities: makeBars(red, blue, colored),
            edges: [],
            description: `Return the ball and add one more ${colored} ball.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { red, blue, draws, seed, draw, colored },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(red, blue, colored),
            edges: [],
            description: `Record the counts: ${red} red, ${blue} blue, proportion ${(red / (red + blue)).toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { red, blue, draws, seed, draw, colored, proportion: red / (red + blue) },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(red, blue, null),
        edges: [],
        description: `Done: final proportion ${(red / (red + blue)).toFixed(4)} after ${draws} draws.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { red, blue, draws, seed, proportion: red / (red + blue), done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "In an ordinary urn the composition changes only by removal. In the Polya urn every draw is returned together with a copy of itself, so a color that has been drawn often becomes even more likely. This positive feedback makes the final proportion settle at a random value instead of the initial one, which is why the process is a classic model of reinforcement and clustering.",
        invariants: [
            "The total number of balls increases by exactly one per draw.",
            "Neither color count ever decreases.",
            "The expected proportion after any number of draws equals the initial proportion.",
        ],
        correctness:
            "At each step the probability of red is exactly the current red fraction, and the update adds one to the chosen color. Taking expectations, the expected red fraction after the update equals the previous expected fraction, so the martingale property holds and the expected proportion stays at its initial value. The limit proportion exists by martingale convergence and is Beta distributed with parameters equal to the initial counts.",
        complexityRationale:
            "Each draw performs one random number, one comparison, and one increment, so n draws take O(n) time. Only the two counts and the generator state are stored, so space is O(1) apart from the emitted frames.",
        uses: [
            "Modeling reinforcement and rich-get-richer dynamics",
            "Exchangeable clustering in Bayesian nonparametrics",
            "Generating Beta-distributed random proportions",
        ],
        references: [
            "Eggleton and Benford, The Polya Urn Process, Journal of Applied Probability, 1980",
            "Johnson and Kotz, Urn Models and Their Application, Wiley, 1977",
        ],
        workedExample:
            "Starting from 1 red and 2 blue, the chance of red is 1/3. If red is drawn the urn becomes 2 red and 2 blue, so red is now equally likely; if blue is drawn instead it becomes 1 red and 3 blue, so red drops to 1/4. Over many runs the average proportion remains 1/3.",
    },
    id: "polya-urn-process",
    name: "Polya Urn Process",
    category: "statistics-probability",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { red: 3, blue: 2, draws: 10, seed: 12345 },
    visualType: "array",
    run,
    pseudocode: [
        "start the urn with r red and b blue balls",
        "repeat for n draws",
        "draw one ball uniformly from the urn",
        "return it and add one more ball of the same color",
        "record the updated counts and proportion",
        "done: the final proportion is a sample from a Beta distribution",
    ],
};

export default module;
