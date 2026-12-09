/** fencing-token.test.ts - Monotonic tokens, stale-write rejection, frame shape. */

import { describe, expect, it } from "vitest";
import mod, { replayFencing, type FencingEvent, type FencingOp } from "./fencing-token";
import type { VisualFrame } from "@/types";

const OPS: FencingOp[] = ["acquire", "write", "write", "pause", "resume", "release"];

function randomEvents(seed: number, length: number, clients: number): FencingEvent[] {
    let state = seed >>> 0;
    const next = (): number => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state;
    };
    return Array.from({ length }, () => ({
        client: next() % clients,
        op: OPS[next() % OPS.length] ?? "write",
    }));
}

function checkFrames(frames: VisualFrame[], clients: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength((clients + 1) * 3);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["family"]).toBe("fencing-token");
    });
}

describe("Fencing tokens", () => {
    it("keeps tokens monotonic and rejects every stale write", () => {
        for (let trial = 0; trial < 80; trial += 1) {
            const clients = 1 + (trial % 3);
            const events = randomEvents(trial + 1, 40, clients);
            const steps = replayFencing(events, clients);
            expect(steps).toEqual(replayFencing(events, clients));

            const tokens = new Array<number | null>(clients).fill(null);
            let counter = 0;
            let highest = 0;
            let lastAccepted = 0;
            for (const step of steps) {
                const client = step.event.client;
                switch (step.event.op) {
                    case "acquire":
                        counter += 1;
                        tokens[client] = counter;
                        expect(step.token).toBe(counter);
                        expect(step.counter).toBe(counter);
                        break;
                    case "release":
                        tokens[client] = null;
                        expect(step.token).toBeNull();
                        break;
                    case "pause":
                    case "resume":
                        expect(step.token).toBe(tokens[client]);
                        break;
                    case "write": {
                        const token = tokens[client];
                        const shouldAccept = token !== null && token >= highest;
                        expect(step.accepted).toBe(shouldAccept);
                        if (shouldAccept && token !== null) {
                            expect(token).toBeGreaterThanOrEqual(lastAccepted);
                            lastAccepted = token;
                            highest = token;
                        }
                        break;
                    }
                }
                expect(step.highest).toBe(highest);
            }
        }
    });

    it("emits well-formed frames, references every pseudocode line, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 2);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["acceptedTotal"]).toBe(2);
        expect(final?.["rejectedTotal"]).toBe(1);
        expect(final?.["highest"]).toBe(2);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
    });
});
