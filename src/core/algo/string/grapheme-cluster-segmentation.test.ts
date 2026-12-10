/** Grapheme clusters checked against Intl.Segmenter, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./grapheme-cluster-segmentation";
import type { VisualFrame } from "@/types";

const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });

function reference(text: string): string[] {
    return [...segmenter.segment(text)].map((part) => part.segment);
}

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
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

function clusters(input: unknown): string[] {
    const frames = [...mod.run(input)];
    return (frames[frames.length - 1]?.meta["clusters"] as string[]) ?? [];
}

describe("Grapheme Cluster Segmentation", () => {
    const cases = [
        "abc",
        "a\u0301b",
        "👩🏽‍💻",
        "🇺🇸🇫🇷",
        "👍🏽👍",
        "a\r\nb",
        "각가",
        "\u1100\u1161\u11A8",
        "e\u0301\u0327",
        "👨‍👩‍👧‍👦",
        "1️⃣",
        "\r\n",
        "가\u11A8",
        "",
    ];

    for (const text of cases) {
        it(`matches Intl.Segmenter for ${JSON.stringify(text)}`, () => {
            expect(clusters({ text })).toEqual(reference(text));
        });
    }

    it("reconstructs the input from the clusters", () => {
        for (const text of cases) expect(clusters({ text }).join("")).toBe(text);
    });

    it("pairs regional indicators two at a time", () => {
        expect(clusters({ text: "🇺🇸🇫🇷🇩" })).toEqual(["🇺🇸", "🇫🇷", "🇩"]);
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
