/**
 * grundys-game.test.ts - Brute-force game solver, mex property, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./grundys-game";
import type { VisualFrame } from "@/types";

/** Independent reference: exhaustive win/loss search over multisets of heaps. */
function bruteForceWin(heaps: number[], memo: Map<string, boolean>): boolean {
    const key = [...heaps].sort((a, b) => a - b).join(",");
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    const n = heaps.length;
    for (let h = 0; h < n; h += 1) {
        const heap = heaps[h]!;
        for (let i = 1; i <= Math.floor((heap - 1) / 2); i += 1) {
            const j = heap - i;
            if (i === j) continue;
            const next = [...heaps];
            next.splice(h, 1, i, j);
            if (!bruteForceWin(next, memo)) {
                memo.set(key, true);
                return true;
            }
        }
    }
    memo.set(key, false);
    return false;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("GrundysGame", () => {
    it("agrees with an exhaustive solver on win versus loss", () => {
        const memo = new Map<string, boolean>();
        for (let heap = 1; heap <= 16; heap += 1) {
            const frames = [...mod.run({ heap })];
            checkFrames(frames);
            const final = frames.at(-1)!;
            const table = final.meta["table"] as number[];
            const winning = bruteForceWin([heap], memo);
            expect(table[heap]! !== 0).toBe(winning);
        }
    });

    it("produces a genuine mex: all smaller values reached, mex not reached", () => {
        const frames = [...mod.run({ heap: 12 })];
        const final = frames.find((f) => f.codeLineNumber === 2)!;
        const mex = Number(final.meta["mex"]);
        const reachable = final.meta["reachable"] as number[];
        expect(reachable).not.toContain(mex);
        for (let v = 0; v < mex; v += 1) expect(reachable).toContain(v);
    });

    it("references every pseudocode line at the default input", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) {
            expect(used.has(i)).toBe(true);
        }
    });

    it("is deterministic", () => {
        expect([...mod.run({ heap: 10 })]).toEqual([...mod.run({ heap: 10 })]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
