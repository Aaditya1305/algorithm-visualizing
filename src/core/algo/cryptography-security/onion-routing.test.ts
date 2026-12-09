/** onion-routing.test.ts - Layer structure, delivery property, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod from "./onion-routing";
import type { VisualFrame } from "@/types";

function keystream(key: number, index: number): number {
    return (key * 31 + index * 17 + ((key * index) & 0xff)) & 0xff;
}

function crypt(bytes: number[], key: number): number[] {
    return bytes.map((byte, index) => (byte ^ keystream(key, index)) & 0xff);
}

function parseLayer(layer: string): number[] {
    return layer === "" ? [] : layer.split(",").map(Number);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.entities.length).toBe((frame.meta["rows"] as number) * (frame.meta["cols"] as number));
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Onion Routing", () => {
    const cases = [
        { relays: [1, 2, 3], destination: 0, message: [72, 105, 33], keys: [11, 29, 47] },
        { relays: [5, 9], destination: 2, message: [1, 2, 3, 4], keys: [200, 7] },
        { relays: [3], destination: 1, message: [255], keys: [99] },
    ];

    it("delivers the message and keeps every layer intact", () => {
        for (const c of cases) {
            const frames = [...mod.run(c)];
            checkFrames(frames);
            const final = frames.at(-1)!;
            expect(final.meta["delivered"]).toBe(c.message.join(","));
            expect(final.meta["complete"]).toBe(true);
            const layers = (final.meta["layers"] as string[]).map(parseLayer);
            expect(layers.length).toBe(c.relays.length);
            for (let i = 0; i < layers.length; i += 1) {
                const decrypted = crypt(layers[i]!, c.keys[i]!);
                const nextHop = i + 1 < c.relays.length ? c.relays[i + 1]! : c.destination;
                expect(decrypted[0]).toBe(nextHop);
                expect(decrypted.slice(1)).toEqual(i + 1 < c.relays.length ? layers[i + 1]! : c.message);
            }
        }
    });

    it("is deterministic", () => {
        const a = [...mod.run(cases[0])].map((f) => f.description);
        const b = [...mod.run(cases[0])].map((f) => f.description);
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
