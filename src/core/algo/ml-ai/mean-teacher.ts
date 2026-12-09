/**
 * mean-teacher.ts - Mean Teacher Semi-Supervised Learning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Mean Teacher trains a student network on labeled data while a teacher, built
 * as an exponential moving average of the student's weights, produces targets
 * on unlabeled data. The student must agree with the teacher on a strongly
 * perturbed view of the same input, so the averaged teacher acts as a stable,
 * low-variance target. The EMA teacher is never updated by gradients.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps) for a scalar model
 *   Space: O(steps) for the frame history
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Nodes place the student and teacher weights on one number line.
 *   - Nodes below place the student and teacher predictions on the strong view.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface MeanTeacherInput {
    studentWeight?: number;
    teacherWeight?: number;
    emaDecay?: number;
    learningRate?: number;
    consistencyWeight?: number;
    xWeak?: number;
    xStrong?: number;
    label?: number;
    steps?: number;
}

function sigmoid(z: number): number {
    return 1 / (1 + Math.exp(-z));
}

function bce(label: number, p: number): number {
    const eps = 1e-12;
    return -(label * Math.log(Math.max(p, eps)) + (1 - label) * Math.log(Math.max(1 - p, eps)));
}

function node(
    id: string,
    label: string,
    value: number,
    x: number,
    y: number,
    state: EntityState,
): VisualEntity {
    return {
        id,
        type: "node",
        label,
        value,
        state,
        x,
        y,
        width: 0,
        height: 0,
        metadata: { row: y },
    };
}

function makeEntities(wS: number, wT: number, pS: number, pT: number): VisualEntity[] {
    return [
        node("student", `S ${wS.toFixed(3)}`, wS, wS, 0, "active"),
        node("teacher", `T ${wT.toFixed(3)}`, wT, wT, 0.5, "visited"),
        node("student-pred", `pS ${pS.toFixed(3)}`, pS, pS, 1, "comparing"),
        node("teacher-pred", `pT ${pT.toFixed(3)}`, pT, pT, 1.5, "highlight"),
    ];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MeanTeacherInput | null) ?? {};
    let wS = typeof task.studentWeight === "number" ? task.studentWeight : 0.2;
    let wT = typeof task.teacherWeight === "number" ? task.teacherWeight : 0.2;
    const decay = typeof task.emaDecay === "number" ? task.emaDecay : 0.9;
    const lr = typeof task.learningRate === "number" ? task.learningRate : 0.5;
    const lambda = typeof task.consistencyWeight === "number" ? task.consistencyWeight : 0.5;
    const xWeak = typeof task.xWeak === "number" ? task.xWeak : 1.2;
    const xStrong = typeof task.xStrong === "number" ? task.xStrong : 1.8;
    const label = typeof task.label === "number" ? task.label : 1;
    const steps = typeof task.steps === "number" ? Math.max(1, task.steps) : 4;
    const base = { decay, lr, lambda, xWeak, xStrong, label };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeEntities(wS, wT, sigmoid(wS * xStrong), sigmoid(wT * xStrong)),
        edges: [],
        description: `Mean Teacher starting from student and teacher weights ${wS.toFixed(3)}, decay ${decay}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { ...base, step: 0, wS, wT, supLoss: 0, consLoss: 0, totalLoss: 0 },
    };
    step += 1;

    for (let s = 1; s <= steps; s += 1) {
        const pWeak = sigmoid(wS * xWeak);
        yield {
            stepNumber: step,
            entities: makeEntities(wS, wT, sigmoid(wS * xStrong), sigmoid(wT * xStrong)),
            edges: [],
            description: `Step ${s}: student predicts ${pWeak.toFixed(4)} on the weak view.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { ...base, step: s, wS, wT, pWeak, supLoss: 0, consLoss: 0, totalLoss: 0 },
        };
        step += 1;

        const supLoss = bce(label, pWeak);
        yield {
            stepNumber: step,
            entities: makeEntities(wS, wT, sigmoid(wS * xStrong), sigmoid(wT * xStrong)),
            edges: [],
            description: `Supervised loss against label ${label}: ${supLoss.toFixed(5)}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { ...base, step: s, wS, wT, pWeak, supLoss, consLoss: 0, totalLoss: supLoss },
        };
        step += 1;

        const pT = sigmoid(wT * xStrong);
        yield {
            stepNumber: step,
            entities: makeEntities(wS, wT, sigmoid(wS * xStrong), pT),
            edges: [],
            description: `Teacher predicts ${pT.toFixed(4)} on the strong view (no gradient).`,
            codeLineNumber: 3,
            layout: "point",
            meta: { ...base, step: s, wS, wT, pT, supLoss, consLoss: 0, totalLoss: supLoss },
        };
        step += 1;

        const pS = sigmoid(wS * xStrong);
        yield {
            stepNumber: step,
            entities: makeEntities(wS, wT, pS, pT),
            edges: [],
            description: `Student predicts ${pS.toFixed(4)} on the strong view.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { ...base, step: s, wS, wT, pS, pT, supLoss, consLoss: 0, totalLoss: supLoss },
        };
        step += 1;

        const consLoss = (pS - pT) ** 2;
        yield {
            stepNumber: step,
            entities: makeEntities(wS, wT, pS, pT),
            edges: [],
            description: `Consistency loss (pS - pT)^2 = ${consLoss.toFixed(6)}.`,
            codeLineNumber: 5,
            layout: "point",
            meta: { ...base, step: s, wS, wT, pS, pT, supLoss, consLoss, totalLoss: supLoss + lambda * consLoss },
        };
        step += 1;

        const totalLoss = supLoss + lambda * consLoss;
        yield {
            stepNumber: step,
            entities: makeEntities(wS, wT, pS, pT),
            edges: [],
            description: `Total loss ${totalLoss.toFixed(5)} = supervised plus ${lambda} times consistency.`,
            codeLineNumber: 6,
            layout: "point",
            meta: { ...base, step: s, wS, wT, pS, pT, supLoss, consLoss, totalLoss },
        };
        step += 1;

        const gradSup = (pWeak - label) * xWeak;
        const gradCons = 2 * (pS - pT) * pS * (1 - pS) * xStrong;
        const gradient = gradSup + lambda * gradCons;
        wS -= lr * gradient;
        yield {
            stepNumber: step,
            entities: makeEntities(wS, wT, sigmoid(wS * xStrong), pT),
            edges: [],
            description: `Student gradient ${gradient.toFixed(5)}, updated weight to ${wS.toFixed(5)}.`,
            codeLineNumber: 7,
            layout: "point",
            meta: { ...base, step: s, wS, wT, gradient, supLoss, consLoss, totalLoss },
        };
        step += 1;

        wT = decay * wT + (1 - decay) * wS;
        yield {
            stepNumber: step,
            entities: makeEntities(wS, wT, sigmoid(wS * xStrong), sigmoid(wT * xStrong)),
            edges: [],
            description: `Teacher EMA moved to ${wT.toFixed(5)}.`,
            codeLineNumber: 8,
            layout: "point",
            meta: { ...base, step: s, wS, wT, supLoss, consLoss, totalLoss },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeEntities(wS, wT, sigmoid(wS * xStrong), sigmoid(wT * xStrong)),
        edges: [],
        description: `Done: student ${wS.toFixed(5)} and teacher ${wT.toFixed(5)} after ${steps} steps.`,
        codeLineNumber: 9,
        layout: "point",
        meta: { ...base, step: steps, wS, wT, complete: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A single network's predictions wobble during training. Averaging its weights over recent steps gives a smoother model, the teacher, whose predictions change slowly. If the student is asked to match the teacher on a distorted view of an unlabeled input, it learns features that are stable under the distortion. On labeled data it still learns from the true label. The two signals combine, so unlabeled data contributes without ever having a label.",
        invariants: [
            "The teacher is always an exponential moving average of past student weights, never a gradient step.",
            "The consistency loss (pS - pT)^2 is non-negative.",
            "With decay in [0, 1) the teacher weight is a convex combination of its old value and the student's.",
        ],
        correctness:
            "The supervised gradient of binary cross-entropy at sigmoid(w x) is (p - y) x. The consistency gradient is 2 (pS - pT) times the derivative pS (1 - pS) x of the student logit, since the teacher is treated as a constant. The EMA update is a first-order low-pass filter, so for a fixed student it converges geometrically to that student. Every frame records the exact arithmetic of these formulas.",
        complexityRationale:
            "Each step performs a constant number of arithmetic operations on scalars, so time is O(steps). The generator stores only the running weights, but the emitted frame history is O(steps).",
        uses: [
            "Semi-supervised image classification",
            "Medical imaging with few labeled scans",
            "Speech recognition with unlabeled audio",
        ],
        references: [
            "Tarvainen and Valpola, Mean teachers are better role models, NeurIPS 2017",
            "Laine and Aila, Temporal Ensembling for Semi-Supervised Learning, ICLR 2017",
        ],
        workedExample:
            "With wS = wT = 0.2, xWeak = 1.2, xStrong = 1.8, label = 1, decay = 0.9, learning rate 0.5, and lambda = 0.5: pWeak = sigmoid(0.24) = 0.5597, the supervised loss is 0.5804, and the teacher and student both give sigmoid(0.36) = 0.5890 on the strong view, so the consistency loss starts at zero.",
    },
    id: "mean-teacher",
    name: "Mean Teacher",
    category: "ml-ai",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: {
        studentWeight: 0.2,
        teacherWeight: 0.2,
        emaDecay: 0.9,
        learningRate: 0.5,
        consistencyWeight: 0.5,
        xWeak: 1.2,
        xStrong: 1.8,
        label: 1,
        steps: 4,
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize the student weights and copy them into the teacher",
        "for each step: forward the student on the weak view",
        "compute the supervised loss against the label",
        "forward the teacher on the strong view without gradient",
        "forward the student on the strong view",
        "compute the consistency loss between the two predictions",
        "add the weighted consistency loss to the supervised loss",
        "update the student with gradient descent",
        "update the teacher as an exponential moving average",
        "done: report both weights and the final losses",
    ],
};

export default module;
