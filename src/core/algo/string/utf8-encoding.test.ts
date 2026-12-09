/** Encoder round-trip check against TextEncoder, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./utf8-encoding";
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

const encoder = new TextEncoder();
const decoder = new TextDecoder();

describe("UTF-8 Encoding", () => {
    for (const text of ["A", "¢", "€", "😀", "A¢€😀", "héllo", "", "abc"]) {
        it(`encodes ${JSON.stringify(text)}`, () => {
            const frames = [...mod.run({ text })];
            const multiByte = Array.from(text).some((ch) => (ch.codePointAt(0) ?? 0) > 0x7f);
            checkFrames(frames, multiByte);
            const bytes = frames[frames.length - 1]?.meta["bytes"] as number[];
            expect(bytes).toEqual(Array.from(encoder.encode(text)));
            expect(decoder.decode(Uint8Array.from(bytes))).toBe(text);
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
