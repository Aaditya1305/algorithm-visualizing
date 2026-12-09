/**
 * path-oram.test.ts - Plain-model cross-check, block-conservation invariant,
 * access-pattern independence, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./path-oram";
import type { VisualFrame } from "@/types";

interface OramOp {
    block: number;
    write?: number;
}

interface Input {
    blocks: number;
    ops: OramOp[];
    seed: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

/** Independent plain array that the ORAM must reproduce for the client. */
function plainModel(blockCount: number, ops: OramOp[]): number[] {
    const data = Array.from({ length: blockCount }, (_, block) => block * 10);
    for (const op of ops) {
        if (typeof op.write === "number") data[op.block] = op.write;
    }
    return data;
}

describe("Path ORAM", () => {
    const input = mod.defaultInput as Input;

    it("reproduces the plain client model", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        expect(final["data"]).toEqual(plainModel(input.blocks, input.ops));
    });

    it("keeps every block in exactly one place after each step", () => {
        const frames = [...mod.run(input)];
        for (const frame of frames) {
            const buckets = frame.meta["buckets"] as number[][];
            const stash = frame.meta["stash"] as number[];
            const counts = new Map<number, number>();
            for (const bucket of buckets) {
                for (const block of bucket) counts.set(block, (counts.get(block) ?? 0) + 1);
            }
            for (const block of stash) counts.set(block, (counts.get(block) ?? 0) + 1);
            for (let block = 0; block < input.blocks; block += 1) {
                expect(counts.get(block) ?? 0).toBe(1);
            }
            expect([...counts.values()].every((count) => count === 1)).toBe(true);
        }
    });

    it("touches the same random leaf sequence regardless of the blocks accessed", () => {
        const first: Input = { ...input, ops: input.ops };
        const second: Input = {
            ...input,
            ops: input.ops.map((op, index) => ({ block: (op.block + 3 + index) % input.blocks })),
        };
        const leaves = (run: Input): number[] =>
            [...mod.run(run)]
                .filter((frame) => frame.meta["phase"] === "relocate")
                .map((frame) => Number(frame.meta["leaf"]));
        expect(leaves(second)).toEqual(leaves(first));
    });

    it("bounds the stash and stays deterministic", () => {
        const first = [...mod.run(input)];
        const second = [...mod.run(input)];
        const final = first[first.length - 1]!.meta;
        expect(Number(final["maxStash"])).toBeLessThanOrEqual(input.blocks);
        expect(second[second.length - 1]!.meta).toEqual(final);
        expect(second.map((frame) => frame.description)).toEqual(first.map((frame) => frame.description));
    });

    it("references every pseudocode line and terminates", () => {
        const frames = [...mod.run(input)];
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
    });
});
