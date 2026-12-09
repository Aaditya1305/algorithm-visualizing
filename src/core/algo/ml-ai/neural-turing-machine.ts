/**
 * neural-turing-machine.ts - Neural Turing Machine Addressing
 *
 * A Neural Turing Machine couples a controller with an external memory
 * matrix. Each step addresses memory rows by cosine similarity to a key,
 * reads a weighted average of the rows, then erases and writes through the
 * same weights. External memory is what lets the model store and reuse
 * information across many steps.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

function dot(a: number[], b: number[]): number {
    let total = 0;
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i += 1) {
        total += (a[i] ?? 0) * (b[i] ?? 0);
    }
    return total;
}

function norm(a: number[]): number {
    return Math.sqrt(dot(a, a));
}

function softmax(scores: number[]): number[] {
    const max = Math.max(...scores);
    const exps = scores.map((s) => Math.exp(s - max));
    const total = exps.reduce((a, b) => a + b, 0);
    return exps.map((e) => e / Math.max(1e-12, total));
}

function cleanMatrix(value: unknown, fallback: Matrix, width: number): Matrix {
    if (!Array.isArray(value) || value.length === 0) {
        return fallback.map((row) => row.slice(0, width));
    }
    return value.map((row) => {
        const source = Array.isArray(row) ? row : [];
        return Array.from({ length: width }, (_, i) => Number(source[i] ?? 0) || 0);
    });
}

function makeCells(memory: Matrix, read: number[], weights: number[], phase: string): VisualEntity[] {
    const rows = memory.length + 2;
    const cols = Math.max(memory[0]?.length ?? 1, read.length, weights.length, 1);
    const entities: VisualEntity[] = [];
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            let region = "memory";
            let value = memory[row]?.[col] ?? 0;
            if (row === memory.length) {
                region = "read";
                value = read[col] ?? 0;
            } else if (row === memory.length + 1) {
                region = "weights";
                value = weights[col] ?? 0;
            }
            let state: EntityState = "idle";
            if (phase === "done") state = "sorted";
            else if (region === "read") state = "highlight";
            else if (region === "weights") state = "comparing";
            else if (row < weights.length && (weights[row] ?? 0) > 0.05) state = "visited";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: region === "memory" ? value.toFixed(2) : value.toFixed(3),
                value,
                state,
                x: col,
                y: row,
                width: 0,
                height: 0,
                metadata: { row, col, region },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { memory?: Matrix; keys?: Matrix; erase?: number } | null) ?? {};
    let memory = cleanMatrix(task.memory, [[0.5, -0.2, 0.1], [-0.3, 0.4, 0.2], [0.1, 0.3, -0.4]], 3);
    const keys = cleanMatrix(task.keys, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], 3);
    const erase = Math.min(1, Math.max(0, Number(task.erase ?? 0.5)));
    const beta = 2;
    const width = memory[0]?.length ?? 1;
    let step = 0;
    const readHistory: number[][] = [];

    const emit = (
        read: number[],
        weights: number[],
        key: number[],
        line: number,
        phase: string,
        description: string,
        extra: Record<string, number | string | boolean | Matrix | number[]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(memory, read, weights, phase),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: memory.length + 2,
                cols: Math.max(width, memory.length, read.length),
                memory: memory.map((row) => [...row]),
                read: [...read],
                weights: [...weights],
                key: [...key],
                erase,
                step,
                phase,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    const zeroRead = new Array<number>(width).fill(0);
    const zeroWeights = new Array<number>(memory.length).fill(0);
    yield emit(zeroRead, zeroWeights, [], 0, "init", `Initialize a ${memory.length} by ${width} memory and ${keys.length} controller keys.`, {});

    for (let t = 0; t < keys.length; t += 1) {
        const key = keys[t] ?? [];
        yield emit(readHistory[t - 1] ?? zeroRead, zeroWeights, key, 1, "step", `Controller step ${t + 1}: address memory with key [${key.map((v) => v.toFixed(2)).join(", ")}].`, { stepIndex: t });

        const similarities = memory.map((row) => dot(row, key) / Math.max(1e-9, norm(row) * norm(key)));
        const weights = softmax(similarities.map((s) => s * beta));
        yield emit(readHistory[t - 1] ?? zeroRead, weights, key, 2, "address", `Cosine similarities sharpened by beta ${beta} give addressing weights that sum to one.`, { stepIndex: t, similarities: similarities.map((s) => Number(s.toFixed(6))) });

        const read = new Array<number>(width).fill(0);
        for (let row = 0; row < memory.length; row += 1) {
            for (let col = 0; col < width; col += 1) {
                read[col] = (read[col] ?? 0) + (weights[row] ?? 0) * (memory[row]?.[col] ?? 0);
            }
        }
        readHistory.push(read);
        yield emit(read, weights, key, 3, "read", `Read vector is the weight-averaged memory row.`, { stepIndex: t });

        for (let row = 0; row < memory.length; row += 1) {
            memory[row] = (memory[row] ?? []).map((v) => v * (1 - (weights[row] ?? 0) * erase));
        }
        yield emit(read, weights, key, 4, "erase", `Erase step: scale each addressed row by one minus weight times erase ${erase.toFixed(2)}.`, { stepIndex: t });

        for (let row = 0; row < memory.length; row += 1) {
            memory[row] = (memory[row] ?? []).map((v, col) => v + (weights[row] ?? 0) * (key[col] ?? 0));
        }
        yield emit(read, weights, key, 5, "write", `Write step: add the weighted key back into the addressed rows.`, { stepIndex: t });

        yield emit(read, weights, key, 6, "step-done", `Step ${t + 1} complete; memory has been updated through one read and one write head.`, { stepIndex: t });
    }

    yield emit(readHistory[readHistory.length - 1] ?? zeroRead, zeroWeights, [], 7, "done", `Done: ${readHistory.length} read vectors and a final ${memory.length} by ${width} memory.`, {});
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A plain network has no place to keep information between steps. A Neural Turing Machine adds an external memory matrix and a controller that decides where to read and where to write. Addressing is soft: every memory row gets a weight, so the machine can blend several locations and stay differentiable.",
        invariants: [
            "The addressing weights are nonnegative and sum to one at every step.",
            "The read vector is always a convex combination of the memory rows.",
            "Erasing only scales addressed content down, never up, because the erase amount is in zero to one.",
        ],
        correctness:
            "Cosine similarity measures alignment between the key and each row, and the softmax turns the sharpened similarities into a probability distribution. The read is therefore exactly the weighted average of the rows. The erase and add updates apply the same weights, so content at addressed rows is replaced by the write vector while untouched rows keep their value.",
        complexityRationale:
            "Addressing scores R memory rows of width C in O(R * C), the read and writes each scan the memory once, so one step is O(R * C). Over T steps the total is O(T * R * C) time and O(R * C) space for the memory.",
        uses: [
            "Learning to copy, sort, and recall sequences with external storage",
            "Algorithmic reasoning tasks that need long-term memory",
            "A foundation for memory-augmented agents and retrieval controllers",
        ],
        references: [
            "Graves et al., Neural Turing Machines, 2014",
            "Graves et al., Hybrid Computing Using a Neural Network with Dynamic External Memory, 2016",
        ],
        workedExample:
            "With key [1, 0, 0] the first memory row has the highest cosine similarity, so its weight dominates. The read vector is almost that row, the erase step shrinks it, and the write step adds the key back, leaving the other rows nearly unchanged.",
    },
    id: "neural-turing-machine",
    name: "Neural Turing Machine",
    category: "ml-ai",
    complexity: { time: "O(T * R * C)", space: "O(R * C)" },
    defaultInput: {
        memory: [[0.5, -0.2, 0.1], [-0.3, 0.4, 0.2], [0.1, 0.3, -0.4]],
        keys: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
        erase: 0.5,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the memory matrix and the controller key sequence",
        "for each controller step",
        "score each memory row by cosine similarity to the key and apply softmax",
        "read the memory as the weighted sum of its rows",
        "erase addressed content by scaling rows with one minus weight times erase",
        "add the weighted write vector back into the memory",
        "record the updated memory and read vector",
        "done: report the read history and the final memory",
    ],
};

export default module;
