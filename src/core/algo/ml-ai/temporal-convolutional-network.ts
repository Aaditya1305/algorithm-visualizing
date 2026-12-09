/**
 * temporal-convolutional-network.ts - Causal Dilated Convolution Stack
 *
 * A temporal convolutional network stacks causal convolutions whose dilation
 * doubles each layer. Causal means output t only sees inputs up to t, and the
 * growing dilation makes the receptive field expand exponentially without
 * losing resolution. Residual connections let each layer refine the signal.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_WEIGHTS: number[][] = [
    [0.8, -0.6],
    [0.6, 0.4],
    [0.5, -0.3],
];

function cleanSequence(value: unknown): number[] {
    if (!Array.isArray(value) || value.length === 0) {
        return [1, 3, 2, 0, -1, 2, 1, 4];
    }
    return value.map((v) => Number(v) || 0).slice(0, 16);
}

function makeBars(sequence: number[], active: number, receptive: Set<number>, done: boolean): VisualEntity[] {
    return sequence.map((value, index) => {
        let state: EntityState = "idle";
        if (done) state = "sorted";
        else if (index === active) state = "active";
        else if (receptive.has(index)) state = "comparing";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: value.toFixed(2),
            value,
            state,
            x: index,
            y: 0,
            width: 0,
            height: Math.abs(value) * 12 + 6,
            metadata: { index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sequence?: number[]; layers?: number; weights?: number[][] } | null) ?? {};
    let sequence = cleanSequence(task.sequence);
    const layers = Math.min(5, Math.max(1, Math.floor(Number(task.layers ?? 3)) || 3));
    const n = sequence.length;
    let step = 0;

    const emit = (
        display: number[],
        active: number,
        receptive: Set<number>,
        line: number,
        phase: string,
        description: string,
        extra: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(display, active, receptive, phase === "layer-done" || phase === "done"),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                n,
                sequence: [...sequence],
                display: [...display],
                layer: 0,
                dilation: 1,
                position: active,
                taps: [],
                convolution: 0,
                residual: 0,
                weights: [],
                phase,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(sequence, -1, new Set(), 0, "init", `Initialize a length ${n} sequence and dilations 1, 2, 4, and so on.`, {});

    for (let layer = 0; layer < layers; layer += 1) {
        const dilation = 2 ** layer;
        const weights = (task.weights?.[layer] ?? DEFAULT_WEIGHTS[layer] ?? DEFAULT_WEIGHTS[0] ?? [1, 0]).slice(0, 2);
        yield emit(sequence, -1, new Set(), 1, "layer-start", `Layer ${layer + 1} uses dilation ${dilation} and taps [${weights.map((w) => w.toFixed(2)).join(", ")}].`, { layer: layer + 1, dilation, weights: [...weights] });
        yield emit(sequence, -1, new Set(), 2, "positions", `Sweep all ${n} output positions left to right.`, { layer: layer + 1, dilation, weights: [...weights] });

        const next = [...sequence];
        for (let t = 0; t < n; t += 1) {
            const indices: number[] = [];
            for (let k = 0; k < weights.length; k += 1) {
                const index = t - k * dilation;
                if (index >= 0) indices.push(index);
            }
            const receptive = new Set(indices);
            const taps = indices.map((index) => sequence[index] ?? 0);
            yield emit(sequence, t, receptive, 3, "gather", `Position ${t}: gather ${taps.length} tap(s) from indices [${indices.join(", ")}], zero outside the sequence.`, { layer: layer + 1, dilation, weights: [...weights], taps });

            let convolution = 0;
            for (let k = 0; k < weights.length; k += 1) {
                const index = t - k * dilation;
                if (index >= 0) convolution += (weights[k] ?? 0) * (sequence[index] ?? 0);
            }
            yield emit(sequence, t, receptive, 4, "convolve", `Position ${t}: weighted taps sum to ${convolution.toFixed(4)}.`, { layer: layer + 1, dilation, weights: [...weights], taps, convolution });

            const residual = (sequence[t] ?? 0) + convolution;
            next[t] = residual;
            const partial = next.map((v, i) => (i <= t ? v : sequence[i] ?? 0));
            yield emit(partial, t, receptive, 5, "residual", `Position ${t}: add the residual input to get ${residual.toFixed(4)}.`, { layer: layer + 1, dilation, weights: [...weights], taps, convolution, residual });
        }
        sequence = next;
        yield emit(sequence, -1, new Set(), 6, "layer-done", `Layer ${layer + 1} complete; the sequence now has an expanded receptive field.`, { layer: layer + 1, dilation, weights: [...weights] });
    }

    yield emit(sequence, -1, new Set(), 7, "done", `Done: ${layers} causal layer(s) produced the final sequence.`, { layer: layers });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A convolutional filter slides along a sequence, but a plain convolution of width two only sees neighbors. Dilating the filter by d lets it skip ahead, so stacking layers with dilations 1, 2, 4, and so on grows the receptive field exponentially. Keeping the convolution causal, meaning it only looks backward, makes the network usable for forecasting and language.",
        invariants: [
            "Output position t depends only on input positions at most t.",
            "The receptive field of layer l covers at most 2^l positions per tap.",
            "Every residual output equals the input plus the convolution value.",
        ],
        correctness:
            "For each position the tap indices are t minus k times d for nonnegative indices, so no future value is ever read. The convolution is exactly the weighted sum of those taps, and the residual adds the original value back. By induction over layers, each output is a fixed function of the prefix ending at that position.",
        complexityRationale:
            "Each layer visits n positions and each position reads at most K taps, so one layer is O(n * K). With L layers the total is O(L * n * K) time, and O(n) space holds the current and next sequences.",
        uses: [
            "Autoregressive forecasting with long histories",
            "Efficient sequence models that avoid recurrence",
            "Speech and audio models that need a wide causal context",
        ],
        references: [
            "Oord et al., WaveNet: A Generative Model for Raw Audio, 2016",
            "Bai, Kolter and Koltun, An Empirical Evaluation of Generic Convolutional and Recurrent Networks for Sequence Modeling, 2018",
        ],
        workedExample:
            "With sequence 1, 3, 2 and weights 0.8, -0.6 at dilation one, position two sees taps 2 and 3, so the convolution is 0.8 times 2 minus 0.6 times 3 equals -0.2, and the residual output is 2 minus 0.2 equals 1.8.",
    },
    id: "temporal-convolutional-network",
    name: "Temporal Convolutional Network",
    category: "ml-ai",
    complexity: { time: "O(L * n * K)", space: "O(n)" },
    defaultInput: {
        sequence: [1, 3, 2, 0, -1, 2, 1, 4],
        layers: 3,
        weights: DEFAULT_WEIGHTS,
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the input sequence and the dilation schedule",
        "for each layer with dilation d",
        "for each output position t",
        "gather the taps at t, t minus d, and so on, using zero outside",
        "accumulate the weighted taps into the convolution value",
        "add the residual input to form the output",
        "replace the sequence with the layer output",
        "done: report the final sequence",
    ],
};

export default module;
