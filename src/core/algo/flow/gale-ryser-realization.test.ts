import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./gale-ryser-realization";

interface Task {
    rowSums: number[];
    colSums: number[];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: enumerate every 0-1 matrix with small dimensions. */
function oracle(task: Task): boolean {
    const m = task.rowSums.length;
    const n = task.colSums.length;
    const total = m * n;
    if (total > 16) return false;
    for (let mask = 0; mask < 1 << total; mask += 1) {
        const rows = Array<number>(m).fill(0);
        const cols = Array<number>(n).fill(0);
        let ok = true;
        for (let r = 0; r < m && ok; r += 1) {
            for (let c = 0; c < n; c += 1) {
                if ((mask >> (r * n + c)) & 1) {
                    rows[r] = (rows[r] ?? 0) + 1;
                    cols[c] = (cols[c] ?? 0) + 1;
                }
            }
            if ((rows[r] ?? 0) > (task.rowSums[r] ?? 0)) ok = false;
        }
        if (!ok) continue;
        if (
            rows.every((x, i) => x === task.rowSums[i]) &&
            cols.every((x, i) => x === task.colSums[i])
        ) {
            return true;
        }
    }
    return false;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("matrix");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
    });
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("Gale-Ryser Matrix Realization", () => {
    it("realizes the default margins", () => {
        const task = mod.defaultInput as Task;
        const frames = collect(task);
        checkFrames(frames);
        const last = frames[frames.length - 1];
        expect(last?.meta["realizable"]).toBe(true);
        const matrix = last?.meta["matrix"] as number[][];
        expect(matrix.map((row) => row.reduce((s, x) => s + x, 0))).toEqual(task.rowSums);
        for (let c = 0; c < task.colSums.length; c += 1) {
            expect(matrix.reduce((s, row) => s + (row[c] ?? 0), 0)).toBe(task.colSums[c]);
        }
    });

    it("agrees with brute force on random small margins", () => {
        const rand = seeded(31);
        for (let trial = 0; trial < 40; trial += 1) {
            const m = 1 + (trial % 3);
            const n = 1 + ((trial * 7) % 3);
            const rowSums = Array.from({ length: m }, () => Math.floor(rand() * (n + 1)));
            const colSums = Array.from({ length: n }, () => Math.floor(rand() * (m + 1)));
            const task: Task = { rowSums, colSums };
            const frames = collect(task);
            checkFrames(frames);
            const expected = oracle(task);
            expect(frames[frames.length - 1]?.meta["realizable"]).toBe(expected);
            if (expected) {
                const matrix = frames[frames.length - 1]?.meta["matrix"] as number[][];
                expect(matrix.map((row) => row.reduce((s, x) => s + x, 0))).toEqual(rowSums);
                for (let c = 0; c < n; c += 1) {
                    expect(matrix.reduce((s, row) => s + (row[c] ?? 0), 0)).toBe(colSums[c]);
                }
            }
        }
    });

    it("rejects unequal totals", () => {
        const frames = collect({ rowSums: [2, 0], colSums: [1, 0] });
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["realizable"]).toBe(false);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify(collect(mod.defaultInput));
        const second = JSON.stringify(collect(mod.defaultInput));
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
