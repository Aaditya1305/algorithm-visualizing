/**
 * read-copy-update.test.ts - Reader isolation, grace-period safety, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./read-copy-update";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], readers: number): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(readers + 4);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((e) => e.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("ReadCopyUpdate", () => {
    it("keeps pre-existing readers on V0 and never frees it early", () => {
        for (const readers of [1, 2, 3, 5]) {
            const frames = [...mod.run({ readers })];
            checkFrames(frames, readers);
            const publishIndex = frames.findIndex((f) => f.meta["published"] === true);
            expect(publishIndex).toBeGreaterThan(0);
            const pinned = frames[publishIndex]!.meta["preexistingActive"] as number[];
            expect(pinned.length).toBe(readers);
            for (const frame of frames.slice(publishIndex)) {
                const held = frame.meta["heldVersions"] as number[];
                const active = frame.meta["preexistingActive"] as number[];
                for (const i of active) expect(held[i]).toBe(0);
                if (frame.meta["freed"] === true) expect(active.length).toBe(0);
            }
            expect(frames.at(-1)!.meta["freed"]).toBe(true);
        }
    });

    it("lets a new reader see V1 without extending the grace period", () => {
        const frames = [...mod.run({ readers: 3 })];
        const newReaderFrame = frames.find((f) => (f.meta["heldVersions"] as number[])[3] === 1)!;
        expect(newReaderFrame).toBeDefined();
        const active = newReaderFrame.meta["preexistingActive"] as number[];
        expect(active.length).toBe(3);
        expect(newReaderFrame.meta["graceDone"]).toBe(false);
    });

    it("sets graceDone exactly when no pre-existing reader remains", () => {
        const frames = [...mod.run({ readers: 4 })];
        for (const frame of frames) {
            const active = frame.meta["preexistingActive"] as number[];
            if (frame.meta["graceDone"] === true) expect(active.length).toBe(0);
            if (frame.meta["freed"] === true) expect(frame.meta["graceDone"]).toBe(true);
        }
    });

    it("references every pseudocode line at the default input", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(used.has(i)).toBe(true);
    });

    it("is deterministic and terminates cleanly", () => {
        expect([...mod.run({ readers: 3 })]).toEqual([...mod.run({ readers: 3 })]);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
    });
});
