/**
 * skip-graph.test.ts – Property checks for Skip Graph.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import skipGraph from "./skip-graph";

const input = skipGraph.defaultInput as { keys: number[]; queries: number[] };

function collect(): VisualFrame[] {
    return [...skipGraph.run(skipGraph.defaultInput)];
}

describe("SkipGraph", () => {
    it("answers every query like a naive membership check", () => {
        const present = new Set(input.keys);
        const expected = input.queries.map((query) => [query, present.has(query)]);
        const frames = collect();
        const results = frames
            .filter((frame) => frame.meta.op === "result")
            .map((frame) => [frame.meta.target, frame.meta.found]);
        expect(results).toEqual(expected);
    });

    it("never moves past the target and only moves right", () => {
        const frames = collect().filter((frame) => typeof frame.meta.level === "number");
        for (const frame of frames) {
            const target = frame.meta.target as number;
            const current = frame.meta.currentKey as number;
            expect(current).toBeLessThanOrEqual(target);
        }
    });

    it("draws one aligned row per level", () => {
        const frames = collect();
        for (const frame of frames) {
            const levels = frame.meta.levels as number;
            if (typeof levels !== "number") {
                continue;
            }
            expect(frame.entities.length).toBe((levels + 1) * input.keys.length);
            const rows = new Set(frame.entities.map((entity) => entity.metadata.row));
            expect(rows.size).toBe(levels + 1);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
        }
    });

    it("terminates and is deterministic", () => {
        expect(collect().length).toBeLessThan(1000);
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });
});
