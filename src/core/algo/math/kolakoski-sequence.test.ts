import { describe, expect, it } from "vitest";
import mod from "./kolakoski-sequence";

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

function runLengths(sequence: number[]): Array<{ value: number; length: number }> {
    const runs: Array<{ value: number; length: number }> = [];
    for (const value of sequence) {
        const last = runs[runs.length - 1];
        if (last && last.value === value) last.length += 1;
        else runs.push({ value, length: 1 });
    }
    return runs;
}

describe("KolakoskiSequence", () => {
    it("produces well-formed frames in range", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates", () => {
        let count = 0;
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame).toBeDefined();
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("matches the known prefix and is its own run-length encoding", () => {
        const list = frames({ n: 40 });
        const sequence = list[list.length - 1]?.meta.terms as number[];
        expect(sequence.slice(0, 10)).toEqual([1, 2, 2, 1, 1, 2, 1, 2, 2, 1]);
        expect(sequence.every((value) => value === 1 || value === 2)).toBe(true);

        const runs = runLengths(sequence);
        runs.forEach((run, index) => {
            expect(run.value).toBe(index % 2 === 0 ? 1 : 2);
            // The final run may be cut off by the requested length.
            if (index < runs.length - 1) expect(run.length).toBe(sequence[index]);
        });
    });
});
