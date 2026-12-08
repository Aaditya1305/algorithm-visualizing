/**
 * self-stabilizing-ring.test.ts - Independent simulation, single-token
 * convergence, token circulation, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./self-stabilizing-ring";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const config = frame.meta["configuration"] as number[];
        expect(config.length).toBe(n);
        config.forEach((value) => {
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThan(n + 1);
        });
    });
}

/** Independent round-robin simulation of the two local rules. */
function reference(n: number, initial: number[], maxMoves: number): number[] {
    const k = n + 1;
    const x = initial.slice();
    let moves = 0;
    let cursor = 0;
    while (moves < maxMoves) {
        let applied = false;
        for (let scan = 0; scan < n && !applied; scan += 1) {
            const i = (cursor + scan) % n;
            const enabled = i === 0 ? x[0] === x[n - 1] : x[i] !== x[i - 1];
            if (!enabled) continue;
            if (i === 0) x[0] = ((x[0] as number) + 1) % k;
            else x[i] = x[i - 1] as number;
            moves += 1;
            cursor = (i + 1) % n;
            applied = true;
        }
        if (!applied) break;
    }
    return x;
}

function tokenCount(config: number[]): number {
    const n = config.length;
    return config.reduce(
        (sum, value, i) =>
            sum + (i === 0 ? (value === config[n - 1] ? 1 : 0) : value !== config[i - 1] ? 1 : 0),
        0,
    );
}

describe("Self-stabilizing token ring", () => {
    it("matches an independent simulation and converges to one token", () => {
        const cases: Array<{ processes: number; initial: number[] }> = [
            { processes: 5, initial: [1, 4, 2, 5, 3] },
            { processes: 3, initial: [2, 0, 1] },
            { processes: 4, initial: [0, 0, 0, 0] },
            { processes: 6, initial: [3, 1, 4, 1, 5, 2] },
        ];
        for (const testCase of cases) {
            const n = testCase.processes;
            const frames = [...mod.run({ ...testCase, maxMoves: 120 })];
            checkFrames(frames, n);
            const final = frames[frames.length - 1]!.meta;
            const config = final["configuration"] as number[];
            expect(config).toEqual(reference(n, testCase.initial, 120));
            expect(tokenCount(config)).toBe(1);
            expect(final["tokens"]).toBe(1);
            expect(final["stabilized"]).toBe(true);
            expect(final["maxTokens"] as number).toBeGreaterThanOrEqual(1);
        }
    });

    it("keeps exactly one token in the final stretch and circulates it", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const tail = frames.slice(-10);
        const positions = new Set<number>();
        for (const frame of tail) {
            expect(frame.meta["tokens"]).toBe(1);
            positions.add(Number(frame.meta["tokenIndex"]));
        }
        expect(positions.size).toBeGreaterThan(1);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(second).toEqual(first);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
