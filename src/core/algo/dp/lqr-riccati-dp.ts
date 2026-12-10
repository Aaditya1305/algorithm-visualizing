/**
 * lqr-riccati-dp.ts - Finite-Horizon Linear-Quadratic Regulator.
 *
 * A scalar linear system x[t+1] = a x[t] + b u[t] pays a quadratic cost
 * q x^2 + r u^2 at each stage plus a final penalty qf x^2. The optimal
 * cost-to-go is quadratic, P[t] x^2, and the Riccati recursion computes P and
 * the optimal gain K backward from the horizon. Simulating forward with those
 * gains gives the optimal control trajectory.
 *
 * Time O(T), space O(T).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    a?: number;
    b?: number;
    q?: number;
    r?: number;
    qf?: number;
    horizon?: number;
    initial?: number;
}

const ROWS = ["cost-to-go P", "gain K", "state x", "control u", "stage cost"];

interface Lqr {
    P: number[];
    K: number[];
    x: number[];
    u: number[];
    stage: number[];
    backwardDone: number;
    forwardDone: number;
    total: number;
}

function buildCells(lqr: Lqr, active: [number, number] | null): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const n = lqr.P.length;
    for (let row = 0; row < ROWS.length; row += 1) {
        for (let col = 0; col < n; col += 1) {
            let value = 0;
            let known = false;
            if (row === 0 && col >= lqr.backwardDone) {
                value = lqr.P[col] ?? 0;
                known = true;
            } else if (row === 1 && col < lqr.K.length && col >= lqr.backwardDone) {
                value = lqr.K[col] ?? 0;
                known = true;
            } else if (row === 2 && col <= lqr.forwardDone) {
                value = lqr.x[col] ?? 0;
                known = true;
            } else if (row === 3 && col < lqr.forwardDone) {
                value = lqr.u[col] ?? 0;
                known = true;
            } else if (row === 4 && col < lqr.forwardDone) {
                value = lqr.stage[col] ?? 0;
                known = true;
            }
            const isActive = active !== null && active[0] === row && active[1] === col;
            const state: EntityState = isActive ? "comparing" : known ? "sorted" : "idle";
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: known ? value.toFixed(3) : "-",
                value: known ? value : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, rowLabel: ROWS[row] ?? "", known },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const a = Number.isFinite(task.a) ? Number(task.a) : 1;
    const b = Number.isFinite(task.b) ? Number(task.b) : 1;
    const q = Number.isFinite(task.q) ? Math.max(1e-6, Number(task.q)) : 1;
    const r = Number.isFinite(task.r) ? Math.max(1e-6, Number(task.r)) : 1;
    const qf = Number.isFinite(task.qf) ? Math.max(0, Number(task.qf)) : 1;
    const horizon = Number.isFinite(task.horizon)
        ? Math.max(1, Math.min(12, Math.floor(Number(task.horizon))))
        : 4;
    const initial = Number.isFinite(task.initial) ? Number(task.initial) : 1;

    const lqr: Lqr = {
        P: new Array<number>(horizon + 1).fill(0),
        K: new Array<number>(horizon).fill(0),
        x: new Array<number>(horizon + 1).fill(0),
        u: new Array<number>(horizon).fill(0),
        stage: new Array<number>(horizon).fill(0),
        backwardDone: horizon,
        forwardDone: 0,
        total: 0,
    };
    (lqr.x as number[])[0] = initial;
    (lqr.P as number[])[horizon] = qf;

    let step = 0;
    const snap = (
        description: string,
        line: number,
        active: [number, number] | null,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: buildCells(lqr, active),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            horizon,
            a,
            b,
            q,
            r,
            qf,
            rows: ROWS.length,
            cols: horizon + 1,
            costToGo: [...lqr.P],
            gains: [...lqr.K],
            states: [...lqr.x],
            controls: [...lqr.u],
            totalCost: lqr.total,
            ...extra,
        },
    });

    yield snap(`Terminal cost-to-go P[${horizon}] is the final penalty ${qf}.`, 0, [0, horizon]);
    step += 1;

    for (let t = horizon - 1; t >= 0; t -= 1) {
        yield snap(`Stage ${t}: solve the Bellman equation backward.`, 1, [0, t]);
        step += 1;
        const next = lqr.P[t + 1] ?? 0;
        const denominator = r + b * b * next;
        const gain = (b * next * a) / denominator;
        (lqr.K as number[])[t] = gain;
        yield snap(
            `Optimal gain K[${t}] = (b P[${t + 1}] a) / (r + b^2 P[${t + 1}]) = ${gain.toFixed(4)}.`,
            2,
            [1, t],
        );
        step += 1;
        const cost = q + a * a * next - (a * next * b) ** 2 / denominator;
        (lqr.P as number[])[t] = cost;
        yield snap(
            `Riccati update: P[${t}] = q + a^2 P[${t + 1}] - (a P[${t + 1}] b)^2 / (r + b^2 P[${t + 1}]) = ${cost.toFixed(4)}.`,
            3,
            [0, t],
        );
        step += 1;
        lqr.backwardDone = t;
        yield snap(`Store P[${t}] and K[${t}] for the forward pass.`, 4, [0, t]);
        step += 1;
    }

    for (let t = 0; t < horizon; t += 1) {
        const control = -(lqr.K[t] ?? 0) * (lqr.x[t] ?? 0);
        (lqr.u as number[])[t] = control;
        yield snap(
            `Apply the stored gain: u[${t}] = -K[${t}] x[${t}] = ${control.toFixed(4)}.`,
            5,
            [3, t],
        );
        step += 1;
        const state = lqr.x[t] ?? 0;
        const stageCost = q * state * state + r * control * control;
        (lqr.stage as number[])[t] = stageCost;
        lqr.total += stageCost;
        (lqr.x as number[])[t + 1] = a * state + b * control;
        lqr.forwardDone = t + 1;
        yield snap(
            `Stage cost ${stageCost.toFixed(4)}; next state ${(lqr.x[t + 1] ?? 0).toFixed(4)}.`,
            6,
            [2, t + 1],
        );
        step += 1;
    }

    const finalPenalty = qf * (lqr.x[horizon] ?? 0) ** 2;
    lqr.total += finalPenalty;
    yield snap(
        `Total cost ${lqr.total.toFixed(4)} including final penalty ${finalPenalty.toFixed(4)}; final state ${(lqr.x[horizon] ?? 0).toFixed(4)}.`,
        7,
        [2, horizon],
        { finalPenalty, totalIncludingFinal: lqr.total },
    );
}

const module: AlgorithmModule = {
    id: "lqr-riccati-dp",
    name: "Linear-Quadratic Regulator (Riccati DP)",
    category: "dynamic-programming",
    complexity: { time: "O(T)", space: "O(T)" },
    defaultInput: { a: 1, b: 1, q: 1, r: 1, qf: 1, horizon: 4, initial: 1 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the terminal cost-to-go P[T] with the final-state penalty",
        "for each stage from T-1 down to 0",
        "compute the optimal feedback gain K[t]",
        "update the cost-to-go with the Riccati recursion",
        "store the gain and cost-to-go for the stage",
        "simulate forward from the initial state using each stored gain",
        "accumulate the stage cost and propagate the state",
        "done: report the total cost and the final state",
    ],
    education: {
        intuition:
            "For a linear system with quadratic cost, the best future cost from any state is itself quadratic, P x^2. If that is true one stage later, then choosing u to minimize q x^2 + r u^2 + P (a x + b u)^2 gives a new quadratic whose coefficient is the Riccati update and whose optimizer is a linear gain. Backward induction therefore reduces an infinite set of control choices to one gain per stage.",
        invariants: [
            "P[t] is nonnegative whenever q, r, and qf are nonnegative.",
            "K[t] is the minimizer of the one-step Bellman expression at stage t.",
            "With u[t] = -K[t] x[t], the simulated trajectory is the unique optimal one from the given initial state.",
        ],
        correctness:
            "Assume the cost-to-go at t+1 is P[t+1] x^2. The stage objective is q x^2 + r u^2 + P[t+1] (a x + b u)^2, a convex quadratic in u because r + b^2 P[t+1] is positive. Completing the square gives the minimizer u = -K[t] x and the minimized value P[t] x^2 with the Riccati coefficients. By induction from the terminal penalty the value function is exact at every stage, so the forward simulation applies the truly optimal control.",
        complexityRationale:
            "Each of the T backward stages does constant work, and the forward pass does constant work per stage, for O(T) time. The P, K, state, and control arrays each hold O(T) numbers.",
        uses: [
            "Trajectory tracking for drones, robots, and vehicles",
            "Model-predictive control with a short receding horizon",
            "Teaching the Bellman equation on a continuous state space",
        ],
        references: [
            "Kalman, Contributions to the Theory of Optimal Control, 1960",
            "Bertsekas, Dynamic Programming and Optimal Control, Volume 1",
            "Anderson and Moore, Optimal Control: Linear Quadratic Methods",
        ],
        workedExample:
            "With a = b = q = r = qf = 1 and horizon 4, the terminal P is 1. One stage earlier P becomes 1 + 1 - 1/2 = 1.5 with gain 0.5. Starting from x = 1, the first control is -0.5, the next state is 0.5, and the cost accumulates while the state is driven toward zero.",
    },
};

export default module;
