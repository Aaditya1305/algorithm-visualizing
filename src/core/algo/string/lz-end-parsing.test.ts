/** Round-trip, boundary, maximality, frame shape, and termination checks for LZ-End. */
import { describe, expect, it } from "vitest";
import mod from "./lz-end-parsing";
import type { VisualFrame } from "@/types";

interface Token {
    start: number;
    length: number;
    next: string;
}

function checkFrames(frames: VisualFrame[], textLength: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.entities.length).toBe(textLength);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

function tokensOf(frames: VisualFrame[]): Token[] {
    return frames.at(-1)!.meta["tokens"] as unknown as Token[];
}

function decode(text: string, tokens: Token[]): string {
    let out = "";
    for (const t of tokens) {
        for (let k = 0; k < t.length; k += 1) out += out[t.start + k] ?? "";
        out += t.next;
    }
    return out;
}

describe("LzEndParsing", () => {
    const texts = [
        "",
        "a",
        "aaaa",
        "abracadabra",
        "abracadabraabracadabra",
        "mississippi",
        "abcabcabcabc",
    ];

    for (const text of texts) {
        it(`round trips ${JSON.stringify(text)}`, () => {
            const frames = [...mod.run({ text })];
            checkFrames(frames, text.length);
            const tokens = tokensOf(frames);
            expect(decode(text, tokens)).toBe(text);
            expect(frames.at(-1)!.meta["roundTrip"]).toBe(true);
        });

        it(`keeps every source ending at an earlier boundary for ${JSON.stringify(text)}`, () => {
            const tokens = tokensOf([...mod.run({ text })]);
            const boundaries = [0];
            let pos = 0;
            for (const t of tokens) {
                const sourceEnd = t.start + t.length;
                if (t.length > 0) {
                    expect(boundaries).toContain(sourceEnd);
                    expect(sourceEnd).toBeLessThanOrEqual(pos);
                    expect(text.slice(t.start, sourceEnd)).toBe(text.slice(pos, pos + t.length));
                }
                pos += t.length + 1;
                boundaries.push(pos);
            }
            expect(pos).toBe(text.length);
        });

        it(`chooses a maximal match at each phrase for ${JSON.stringify(text)}`, () => {
            const tokens = tokensOf([...mod.run({ text })]);
            const boundaries = [0];
            let pos = 0;
            for (const t of tokens) {
                const maxLen = Math.max(0, text.length - pos - 1);
                let best = 0;
                for (const b of boundaries) {
                    let len = Math.min(b, maxLen);
                    while (len > 0 && text.slice(b - len, b) !== text.slice(pos, pos + len)) len -= 1;
                    best = Math.max(best, len);
                }
                expect(t.length).toBe(best);
                pos += t.length + 1;
                boundaries.push(pos);
            }
        });
    }

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        const frames = [...generator];
        expect(frames.length).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const a = tokensOf([...mod.run({ text: "mississippi" })]);
        const b = tokensOf([...mod.run({ text: "mississippi" })]);
        expect(a).toEqual(b);
    });
});
