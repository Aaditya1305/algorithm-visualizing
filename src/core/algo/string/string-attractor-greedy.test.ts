/** Brute-force attractor validity, uniqueness claims, frames, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./string-attractor-greedy";
import type { VisualFrame } from "@/types";

interface Pick {
    substring: string;
    position: number;
    unique: boolean;
}

function occurrences(text: string, sub: string): number[] {
    const out: number[] = [];
    let at = text.indexOf(sub);
    while (at !== -1) {
        out.push(at);
        at = text.indexOf(sub, at + 1);
    }
    return out;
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

describe("StringAttractorGreedy", () => {
    const texts = ["", "a", "aaaa", "banana", "abracadabra", "mississippi", "abcabc"];

    for (const text of texts) {
        it(`produces a valid attractor for ${JSON.stringify(text)}`, () => {
            const frames = [...mod.run({ text })];
            checkFrames(frames, text.length);
            const last = frames.at(-1)!;
            const positions = last.meta["positions"] as number[];
            expect(last.meta["valid"]).toBe(true);
            positions.forEach((p) => {
                expect(Number.isInteger(p)).toBe(true);
                expect(p).toBeGreaterThanOrEqual(0);
                expect(p).toBeLessThan(text.length);
            });
            const distinct = new Set<string>();
            for (let i = 0; i < text.length; i += 1) {
                for (let j = i + 1; j <= text.length; j += 1) distinct.add(text.slice(i, j));
            }
            for (const sub of distinct) {
                const hit = occurrences(text, sub).some((start) =>
                    positions.some((p) => p >= start && p < start + sub.length),
                );
                expect(hit, `substring ${JSON.stringify(sub)} is covered`).toBe(true);
            }
        });

        it(`keeps the unique claims honest for ${JSON.stringify(text)}`, () => {
            const picks = [...mod.run({ text })].at(-1)!.meta["picks"] as unknown as Pick[];
            picks.forEach((pick) => {
                if (pick.unique) expect(occurrences(text, pick.substring).length).toBe(1);
                const occ = occurrences(text, pick.substring);
                expect(occ.some((o) => pick.position >= o && pick.position < o + pick.substring.length)).toBe(true);
            });
        });
    }

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        const frames = [...generator];
        expect(frames.length).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const a = [...mod.run({ text: "mississippi" })].at(-1)!.meta["positions"];
        const b = [...mod.run({ text: "mississippi" })].at(-1)!.meta["positions"];
        expect(a).toEqual(b);
    });
});
