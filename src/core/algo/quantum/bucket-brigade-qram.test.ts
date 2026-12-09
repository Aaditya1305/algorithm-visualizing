/** bucket-brigade-qram.test.ts - Address routing, datum retrieval, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./bucket-brigade-qram";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], depth: number): void {
    expect(frames.length).toBeGreaterThan(2);
    const nodes = (1 << (depth + 1)) - 1;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(nodes);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("BucketBrigadeQRAM", () => {
    const data = [10, 20, 30, 40, 50, 60, 70, 80];

    it("returns the addressed datum for every address", () => {
        for (let address = 0; address < 8; address += 1) {
            const frames = [...mod.run({ depth: 3, address, data })];
            checkFrames(frames, 3);
            const last = frames[frames.length - 1]!.meta;
            expect(last["retrieved"]).toBe(data[address]);
            const path = last["path"] as number[];
            expect(path.length).toBe(4);
            expect(path[0]).toBe(0);
            expect(path[3]).toBe(7 + address);
        }
    });

    it("routes each bit to the matching child", () => {
        for (let address = 0; address < 8; address += 1) {
            const frames = [...mod.run({ depth: 3, address, data })];
            const last = frames[frames.length - 1]!.meta;
            const path = last["path"] as number[];
            for (let level = 1; level < path.length; level += 1) {
                const parent = path[level - 1]!;
                const bit = (address >> (3 - level)) & 1;
                expect(path[level]).toBe(2 * parent + 1 + bit);
            }
        }
    });

    it("works at other depths", () => {
        for (const depth of [1, 2, 4]) {
            const size = 1 << depth;
            const values = Array.from({ length: size }, (_, i) => i * 3 + 1);
            const frames = [...mod.run({ depth, address: size - 1, data: values })];
            checkFrames(frames, depth);
            expect(frames[frames.length - 1]!.meta["retrieved"]).toBe(values[size - 1]);
        }
    });

    it("exercises every pseudocode line in the default run", () => {
        const lines = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    });

    it("is deterministic for the same input", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
