/** porta-cipher.test.ts - Tableau reference, involution, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod, { portaCipher, portaMap } from "./porta-cipher";
import type { VisualFrame } from "@/types";

const UPPER = "ABCDEFGHIJKLM";
const LOWER = "NOPQRSTUVWXYZ";

/** Independent construction: rotate the N-Z half and pair it with A-M. */
function tableauReference(text: string, key: string): string {
    const letters = [...key.toUpperCase()].filter((ch) => ch >= "A" && ch <= "Z");
    const stream = letters.length > 0 ? letters : [..."PORTA"];
    let k = 0;
    let out = "";
    for (const ch of text) {
        const upper = ch.toUpperCase();
        const code = upper.charCodeAt(0) - 65;
        if (code < 0 || code > 25) {
            out += ch;
            continue;
        }
        const row = ((stream[k % stream.length] ?? "A").charCodeAt(0) - 65) >> 1;
        k += 1;
        const bottom = LOWER.slice(row) + LOWER.slice(0, row);
        const mapped = code < 13
            ? bottom[code] ?? "A"
            : UPPER[bottom.indexOf(LOWER[code - 13] ?? "N")] ?? "A";
        out += ch === upper ? mapped : mapped.toLowerCase();
    }
    return out;
}

function checkFrames(frames: VisualFrame[], length: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.entities).toHaveLength(length);
        expect(frame.entities.every((entity) => entity.type === "character")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Porta cipher", () => {
    it("matches an explicit tableau on varied messages and keys", () => {
        const cases: Array<[string, string]> = [
            ["PORTA CIPHER", "PORTA"],
            ["ATTACK AT DAWN", "LEMON"],
            ["THE QUICK BROWN FOX", "KEY"],
            ["lower case and spaces!", "cipher"],
            ["12345", "Z"],
        ];
        for (const [text, key] of cases) {
            expect(portaCipher(text, key)).toBe(tableauReference(text, key));
        }
    });

    it("is an involution for every row", () => {
        for (let row = 0; row < 13; row += 1) {
            for (let i = 0; i < 26; i += 1) {
                expect(portaMap(portaMap(i, row), row)).toBe(i);
            }
        }
        const text = "Meet me at the harbor, 7 pm.";
        expect(portaCipher(portaCipher(text, "SECRET"), "SECRET")).toBe(text);
    });

    it("emits well-formed frames, references every pseudocode line, and terminates", () => {
        const input = mod.defaultInput as { text: string };
        const frames = [...mod.run(input)];
        checkFrames(frames, [...input.text].length);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        expect(frames[frames.length - 1]?.meta["output"]).toBe(portaCipher(input.text, "PORTA"));
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
        expect([...mod.run(input)]).toEqual(frames);
    });
});
