/**
 * mean-teacher.test.ts - Independent replay, EMA invariant, frame shape,
 * determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./mean-teacher";
import type { VisualFrame } from "@/types";

interface Input {
    studentWeight: number;
    teacherWeight: number;
    emaDecay: number;
    learningRate: number;
    consistencyWeight: number;
    xWeak: number;
    xStrong: number;
    label: number;
    steps: number;
}

function sigmoid(z: number): number {
    return 1 / (1 + Math.exp(-z));
}

function reference(input: Input): { wS: number; wT: number } {
    let wS = input.studentWeight;
    let wT = input.teacherWeight;
    for (let s = 0; s < input.steps; s += 1) {
        const pWeak = sigmoid(wS * input.xWeak);
        const pT = sigmoid(wT * input.xStrong);
        const pS = sigmoid(wS * input.xStrong);
        const grad =
            (pWeak - input.label) * input.xWeak +
            input.consistencyWeight * 2 * (pS - pT) * pS * (1 - pS) * input.xStrong;
        wS -= input.learningRate * grad;
        wT = input.emaDecay * wT + (1 - input.emaDecay) * wS;
    }
    return { wS, wT };
}

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], steps: number): void {
    expect(frames.length).toBe(1 + 8 * steps + 1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(4);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("MeanTeacher", () => {
    it("matches an independent replay of the updates", () => {
        const input = mod.defaultInput as Input;
        const frames = framesOf(input);
        checkFrames(frames, input.steps);
        const expected = reference(input);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["wS"])).toBeCloseTo(expected.wS, 12);
        expect(Number(final?.["wT"])).toBeCloseTo(expected.wT, 12);
    });

    it("updates the teacher as an EMA of the student", () => {
        const input = mod.defaultInput as Input;
        const frames = framesOf(input);
        const studentAfterStep = Number(frames[7]?.meta["wS"]);
        const teacherAfterStep = Number(frames[8]?.meta["wT"]);
        expect(teacherAfterStep).toBeCloseTo(
            input.emaDecay * input.teacherWeight + (1 - input.emaDecay) * studentAfterStep,
            12,
        );
    });

    it("keeps the consistency loss non-negative", () => {
        const frames = framesOf(mod.defaultInput);
        for (const frame of frames) {
            const value = frame.meta["consLoss"];
            if (typeof value === "number") expect(value).toBeGreaterThanOrEqual(0);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        expect(framesOf(mod.defaultInput)).toEqual(framesOf(mod.defaultInput));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(1 + 8 * (mod.defaultInput as Input).steps + 1);
        expect(generator.next().done).toBe(true);
    });
});
