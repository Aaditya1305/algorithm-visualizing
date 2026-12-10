/**
 * meta-analysis-random-effects.test.ts - Independent DerSimonian-Laird replay.
 */

import { describe, expect, it } from "vitest";
import mod from "./meta-analysis-random-effects";
import type { VisualFrame } from "@/types";

interface Study {
    effect: number;
    variance: number;
}

function reference(studies: Study[]) {
    const k = studies.length;
    const weights = studies.map((study) => 1 / study.variance);
    const sumW = weights.reduce((a, b) => a + b, 0);
    const sumWY = studies.reduce((acc, study, index) => acc + (weights[index] ?? 0) * study.effect, 0);
    const fixed = sumWY / sumW;
    const Q = studies.reduce((acc, study, index) => acc + (weights[index] ?? 0) * Math.pow(study.effect - fixed, 2), 0);
    const C = sumW - weights.reduce((acc, weight) => acc + weight * weight, 0) / sumW;
    const tau2 = C > 0 ? Math.max(0, (Q - (k - 1)) / C) : 0;
    const star = studies.map((study) => 1 / (study.variance + tau2));
    const sumStar = star.reduce((a, b) => a + b, 0);
    const pooled = studies.reduce((acc, study, index) => acc + (star[index] ?? 0) * study.effect, 0) / sumStar;
    const se = 1 / Math.sqrt(sumStar);
    return {
        k,
        Q,
        tau2,
        fixed,
        pooled,
        se,
        ciLow: pooled - 1.96 * se,
        ciHigh: pooled + 1.96 * se,
        I2: Q > 0 ? Math.max(0, (Q - (k - 1)) / Q) : 0,
        star,
    };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Random-Effects Meta-Analysis", () => {
    it("matches an independent DerSimonian-Laird computation", () => {
        const studies = (mod.defaultInput as { studies: Study[] }).studies;
        const frames = [...mod.run({ studies })];
        checkFrames(frames);
        const expected = reference(studies);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["Q"])).toBeCloseTo(expected.Q, 10);
        expect(Number(final?.["tau2"])).toBeCloseTo(expected.tau2, 10);
        expect(Number(final?.["I2"])).toBeCloseTo(expected.I2, 10);
        expect(Number(final?.["pooled"])).toBeCloseTo(expected.pooled, 10);
        expect(Number(final?.["se"])).toBeCloseTo(expected.se, 10);
        expect(Number(final?.["ciLow"])).toBeCloseTo(expected.ciLow, 10);
        expect(Number(final?.["ciHigh"])).toBeCloseTo(expected.ciHigh, 10);
    });

    it("satisfies the defining reweighted heterogeneity identity", () => {
        const studies: Study[] = [
            { effect: 0.1, variance: 0.02 },
            { effect: 0.9, variance: 0.03 },
            { effect: 0.4, variance: 0.02 },
            { effect: 0.7, variance: 0.04 },
        ];
        const frames = [...mod.run({ studies })];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const tau2 = Number(final?.["tau2"]);
        const pooled = Number(final?.["pooled"]);
        const se = Number(final?.["se"]);
        expect(tau2).toBeGreaterThan(0);
        const star = studies.map((study) => 1 / (study.variance + tau2));
        const totalWeight = star.reduce((a, b) => a + b, 0);
        const weighted =
            studies.reduce((acc, study, index) => acc + (star[index] ?? 0) * study.effect, 0) / totalWeight;
        expect(pooled).toBeCloseTo(weighted, 10);
        expect(se).toBeCloseTo(1 / Math.sqrt(totalWeight), 10);
        const fixedSe = 1 / Math.sqrt(studies.reduce((acc, study) => acc + 1 / study.variance, 0));
        expect(se).toBeGreaterThan(fixedSe);
        const effects = studies.map((study) => study.effect);
        expect(pooled).toBeGreaterThanOrEqual(Math.min(...effects));
        expect(pooled).toBeLessThanOrEqual(Math.max(...effects));
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
