/**
 * hypernetwork.ts - Hypernetwork Weight Generation
 *
 * A hypernetwork is a small network whose output is the weights of another
 * network. Here an embedding is mapped to a hidden vector, and that hidden
 * vector generates the weight matrix and bias of a target linear layer. The
 * generated layer is then applied to an input and scored with squared error.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

const WH: Matrix = [
    [0.5, -0.3, 0.2],
    [-0.4, 0.6, 0.1],
];
const BH = [0.1, -0.05];
const GENERATOR: Matrix = [
    [0.7, -0.2],
    [-0.3, 0.5],
    [0.4, 0.1],
    [-0.5, 0.6],
    [0.2, -0.4],
    [0.6, 0.3],
];
const GENERATOR_BIAS = [0.05, -0.1, 0, 0.1, -0.05, 0.05];

function dot(a: number[], b: number[]): number {
    let total = 0;
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i += 1) {
        total += (a[i] ?? 0) * (b[i] ?? 0);
    }
    return total;
}

function cleanVector(value: unknown, fallback: number[], width: number): number[] {
    if (!Array.isArray(value) || value.length === 0) return fallback.slice(0, width);
    return Array.from({ length: width }, (_, i) => Number(value[i] ?? 0) || 0);
}

function makeCells(hidden: number[], weight: Matrix, bias: number[], output: number[], loss: number, phase: string): VisualEntity[] {
    const rows = 5;
    const cols = 3;
    const entities: VisualEntity[] = [];
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            let region = "weight";
            let value = 0;
            if (row < 2 && col < 2) {
                region = "weight";
                value = weight[row]?.[col] ?? 0;
            } else if (row === 2 && col < 2) {
                region = "bias";
                value = bias[col] ?? 0;
            } else if (row === 3 && col < 2) {
                region = "hidden";
                value = hidden[col] ?? 0;
            } else if (row === 4 && col < 2) {
                region = "output";
                value = output[col] ?? 0;
            } else if (row === 4 && col === 2) {
                region = "loss";
                value = loss;
            } else {
                region = "unused";
            }
            let state: EntityState = "idle";
            if (phase === "done") state = region === "unused" ? "unvisited" : "sorted";
            else if ((phase === "weight" && region === "weight") || (phase === "bias" && region === "bias") || (phase === "hidden" && region === "hidden") || (phase === "output" && region === "output") || (phase === "loss" && region === "loss")) state = "highlight";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: region === "unused" ? "-" : value.toFixed(3),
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
    const task = (input as { embedding?: number[]; x?: number[]; target?: number[] } | null) ?? {};
    const embedding = cleanVector(task.embedding, [0.5, -0.4, 0.8], 3);
    const x = cleanVector(task.x, [1.2, -0.8], 2);
    const target = cleanVector(task.target, [0.4, -0.3], 2);
    let step = 0;

    const hidden: number[] = [0, 0];
    let weight: Matrix = [[0, 0], [0, 0]];
    let bias: number[] = [0, 0];
    let output: number[] = [0, 0];
    let loss = 0;

    const emit = (line: number, phase: string, description: string): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(hidden, weight, bias, output, loss, phase),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: 5,
                cols: 3,
                embedding: [...embedding],
                hidden: [...hidden],
                weight: weight.map((row) => [...row]),
                bias: [...bias],
                x: [...x],
                output: [...output],
                target: [...target],
                loss,
                phase,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, "init", `Initialize embedding [${embedding.map((v) => v.toFixed(2)).join(", ")}], input, and target.`);

    for (let i = 0; i < hidden.length; i += 1) {
        hidden[i] = Math.tanh(dot(WH[i] ?? [], embedding) + (BH[i] ?? 0));
    }
    yield emit(1, "hidden", `Map the embedding through the hypernetwork hidden layer: h = tanh(W e + b).`);

    const generated = GENERATOR.map((row, i) => dot(row, hidden) + (GENERATOR_BIAS[i] ?? 0));
    weight = [[generated[0] ?? 0, generated[1] ?? 0], [generated[2] ?? 0, generated[3] ?? 0]];
    yield emit(2, "weight", `Generate the target weight matrix from the hidden vector.`);

    bias = [generated[4] ?? 0, generated[5] ?? 0];
    yield emit(3, "bias", `Generate the target bias from the same hidden vector.`);

    output = weight.map((row, i) => dot(row, x) + (bias[i] ?? 0));
    yield emit(4, "output", `Apply the generated layer: y = W x + b = [${output.map((v) => v.toFixed(4)).join(", ")}].`);

    loss = 0.5 * output.reduce((total, value, i) => total + (value - (target[i] ?? 0)) ** 2, 0);
    yield emit(5, "loss", `Squared-error loss against the target is ${loss.toFixed(6)}.`);

    yield emit(6, "done", `Done: generated parameters and loss ${loss.toFixed(6)}.`);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of training one fixed network, a hypernetwork learns to produce the weights of another network from a context vector. Different contexts yield different target parameters at run time. This is useful for multitask learning, fast adaptation, and meta-learning.",
        invariants: [
            "The generated weight matrix always has the shape of the target layer.",
            "The target output is exactly the generated weights applied to the input plus the generated bias.",
            "The loss is nonnegative and zero only when the output matches the target.",
        ],
        correctness:
            "The hidden vector is a deterministic function of the embedding through a tanh layer. Each generated parameter is a linear function of that hidden vector, and the target output applies the generated matrix and bias in the usual way. The squared error is therefore a well-defined function of the embedding, and the reported values follow by direct substitution.",
        complexityRationale:
            "Generating k parameters from a hidden vector of size h costs O(k * h), and applying the target layer costs O(k) for the input size. The stored state is O(k + h), independent of the number of target layers.",
        uses: [
            "Meta-learning models that adapt weights from a task embedding",
            "Conditional computation where weights depend on context",
            "Neural architecture search and parameter prediction",
        ],
        references: [
            "Ha, Dai and Le, HyperNetworks, 2016",
            "Bertinetto et al., Meta-learning with Differentiable Closed-form Solvers, 2019",
        ],
        workedExample:
            "With embedding 0.5, -0.4, 0.8 the hidden layer produces two tanh values. Those values generate a two by two weight matrix and a length-two bias, which are applied to input 1.2, -0.8 to produce the reported output and loss.",
    },
    id: "hypernetwork",
    name: "Hypernetwork",
    category: "ml-ai",
    complexity: { time: "O(k * h + k)", space: "O(k + h)" },
    defaultInput: {
        embedding: [0.5, -0.4, 0.8],
        x: [1.2, -0.8],
        target: [0.4, -0.3],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the embedding, the target input, and the target output",
        "compute the hidden vector h = tanh of W e plus b",
        "generate the target weight matrix from h",
        "generate the target bias from h",
        "apply the generated layer to get y = W x + b",
        "compute the squared error against the target",
        "done: report the generated parameters and the loss",
    ],
};

export default module;
