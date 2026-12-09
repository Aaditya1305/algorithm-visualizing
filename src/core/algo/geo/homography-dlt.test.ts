/**
 * homography-dlt.test.ts – Known-homography recovery, default residual,
 * degenerate input, frame shape, termination and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./homography-dlt";
import type { VisualFrame } from "@/types";

type Pt = [number, number];

function applyH(h: number[][], p: Pt): Pt {
    const denom = (h[2]?.[0] ?? 0) * p[0] + (h[2]?.[1] ?? 0) * p[1] + (h[2]?.[2] ?? 1);
    return [
        ((h[0]?.[0] ?? 0) * p[0] + (h[0]?.[1] ?? 0) * p[1] + (h[0]?.[2] ?? 0)) / denom,
        ((h[1]?.[0] ?? 0) * p[0] + (h[1]?.[1] ?? 0) * p[1] + (h[1]?.[2] ?? 0)) / denom,
    ];
}

function checkFrames(frames: VisualFrame[]): void {
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const edge of frame.edges) {
            expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
            expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
        }
    });
}

describe("HomographyDlt", () => {
    it("recovers a known homography from four exact correspondences", () => {
        const known: number[][] = [
            [1.2, 0.3, 0.5],
            [0.1, 1.1, 0.4],
            [0.02, 0.01, 1],
        ];
        const src: Pt[] = [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
        ];
        const dst = src.map((p) => applyH(known, p));
        const frames = [...mod.run({ src, dst })];
        checkFrames(frames);
        const recovered = frames[frames.length - 1]?.meta["h"] as number[][] | undefined;
        expect(recovered).toBeDefined();
        for (let i = 0; i < src.length; i += 1) {
            const mapped = applyH(recovered ?? [], src[i] ?? [0, 0]);
            expect(mapped[0]).toBeCloseTo(dst[i]?.[0] ?? 0, 8);
            expect(mapped[1]).toBeCloseTo(dst[i]?.[1] ?? 0, 8);
        }
        expect(Number(frames[frames.length - 1]?.meta["maxResidual"])).toBeLessThan(1e-9);
    });

    it("fits the default correspondences with a tiny residual and normalizes h33", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        expect(Number(frames[frames.length - 1]?.meta["maxResidual"])).toBeLessThan(1e-9);
        const recovered = frames[frames.length - 1]?.meta["h"] as number[][];
        expect(recovered[2]?.[2]).toBe(1);
    });

    it("handles degenerate correspondences without throwing", () => {
        const src: Pt[] = [
            [0, 0],
            [1, 1],
            [2, 2],
            [3, 3],
        ];
        const dst: Pt[] = [
            [0, 0],
            [1, 0],
            [0, 1],
            [1, 1],
        ];
        const frames = [...mod.run({ src, dst })];
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["maxResidual"]).toBeNull();
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeGreaterThan(0);
        expect(first[first.length - 1]?.meta["maxResidual"]).toBe(second[second.length - 1]?.meta["maxResidual"]);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
