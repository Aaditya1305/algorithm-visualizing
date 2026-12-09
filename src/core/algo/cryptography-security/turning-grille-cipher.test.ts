/** turning-grille-cipher.test.ts - Tiling, round trip, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod, { grilleDecrypt, grilleEncrypt, holesFor } from "./turning-grille-cipher";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(16);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(4);
        expect(frame.meta["cols"]).toBe(4);
    });
}

describe("Turning grille", () => {
    it("tiles the square exactly once across the four rotations", () => {
        const seen = new Set<string>();
        for (let phase = 0; phase < 4; phase += 1) {
            const holes = holesFor(phase);
            expect(holes).toHaveLength(4);
            for (const [r, c] of holes) {
                const key = `${r},${c}`;
                expect(seen.has(key)).toBe(false);
                seen.add(key);
            }
        }
        expect(seen.size).toBe(16);
    });

    it("round-trips and preserves the letter multiset", () => {
        const cases = ["HELLO", "TURNING GRILLE", "ABCDEFGHIJKLMNOP", "A", "XZQ 123 !?"];
        for (const text of cases) {
            const normalized = [...text.toUpperCase()].filter((ch) => ch >= "A" && ch <= "Z").join("").slice(0, 16);
            const cipher = grilleEncrypt(text);
            expect(cipher).toHaveLength(16);
            expect(grilleDecrypt(cipher).slice(0, normalized.length)).toBe(normalized);
            const sorted = (value: string): string => [...value].sort().join("");
            expect(sorted(cipher)).toBe(sorted(grilleDecrypt(cipher)));
        }
    });

    it("emits well-formed frames, references every line, is deterministic, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["cipher"]).toBe(grilleEncrypt("TURNING GRILLE"));
        expect(String(final?.["plain"]).slice(0, 13)).toBe("TURNINGGRILLE");
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
        expect([...mod.run(mod.defaultInput)]).toEqual(frames);
    });
});
