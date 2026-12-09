/** dining-cryptographers.test.ts - Parity property, symmetry, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod from "./dining-cryptographers";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(n * (n + 1));
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Dining Cryptographers", () => {
    it("reveals only the parity of the number of speakers", () => {
        const n = 4;
        for (let mask = 0; mask < 1 << n; mask += 1) {
            const payers = Array.from({ length: n }, (_, i) => i).filter((i) => (mask & (1 << i)) !== 0);
            const frames = [...mod.run({ participants: n, payers })];
            checkFrames(frames, n);
            const final = frames.at(-1)!;
            expect(final.meta["global"]).toBe(payers.length % 2);
            expect(final.meta["someoneSpoke"]).toBe(payers.length % 2 === 1);
        }
    });

    it("shares a symmetric secret for every pair", () => {
        const n = 5;
        const frames = [...mod.run({ participants: n, payers: [1] })];
        const grid = frames[0]!;
        const at = (r: number, c: number) => grid.entities.find((e) => e.metadata["row"] === r && e.metadata["col"] === c)!;
        for (let r = 0; r < n; r += 1) {
            for (let c = 0; c < n; c += 1) {
                if (r === c) continue;
                expect(at(r, c).value).toBe(at(c, r).value);
            }
        }
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => f.description);
        const b = [...mod.run(mod.defaultInput)].map((f) => f.description);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
