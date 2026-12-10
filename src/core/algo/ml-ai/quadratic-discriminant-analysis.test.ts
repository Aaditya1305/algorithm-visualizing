/**
 * quadratic-discriminant-analysis.test.ts - Closed-form scores, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./quadratic-discriminant-analysis";
import type { VisualFrame } from "@/types";

type Point = [number, number];

interface Input {
    points: Point[];
    labels: number[];
    ridge: number;
}

function invert2x2(m: [number, number, number, number]): [number, number, number, number] {
    const det = m[0] * m[3] - m[1] * m[2];
    return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det];
}

function oracle(input: Input) {
    const labels = Array.from(new Set(input.labels)).sort((a, b) => a - b);
    const stats = labels.map((label) => {
        const members = input.points.filter((_p, i) => input.labels[i] === label);
        const n = members.length;
        const mean: Point = [
            members.reduce((s, p) => s + p[0], 0) / n,
            members.reduce((s, p) => s + p[1], 0) / n,
        ];
        let xx = 0;
        let xy = 0;
        let yy = 0;
        for (const p of members) {
            xx += (p[0] - mean[0]) ** 2;
            xy += (p[0] - mean[0]) * (p[1] - mean[1]);
            yy += (p[1] - mean[1]) ** 2;
        }
        const cov: [number, number, number, number] = [xx / n + input.ridge, xy / n, xy / n, yy / n + input.ridge];
        const inv = invert2x2(cov);
        const det = cov[0] * cov[3] - cov[1] * cov[2];
        return { label, prior: n / input.points.length, mean, cov, inv, det };
    });
    const score = (p: Point, s: (typeof stats)[number]) => {
        const dx = p[0] - s.mean[0];
        const dy = p[1] - s.mean[1];
        const quad = dx * (s.inv[0] * dx + s.inv[1] * dy) + dy * (s.inv[2] * dx + s.inv[3] * dy);
        return Math.log(s.prior) - 0.5 * Math.log(Math.abs(s.det)) - 0.5 * quad;
    };
    const predict = (p: Point) => {
        let best = 0;
        for (let c = 1; c < stats.length; c += 1) {
            if (score(p, stats[c]!) > score(p, stats[best]!)) best = c;
        }
        return stats[best]!.label;
    };
    return { stats, score, predict };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((e) => e.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["points"]).toBeTypeOf("number");
    });
    const used = new Set(frames.map((f) => f.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Quadratic Discriminant Analysis", () => {
    it("matches an independent closed-form discriminant at every query", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = oracle(input);
        const queryFrames = frames.filter((f) => Number(f.meta["query"]) >= 0 && f.meta["scores"] !== undefined);
        const scored = queryFrames.filter((f) => (f.meta["scores"] as number[]).length === expected.stats.length);
        expect(scored.length).toBeGreaterThanOrEqual(input.points.length);
        for (let q = 0; q < input.points.length; q += 1) {
            const frame = scored.find((f) => Number(f.meta["query"]) === q);
            expect(frame).toBeDefined();
            const scores = frame!.meta["scores"] as number[];
            expected.stats.forEach((s, c) => {
                expect(scores[c]).toBeCloseTo(expected.score(input.points[q]!, s), 8);
            });
            expect(frame!.meta["predicted"]).toBe(expected.predict(input.points[q]!));
        }
    });

    it("recovers the class parameters and separates two isotropic blobs", () => {
        const input: Input = {
            points: [
                [0, 0],
                [0.2, 0.1],
                [-0.1, 0.2],
                [4, 4],
                [4.2, 3.9],
                [3.8, 4.1],
            ],
            labels: [0, 0, 0, 1, 1, 1],
            ridge: 0.01,
        };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = oracle(input);
        const final = frames[frames.length - 1]!;
        expect(final.meta["accuracy"]).toBe(1);
        const means = final.meta["means"] as number[][];
        expected.stats.forEach((s, c) => {
            expect(means[c]![0]).toBeCloseTo(s.mean[0], 10);
            expect(means[c]![1]).toBeCloseTo(s.mean[1], 10);
        });
    });

    it("is deterministic and terminates cleanly", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f.meta));
        const b = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f.meta));
        expect(a).toEqual(b);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("handles a single-point class with the ridge", () => {
        const frames = [
            ...mod.run({
                points: [
                    [0, 0],
                    [1, 1],
                ],
                labels: [0, 1],
                ridge: 0.1,
            }),
        ];
        checkFrames(frames);
        expect(frames[frames.length - 1]!.meta["accuracy"]).toBe(1);
    });
});
