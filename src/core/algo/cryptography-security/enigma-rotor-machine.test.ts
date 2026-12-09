/** enigma-rotor-machine.test.ts - Involution, fixed points, determinism, frame shape. */

import { describe, expect, it } from "vitest";
import mod, { enigmaTransform } from "./enigma-rotor-machine";
import type { VisualFrame } from "@/types";

function randomText(seed: number, length: number): string {
    let state = seed >>> 0;
    return Array.from({ length }, () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return String.fromCharCode(65 + (state % 26));
    }).join("");
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(2);
        expect(frame.meta["cols"]).toBe(9);
        expect(frame.entities.filter((entity) => entity.id.startsWith("rotor-"))).toHaveLength(3);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Enigma rotor machine", () => {
    it("is an involution for many texts and starting positions", () => {
        for (let trial = 0; trial < 60; trial += 1) {
            const text = randomText(trial + 1, 1 + (trial % 20));
            const positions = [trial % 26, (trial * 5) % 26, (trial * 11) % 26];
            const ciphertext = enigmaTransform(text, positions);
            expect(ciphertext).toHaveLength(text.length);
            expect(enigmaTransform(ciphertext, positions)).toBe(text);
            expect(enigmaTransform(text, positions)).toBe(ciphertext);
        }
    });

    it("never maps a letter to itself", () => {
        for (let offset = 0; offset < 26; offset += 1) {
            const positions = [offset % 26, (offset * 3) % 26, (offset * 7) % 26];
            for (let value = 0; value < 26; value += 1) {
                const input = String.fromCharCode(65 + value);
                const output = enigmaTransform(input, positions);
                expect(output).not.toBe(input);
            }
        }
    });

    it("emits well-formed frames, references every pseudocode line, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["roundTrip"]).toBe(true);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
    });
});
