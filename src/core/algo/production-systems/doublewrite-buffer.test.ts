/** doublewrite-buffer.test.ts - Recovery property, torn-page repair, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod from "./doublewrite-buffer";
import type { VisualFrame } from "@/types";

interface Input {
    pages: number[];
    writes: Array<{ page: number; value: number }>;
    crashAfter: number;
}

function checkFrames(frames: VisualFrame[], pages: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(pages);
        expect(frame.meta["cols"]).toBe(3);
        expect(frame.entities.length).toBe(pages * 3);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Doublewrite Buffer", () => {
    it("repairs a torn page so every buffered write is complete", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.pages.length);
        const crash = frames.find((f) => f.meta["torn"] === 1);
        expect(crash).toBeDefined();
        expect(crash?.meta["consistent"]).toBe(false);
        const final = frames.at(-1)!;
        expect(final.meta["consistent"]).toBe(true);
        expect(final.meta["recovered"]).toBe(1);
        const data = final.meta["data"] as number[];
        const expected = [...input.pages];
        for (const w of input.writes.slice(0, input.crashAfter + 1)) expected[w.page] = w.value;
        expect(data).toEqual(expected);
    });

    it("stays consistent when no crash interrupts a write", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run({ ...input, crashAfter: 99 })];
        checkFrames(frames, input.pages.length);
        const final = frames.at(-1)!;
        expect(final.meta["consistent"]).toBe(true);
        expect(final.meta["recovered"]).toBe(0);
        const expected = [...input.pages];
        for (const w of input.writes) expected[w.page] = w.value;
        expect(final.meta["data"]).toEqual(expected);
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => f.description);
        const b = [...mod.run(mod.defaultInput)].map((f) => f.description);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
