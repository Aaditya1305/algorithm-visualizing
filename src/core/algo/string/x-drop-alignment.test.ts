/** x-drop-alignment.test.ts - Exactness with large X, pruning bound, frame shape, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./x-drop-alignment";
import type { VisualFrame } from "@/types";

function fullExtension(a: string, b: string): number {
    const n = a.length;
    const m = b.length;
    const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(Number.NEGATIVE_INFINITY));
    dp[0][0] = 0;
    for (let j = 1; j <= m; j += 1) dp[0][j] = dp[0][j - 1] - 1;
    for (let i = 1; i <= n; i += 1) dp[i][0] = dp[i - 1][0] - 1;
    let best = 0;
    for (let i = 1; i <= n; i += 1) {
        for (let j = 1; j <= m; j += 1) {
            dp[i][j] = Math.max(
                dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 1 : -1),
                dp[i - 1][j] - 1,
                dp[i][j - 1] - 1,
            );
            best = Math.max(best, dp[i][j]);
        }
    }
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const pc = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pc);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => {
            expect(entity.id).toBeTruthy();
            expect(entity.metadata["row"]).toBeDefined();
            expect(entity.metadata["col"]).toBeDefined();
        });
    });
}

describe("X-drop alignment", () => {
    const cases: Array<[string, string]> = [
        ["GATTACA", "GCATGCU"],
        ["ACGT", "ACGT"],
        ["ACGT", "TGCA"],
        ["", "ACGT"],
        ["AAAA", "AA"],
        ["AGCTAGCT", "AGCGAT"],
    ];

    for (const [a, b] of cases) {
        it(`never exceeds the full extension for ${JSON.stringify(a)} vs ${JSON.stringify(b)}`, () => {
            const frames = [...mod.run({ a, b, x: 3 })];
            checkFrames(frames);
            const best = Number(frames[frames.length - 1].meta["best"]);
            expect(best).toBeLessThanOrEqual(fullExtension(a, b));
            expect(best).toBeGreaterThanOrEqual(0);
        });

        it(`matches the full extension when X is huge for ${JSON.stringify(a)} vs ${JSON.stringify(b)}`, () => {
            const frames = [...mod.run({ a, b, x: 10000 })];
            checkFrames(frames);
            const best = Number(frames[frames.length - 1].meta["best"]);
            expect(best).toBe(fullExtension(a, b));
        });
    }

    it("references every pseudocode line on the default input", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
