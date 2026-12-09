/**
 * 2q-cache.test.ts – Property checks for the 2Q cache.
 *
 * An independent 2Q simulation is replayed over the same operation stream and
 * compared with the generator's per-operation event and final queue state.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./2q-cache";

type Op = { op: "get"; key: string } | { op: "put"; key: string; value: number };
const input = mod.defaultInput as { capacity: number; operations: Op[] };

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

interface RefResult {
    event: "am-hit" | "a1in-hit" | "ghost-hit" | "miss";
    a1in: string[];
    am: string[];
    a1out: string[];
}

function reference(): RefResult[] {
    const capacity = input.capacity;
    const kin = Math.max(1, Math.floor(capacity / 4));
    const km = Math.max(1, capacity - kin);
    const kout = Math.max(1, Math.floor(capacity / 2));
    const a1in: string[] = [];
    const am: string[] = [];
    const a1out: string[] = [];
    const results: RefResult[] = [];

    for (const operation of input.operations) {
        const key = operation.key;
        let event: RefResult["event"];
        const amIndex = am.indexOf(key);
        if (amIndex >= 0) {
            am.splice(amIndex, 1);
            am.push(key);
            event = "am-hit";
        } else {
            const inIndex = a1in.indexOf(key);
            if (inIndex >= 0) {
                a1in.splice(inIndex, 1);
                am.push(key);
                if (am.length > km) {
                    am.shift();
                }
                event = "a1in-hit";
            } else {
                const ghostIndex = a1out.indexOf(key);
                if (ghostIndex >= 0) {
                    a1out.splice(ghostIndex, 1);
                    am.push(key);
                    if (am.length > km) {
                        am.shift();
                    }
                    event = "ghost-hit";
                } else {
                    a1in.push(key);
                    if (a1in.length > kin) {
                        const evicted = a1in.shift();
                        if (evicted !== undefined) {
                            a1out.push(evicted);
                        }
                        if (a1out.length > kout) {
                            a1out.shift();
                        }
                    }
                    event = "miss";
                }
            }
        }
        results.push({ event, a1in: [...a1in], am: [...am], a1out: [...a1out] });
    }
    return results;
}

describe("TwoQCache", () => {
    it("matches an independent 2Q simulation after every operation", () => {
        const groups = new Map<number, VisualFrame[]>();
        for (const frame of drain()) {
            if (frame.meta.opIndex === undefined) {
                continue;
            }
            const index = Number(frame.meta.opIndex);
            const group = groups.get(index) ?? [];
            group.push(frame);
            groups.set(index, group);
        }
        const expected = reference();
        expect(groups.size).toBe(expected.length);
        for (let i = 0; i < expected.length; i += 1) {
            const group = groups.get(i) as VisualFrame[];
            const eventFrame = group.find((frame) => frame.meta.event !== undefined);
            const last = group.at(-1) as VisualFrame;
            const referenceResult = expected[i] as RefResult;
            expect(eventFrame?.meta.event).toBe(referenceResult.event);
            expect(last.meta.a1in).toEqual(referenceResult.a1in);
            expect(last.meta.am).toEqual(referenceResult.am);
            expect(last.meta.a1out).toEqual(referenceResult.a1out);
            expect((last.meta.a1in as string[]).length + (last.meta.am as string[]).length).toBeLessThanOrEqual(
                input.capacity,
            );
        }
    });

    it("emits well-formed frames", () => {
        const frames = drain();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(drain().map((frame) => frame.codeLineNumber));
        mod.pseudocode?.forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(1000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
