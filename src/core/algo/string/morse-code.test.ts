/** Morse round-trip against an independent decoder, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./morse-code";
import type { VisualFrame } from "@/types";

const DECODE: Record<string, string> = {
    ".-": "A", "-...": "B", "-.-.": "C", "-..": "D", ".": "E", "..-.": "F", "--.": "G",
    "....": "H", "..": "I", ".---": "J", "-.-": "K", ".-..": "L", "--": "M", "-.": "N",
    "---": "O", ".--.": "P", "--.-": "Q", ".-.": "R", "...": "S", "-": "T", "..-": "U",
    "...-": "V", ".--": "W", "-..-": "X", "-.--": "Y", "--..": "Z",
    "-----": "0", ".----": "1", "..---": "2", "...--": "3", "....-": "4", ".....": "5",
    "-....": "6", "--...": "7", "---..": "8", "----.": "9",
};

function decode(message: string): string {
    return message
        .split(" / ")
        .map((word) => word.split(" ").filter(Boolean).map((code) => DECODE[code] ?? "?").join(""))
        .join(" ");
}

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        const ids = new Set<string>();
        frame.entities.forEach((entity) => {
            expect(entity.id).toBeTruthy();
            expect(ids.has(entity.id)).toBe(false);
            ids.add(entity.id);
        });
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function message(input: unknown): string {
    const frames = [...mod.run(input)];
    return String(frames[frames.length - 1]?.meta["message"] ?? "");
}

describe("Morse Code", () => {
    it("encodes the known SOS distress call", () => {
        expect(message({ text: "SOS" })).toBe("... --- ...");
    });

    it("round-trips through an independent decoder", () => {
        for (const text of ["HELLO WORLD", "ABCDEFGHIJKLMNOPQRSTUVWXYZ", "0123456789", "SOS HELP"]) {
            expect(decode(message({ text }))).toBe(text);
        }
    });

    it("keeps only supported characters and is case-insensitive", () => {
        expect(message({ text: "hi!" })).toBe(message({ text: "HI" }));
        expect(message({ text: "h!i" })).toBe(message({ text: "HI" }));
        expect(message({ text: "hi" })).toBe(message({ text: "HI" }));
        expect(message({ text: "" })).toBe("");
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)], true);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });
});
