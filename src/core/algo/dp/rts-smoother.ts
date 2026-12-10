/**
 * rts-smoother.ts - Rauch-Tung-Striebel Smoothing for a Random-Walk Model.
 *
 * A noisy sensor watches a scalar state that drifts by Gaussian noise. The
 * Kalman filter produces the best estimate from past data alone; the RTS
 * smoother then runs backward and revises every estimate using all later
 * observations. The result is the exact posterior mean and variance for this
 * linear Gaussian model.
 *
 * Time O(T), space O(T).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    observations?: number[];
    initialMean?: number;
    initialVariance?: number;
    processVariance?: number;
    measurementVariance?: number;
}

interface Tracker {
    obs: number[];
    predictedMean: number[];
    predictedVar: number[];
    filteredMean: number[];
    filteredVar: number[];
    smoothedMean: number[];
    smoothedVar: number[];
    forwardDone: number;
    backwardDone: number;
}

const ROWS = ["observation", "predicted mean", "filtered mean", "smoothed mean", "smoothed var"];

function buildCells(tracker: Tracker, active: [number, number] | null): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const n = tracker.obs.length;
    for (let row = 0; row < ROWS.length; row += 1) {
        for (let col = 0; col < n; col += 1) {
            let value = 0;
            let known = false;
            if (row === 0) {
                value = tracker.obs[col] ?? 0;
                known = true;
            } else if (row === 1 && col <= tracker.forwardDone) {
                value = tracker.predictedMean[col] ?? 0;
                known = true;
            } else if (row === 2 && col < tracker.forwardDone) {
                value = tracker.filteredMean[col] ?? 0;
                known = true;
            } else if (row === 3 && col >= tracker.backwardDone && tracker.backwardDone < n) {
                value = tracker.smoothedMean[col] ?? 0;
                known = true;
            } else if (row === 4 && col >= tracker.backwardDone && tracker.backwardDone < n) {
                value = tracker.smoothedVar[col] ?? 0;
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
    const obs = [...(task.observations ?? [1, 2, 3, 2, 1])].map((z) => Number(z));
    const initialMean = Number.isFinite(task.initialMean) ? Number(task.initialMean) : 0;
    const initialVariance = Number.isFinite(task.initialVariance)
        ? Math.max(1e-6, Number(task.initialVariance))
        : 1;
    const processVariance = Number.isFinite(task.processVariance)
        ? Math.max(1e-6, Number(task.processVariance))
        : 0.5;
    const measurementVariance = Number.isFinite(task.measurementVariance)
        ? Math.max(1e-6, Number(task.measurementVariance))
        : 1;
    const n = obs.length;
    if (n === 0) {
        yield {
            stepNumber: 0,
            entities: [],
            edges: [],
            description: "No observations: there is nothing to filter or smooth.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { observations: [], filtered: [], smoothed: [], rows: ROWS.length, cols: 0 },
        };
        return;
    }

    const tracker: Tracker = {
        obs,
        predictedMean: new Array<number>(n).fill(0),
        predictedVar: new Array<number>(n).fill(0),
        filteredMean: new Array<number>(n).fill(0),
        filteredVar: new Array<number>(n).fill(0),
        smoothedMean: new Array<number>(n).fill(0),
        smoothedVar: new Array<number>(n).fill(0),
        forwardDone: 0,
        backwardDone: n,
    };

    let step = 0;
    const snap = (
        description: string,
        line: number,
        active: [number, number] | null,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: buildCells(tracker, active),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            observations: [...obs],
            processVariance,
            measurementVariance,
            filtered: [...tracker.filteredMean],
            smoothed: [...tracker.smoothedMean],
            rows: ROWS.length,
            cols: n,
            ...extra,
        },
    });

    yield snap(
        `Random-walk state observed ${n} times, starting from mean ${initialMean} with variance ${initialVariance}.`,
        0,
        null,
    );
    step += 1;

    let priorMean = initialMean;
    let priorVar = initialVariance;
    let logLikelihood = 0;
    for (let t = 0; t < n; t += 1) {
        if (t > 0) {
            priorMean = tracker.filteredMean[t - 1] ?? priorMean;
            priorVar = (tracker.filteredVar[t - 1] ?? priorVar) + processVariance;
        }
        (tracker.predictedMean as number[])[t] = priorMean;
        (tracker.predictedVar as number[])[t] = priorVar;
        tracker.forwardDone = t + 1;
        yield snap(
            `Predict time ${t}: mean ${priorMean.toFixed(3)}, variance ${priorVar.toFixed(3)}.`,
            1,
            [1, t],
        );
        step += 1;

        const innovation = (obs[t] ?? 0) - priorMean;
        const innovationVar = priorVar + measurementVariance;
        const gain = priorVar / innovationVar;
        logLikelihood -= 0.5 * (Math.log(2 * Math.PI * innovationVar) + (innovation * innovation) / innovationVar);
        const filteredMean = priorMean + gain * innovation;
        const filteredVar = (1 - gain) * priorVar;
        (tracker.filteredMean as number[])[t] = filteredMean;
        (tracker.filteredVar as number[])[t] = filteredVar;
        yield snap(
            `Update time ${t}: gain ${gain.toFixed(3)} moves the mean to ${filteredMean.toFixed(3)} with variance ${filteredVar.toFixed(3)}.`,
            2,
            [2, t],
        );
        step += 1;
        yield snap(`Store the filtered estimate for time ${t}.`, 3, [2, t]);
        step += 1;
    }

    (tracker.smoothedMean as number[])[n - 1] = tracker.filteredMean[n - 1] ?? 0;
    (tracker.smoothedVar as number[])[n - 1] = tracker.filteredVar[n - 1] ?? 0;
    tracker.backwardDone = n - 1;
    yield snap(
        `The last estimate needs no revision: smoothed mean ${(tracker.smoothedMean[n - 1] ?? 0).toFixed(3)}.`,
        4,
        [3, n - 1],
    );
    step += 1;

    for (let t = n - 2; t >= 0; t -= 1) {
        const smootherGain = (tracker.filteredVar[t] ?? 0) / (tracker.predictedVar[t + 1] ?? 1);
        const smoothedMean =
            (tracker.filteredMean[t] ?? 0) +
            smootherGain * ((tracker.smoothedMean[t + 1] ?? 0) - (tracker.predictedMean[t + 1] ?? 0));
        const smoothedVar =
            (tracker.filteredVar[t] ?? 0) +
            smootherGain * smootherGain * ((tracker.smoothedVar[t + 1] ?? 0) - (tracker.predictedVar[t + 1] ?? 0));
        (tracker.smoothedMean as number[])[t] = smoothedMean;
        (tracker.smoothedVar as number[])[t] = smoothedVar;
        tracker.backwardDone = t;
        yield snap(
            `Smooth time ${t}: gain ${smootherGain.toFixed(3)} revises the mean to ${smoothedMean.toFixed(3)}.`,
            5,
            [3, t],
        );
        step += 1;
    }

    yield snap(
        `Smoothed state at time zero is ${(tracker.smoothedMean[0] ?? 0).toFixed(3)} with variance ${(tracker.smoothedVar[0] ?? 0).toFixed(3)}; log-likelihood ${logLikelihood.toFixed(3)}.`,
        6,
        [3, 0],
        { logLikelihood, terminalSmoothed: tracker.smoothedMean[n - 1] ?? 0 },
    );
}

const module: AlgorithmModule = {
    id: "rts-smoother",
    name: "Rauch-Tung-Striebel Smoother",
    category: "dynamic-programming",
    complexity: { time: "O(T)", space: "O(T)" },
    defaultInput: {
        observations: [1, 2, 3, 2, 1],
        initialMean: 0,
        initialVariance: 1,
        processVariance: 0.5,
        measurementVariance: 1,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the prior mean and variance at time zero",
        "predict the next mean and variance by adding the process noise",
        "compute the Kalman gain and update the estimate with the observation",
        "store the filtered mean and variance for every time step",
        "set the final smoothed estimate equal to the final filtered estimate",
        "walk backward: compute the smoother gain and revise mean and variance",
        "done: the smoothed means use every observation, not just the past",
    ],
    education: {
        intuition:
            "Filtering answers what happened given data so far; smoothing answers what probably happened given all the data. After the forward Kalman pass, a backward pass pulls information from later observations into earlier estimates. In a linear Gaussian model the smoothed distribution is exactly Gaussian, so only its mean and variance need to be tracked.",
        invariants: [
            "predictedVar[t] equals filteredVar[t-1] plus the process variance.",
            "filteredVar[t] is never larger than predictedVar[t].",
            "After the backward pass, smoothedVar[t] is at most filteredVar[t] at every time.",
        ],
        correctness:
            "The joint distribution of the states and observations is multivariate Gaussian. Its posterior factorizes into a forward filtering pass and a backward conditioning pass, which is exactly the RTS recursion: x_t given all data equals x_t given the past plus a linear correction from the smoothed future. Because each step is a Gaussian conditional expectation, the recursion computes the exact posterior mean and variance by induction from the final time.",
        complexityRationale:
            "The forward pass touches each observation once and the backward pass touches each time step once, with constant work per step, for O(T) time. Storing predicted and filtered statistics for every time step takes O(T) space.",
        uses: [
            "Tracking a drone or robot trajectory after a flight, when the whole log is available",
            "Estimating latent economic states from noisy indicators",
            "Bridging gaps between GPS fixes in post-processing",
        ],
        references: [
            "Rauch, Tung, and Striebel, Maximum Likelihood Estimates of Linear Dynamic Systems, AIAA Journal, 1965",
            "Sarkka, Bayesian Filtering and Smoothing, Cambridge University Press",
            "Durbin and Koopman, Time Series Analysis by State Space Methods",
        ],
        workedExample:
            "With observations 1, 2, 3, 2, 1, process variance 0.5, and measurement variance 1, the filtered mean at the middle time is near 2 but pulled toward earlier values. The smoother raises the early estimates toward the later peak and lowers the final estimate, because the whole sequence suggests a rise and fall rather than independent readings.",
    },
};

export default module;
