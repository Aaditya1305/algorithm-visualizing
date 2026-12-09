import { describe, expect, it } from "vitest";
import { StepEngine } from "@/lib";
import bubbleSort from "@/core/algo/sort/bubble-sort";

describe("library surface", () => {
    it("exposes a working step engine without the catalog", () => {
        const engine = new StepEngine();
        const total = engine.load(bubbleSort, [3, 1, 2]);
        expect(total).toBeGreaterThan(0);
        expect(engine.getCurrentFrame()).not.toBeNull();
        expect(engine.getFrame(0)).not.toBeNull();
        expect(engine.getFrames()).toHaveLength(total);
        expect(engine.next()).toBe(true);
        expect(engine.step).toBe(1);
        expect(engine.prev()).toBe(true);
        expect(engine.step).toBe(0);
        engine.reset();
        expect(engine.step).toBe(0);
        engine.clear();
        expect(engine.totalFrames).toBe(0);
    });
});
