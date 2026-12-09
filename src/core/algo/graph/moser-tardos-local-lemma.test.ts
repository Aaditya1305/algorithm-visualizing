/**
 * moser-tardos-local-lemma.test.ts - Satisfaction check, determinism,
 * frame shape, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./moser-tardos-local-lemma";
import type { VisualFrame } from "@/types";

interface Constraint {
    id: string;
    scope: string[];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

function parseAssignment(list: string[]): Map<string, string> {
    const assignment = new Map<string, string>();
    for (const entry of list) {
        const [name, value] = entry.split("=");
        if (name !== undefined && value !== undefined) assignment.set(name, value);
    }
    return assignment;
}

function allConstraintsSatisfied(
    assignment: Map<string, string>,
    constraints: Constraint[],
): boolean {
    return constraints.every((constraint) => {
        const values = constraint.scope.map((variable) => assignment.get(variable));
        return new Set(values).size > 1;
    });
}

const DEFAULT_CONSTRAINTS = (mod.defaultInput as { constraints: Constraint[] }).constraints;

describe("Moser-Tardos Local Lemma", () => {
    it("ends with a satisfying assignment", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["satisfied"]).toBe(true);
        expect(Number(meta?.["resamples"])).toBeLessThan(100000);
        const assignment = parseAssignment((meta?.["assignment"] as string[]) ?? []);
        expect(allConstraintsSatisfied(assignment, DEFAULT_CONSTRAINTS)).toBe(true);
    });

    it("is deterministic for a fixed seed and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
