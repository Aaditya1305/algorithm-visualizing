/** Known pi digits, digit range, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./bbp-pi-hex-digits";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        frame.entities.forEach((e) => expect(e.id).toBeTruthy());
    });
}

describe("BbpPiHexDigits", () => {
    it("extracts the known leading hexadecimal digits of pi", () => {
        const frames = [...mod.run({ position: 0, count: 12 })];
        checkFrames(frames);
        expect(frames.at(-1)!.meta["digits"]).toBe("243F6A8885A3");
    });

    it("agrees with the known digits when starting at an offset", () => {
        const known = "243F6A8885A308D3";
        for (let position = 0; position <= 8; position += 1) {
            const last = [...mod.run({ position, count: 4 })].at(-1)!;
            expect(last.meta["digits"]).toBe(known.slice(position, position + 4));
        }
    });

    it("emits only hexadecimal digits", () => {
        for (const frame of mod.run({ position: 3, count: 10 })) {
            for (const entity of frame.entities) expect(entity.label).toMatch(/^[0-9A-F]$/);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        [...generator];
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const a = [...mod.run({ position: 2, count: 6 })].map((f) => f.meta["digits"]);
        const b = [...mod.run({ position: 2, count: 6 })].map((f) => f.meta["digits"]);
        expect(a).toEqual(b);
    });
});
