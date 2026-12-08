/** length-extension-attack.test.ts - BigInt reference, forgery equality, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod from "./length-extension-attack";
import type { VisualFrame } from "@/types";

const BLOCK = 4;
const IV = 0x811c9dc5;

/** Independent BigInt formulation of the same toy compression. */
function referenceCompress(state: number, block: number[]): number {
    let value = BigInt(state >>> 0);
    for (const byte of block) {
        value = (value ^ BigInt(byte & 0xff)) & 0xffffffffn;
        value = (value * 0x01000193n) & 0xffffffffn;
        value = ((value << 5n) | (value >> 27n)) & 0xffffffffn;
    }
    return Number(value);
}

function referenceHash(message: number[]): number {
    const padded = message.slice();
    padded.push(0x80);
    while (padded.length % BLOCK !== 0) {
        padded.push(0);
    }
    const bits = message.length * 8;
    padded.push((bits >>> 24) & 0xff, (bits >>> 16) & 0xff, (bits >>> 8) & 0xff, bits & 0xff);
    let state = IV;
    for (let offset = 0; offset < padded.length; offset += BLOCK) {
        state = referenceCompress(state, padded.slice(offset, offset + BLOCK));
    }
    return state;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.edges).toEqual([]);
        expect(frame.meta["rows"]).toBe(2);
        expect(Number(frame.meta["cols"])).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Length Extension Attack", () => {
    it("forges a MAC that equals the legitimate extended MAC", () => {
        const input = mod.defaultInput as { secret: number[]; message: number[]; suffix: number[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const knownMac = referenceHash(input.secret.concat(input.message));
        expect(final?.["knownMac"]).toBe(knownMac);
        expect(final?.["forgedMac"]).toBe(final?.["legitimateMac"]);
        expect(final?.["forged"]).toBe(true);
        expect(final?.["forgedMac"]).not.toBe(knownMac);
    });

    it("matches the reference for several secret and suffix lengths", () => {
        const cases = [
            { secret: [1, 2, 3, 4, 5], message: [9, 8, 7], suffix: [6] },
            { secret: [0], message: [], suffix: [1, 2, 3, 4, 5, 6] },
            { secret: [11, 22], message: [33, 44, 55, 66], suffix: [77, 88] },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            const final = frames[frames.length - 1]?.meta;
            const knownMac = referenceHash(input.secret.concat(input.message));
            expect(final?.["knownMac"]).toBe(knownMac);
            expect(final?.["forgedMac"]).toBe(final?.["legitimateMac"]);
            const paddedPrefix = (() => {
                const padded = input.secret.concat(input.message);
                padded.push(0x80);
                while (padded.length % BLOCK !== 0) padded.push(0);
                const bits = (input.secret.length + input.message.length) * 8;
                padded.push((bits >>> 24) & 0xff, (bits >>> 16) & 0xff, (bits >>> 8) & 0xff, bits & 0xff);
                return padded;
            })();
            const extended = input.secret.concat(input.message, paddedPrefix.slice(input.secret.length + input.message.length), input.suffix);
            expect(final?.["legitimateMac"]).toBe(referenceHash(extended));
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});
