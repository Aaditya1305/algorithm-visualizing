/** NFC output checked against String.prototype.normalize, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./unicode-normalization";
import type { VisualFrame } from "@/types";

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

function nfc(input: unknown): string {
    const frames = [...mod.run(input)];
    return String(frames[frames.length - 1]?.meta["result"] ?? "");
}

describe("Unicode NFC Normalization", () => {
    const cases = [
        "e\u0301\u0327",
        "e\u0301",
        "A\u030A",
        "n\u0303",
        "Crème Brûlée",
        "Ångström",
        "\u1100\u1161",
        "\u1100\u1161\u11A8",
        "가",
        "각",
        "o\u0308\u0301",
        "a\u0301\u0328",
        "",
    ];

    for (const text of cases) {
        it(`matches the platform normalizer for ${JSON.stringify(text)}`, () => {
            const result = nfc({ text });
            expect(result).toBe(text.normalize("NFC"));
            expect(result.normalize("NFC")).toBe(result);
            expect(nfc({ text: result })).toBe(result);
        });
    }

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
