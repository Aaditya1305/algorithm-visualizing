/** Window-minimum guarantee, ordering, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./winnowing-fingerprint";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function hashGram(text: string, start: number, k: number): number {
    let hash = 0;
    for (let offset = 0; offset < k; offset += 1) {
        hash = (Math.imul(hash, 31) + text.charCodeAt(start + offset)) >>> 0;
    }
    return hash;
}

describe("Winnowing Fingerprint", () => {
    const cases = [
        { text: "the quick brown fox jumps over the lazy dog", k: 5, w: 4 },
        { text: "abcabcabcabc", k: 3, w: 2 },
        { text: "mississippi", k: 4, w: 5 },
    ];

    for (const input of cases) {
        it(`selects window minima for ${JSON.stringify(input.text)}`, () => {
            const frames = [...mod.run(input)];
            const k = Math.max(1, Math.min(input.text.length, input.k));
            const hashes: number[] = [];
            for (let start = 0; start + k <= input.text.length; start += 1) hashes.push(hashGram(input.text, start, k));
            const w = Math.max(1, Math.min(Math.max(1, hashes.length), input.w));
            checkFrames(frames, hashes.length >= w && hashes.length > 0);

            const final = frames[frames.length - 1];
            const positions = final?.meta["positions"] as number[];
            expect(Number(final?.meta["count"])).toBe(positions.length);
            for (let i = 1; i < positions.length; i += 1) {
                expect(positions[i] as number).toBeGreaterThan(positions[i - 1] as number);
            }
            const values = new Set(positions.map((position) => hashes[position]));
            for (let start = 0; start + w <= hashes.length; start += 1) {
                let min = Number.POSITIVE_INFINITY;
                for (let index = start; index < start + w; index += 1) min = Math.min(min, hashes[index] as number);
                expect(values.has(min)).toBe(true);
            }
        });
    }

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
