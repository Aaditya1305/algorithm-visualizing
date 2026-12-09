import { describe, expect, it } from "vitest";
import mod from "./base64-encoding";
import type { VisualFrame } from "@/types";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function encode(text: string): string {
    const list = frames({ text });
    return String(list[list.length - 1]?.meta["output"] ?? "");
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("text");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Base64 Encoding", () => {
    it("matches the platform encoder on random Unicode strings", () => {
        const alphabet = ["a", "Z", "0", " ", "é", "ß", "世", "界", "😀", "🚀", "\n"];
        let seed = 987654;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) % 2147483648;
            return seed;
        };
        for (let trial = 0; trial < 80; trial += 1) {
            const length = next() % 12;
            let text = "";
            for (let i = 0; i < length; i += 1) text += alphabet[next() % alphabet.length];
            const actual = encode(text);
            // btoa/atob are the platform encoder typed by lib.dom; feed them
            // UTF-8 bytes so non-ASCII text is handled the same way.
            const platform = btoa(String.fromCharCode(...new TextEncoder().encode(text)));
            expect(actual).toBe(platform);
            expect(new TextDecoder().decode(Uint8Array.from(atob(actual), (c) => c.charCodeAt(0)))).toBe(text);
        }
    });

    it("handles the classic examples and empty input", () => {
        expect(encode("")).toBe("");
        expect(encode("M")).toBe("TQ==");
        expect(encode("Ma")).toBe("TWE=");
        expect(encode("Man")).toBe("TWFu");
        expect(encode("Hello")).toBe("SGVsbG8=");
    });

    it("always returns a multiple of four characters", () => {
        for (const text of ["", "a", "ab", "abc", "abcd", "héllo", "世界"]) {
            expect(encode(text).length % 4).toBe(0);
        }
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
    });
});
