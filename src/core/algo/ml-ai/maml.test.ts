/**
 * maml.test.ts - Closed-form replay, finite-difference meta-gradient, frame
 * shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./maml";
import type { VisualFrame } from "@/types";

interface Input {
    tasks: number[];
    metaInit: number;
    innerLr: number;
    outerLr: number;
    metaSteps: number;
}

function reference(input: Input): { w: number; trajectory: number[] } {
    let w = input.metaInit;
    const trajectory = [w];
    for (let k = 0; k < input.metaSteps; k += 1) {
        const adapted = input.tasks.map((t) => w - input.innerLr * 2 * (w - t));
        const grads = input.tasks.map((t, i) => 2 * (adapted[i]! - t) * (1 - 2 * input.innerLr));
        const mean = grads.reduce((sum, g) => sum + g, 0) / grads.length;
        w -= input.outerLr * mean;
        trajectory.push(w);
    }
    return { w, trajectory };
}

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBe(1 + 7 * input.metaSteps + 1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("MAML", () => {
    it("matches an independent closed-form replay", () => {
        const input = mod.defaultInput as Input;
        const frames = framesOf(input);
        checkFrames(frames, input);
        const expected = reference(input);
        for (let k = 1; k <= input.metaSteps; k += 1) {
            const updateFrame = frames[1 + (k - 1) * 7 + 6];
            expect(Number(updateFrame?.meta["w"])).toBeCloseTo(expected.trajectory[k]!, 12);
        }
        expect(Number(frames[frames.length - 1]?.meta["w"])).toBeCloseTo(expected.w, 12);
    });

    it("agrees with a finite difference of the composed task loss", () => {
        const input = mod.defaultInput as Input;
        const frames = framesOf(input);
        const gradientFrame = frames[5];
        const w = Number(gradientFrame?.meta["w"]);
        const adapted = gradientFrame?.meta["adapted"] as number[];
        const metaGrads = gradientFrame?.meta["metaGrads"] as number[];
        const h = 1e-6;
        input.tasks.forEach((t, i) => {
            const composed = (x: number) => (x - input.innerLr * 2 * (x - t) - t) ** 2;
            const numeric = (composed(w + h) - composed(w - h)) / (2 * h);
            expect(metaGrads[i]).toBeCloseTo(numeric, 5);
            expect(metaGrads[i]).toBeCloseTo(2 * (adapted[i]! - t) * (1 - 2 * input.innerLr), 12);
        });
    });

    it("is deterministic and terminates cleanly", () => {
        expect(framesOf(mod.defaultInput)).toEqual(framesOf(mod.defaultInput));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(1 + 7 * (mod.defaultInput as Input).metaSteps + 1);
        expect(generator.next().done).toBe(true);
    });
});
