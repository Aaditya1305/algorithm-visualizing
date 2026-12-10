/**
 * probabilistic-serial.test.ts – Stochastic-matrix properties, first-order
 * envy freeness, closed-form cases, frame shape, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./probabilistic-serial";

interface Task {
    agents: string[];
    items: string[];
    preferences: Record<string, string[]>;
}

const frames = (input: unknown = mod.defaultInput) => [...mod.run(input)];

function matrixOf(input: Task): { matrix: number[][]; agents: string[]; items: string[] } {
    const task = input;
    const last = frames(task).at(-1);
    const flat = last?.meta.matrix as number[];
    const matrix = task.agents.map((_, row) =>
        task.items.map((__, col) => flat[row * task.items.length + col] ?? 0),
    );
    return { matrix, agents: task.agents, items: task.items };
}

describe("Probabilistic Serial", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const all = frames();
        const referenced = new Set<number>();
        for (const frame of all) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            referenced.add(frame.codeLineNumber ?? -1);
        }
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("produces a doubly stochastic lottery", () => {
        const task = mod.defaultInput as Task;
        const { matrix } = matrixOf(task);
        for (const row of matrix) {
            expect(row.reduce((sum, v) => sum + v, 0)).toBeCloseTo(1, 9);
            for (const value of row) {
                expect(value).toBeGreaterThanOrEqual(-1e-12);
                expect(value).toBeLessThanOrEqual(1 + 1e-12);
            }
        }
        for (let col = 0; col < task.items.length; col += 1) {
            expect(matrix.reduce((sum, row) => sum + (row[col] ?? 0), 0)).toBeCloseTo(1, 9);
        }
    });

    it("is envy free in the first-order stochastic dominance sense", () => {
        const task = mod.defaultInput as Task;
        const { matrix } = matrixOf(task);
        task.agents.forEach((agent, i) => {
            const order = task.preferences[agent] ?? [];
            task.agents.forEach((_, j) => {
                if (i === j) return;
                let own = 0;
                let other = 0;
                for (const item of order) {
                    const col = task.items.indexOf(item);
                    own += matrix[i]?.[col] ?? 0;
                    other += matrix[j]?.[col] ?? 0;
                    expect(own).toBeGreaterThanOrEqual(other - 1e-9);
                }
            });
        });
    });

    it("splits identical preferences equally", () => {
        const task: Task = {
            agents: ["A", "B"],
            items: ["x", "y"],
            preferences: { A: ["x", "y"], B: ["x", "y"] },
        };
        const { matrix } = matrixOf(task);
        expect(matrix[0]?.[0]).toBeCloseTo(0.5, 9);
        expect(matrix[1]?.[0]).toBeCloseTo(0.5, 9);
        expect(matrix[0]?.[1]).toBeCloseTo(0.5, 9);
        expect(matrix[1]?.[1]).toBeCloseTo(0.5, 9);
    });

    it("gives a lone agent its favorite item", () => {
        const task: Task = {
            agents: ["A"],
            items: ["y"],
            preferences: { A: ["y"] },
        };
        const last = frames(task).at(-1);
        const flat = last?.meta.matrix as number[];
        expect(flat[0]).toBeCloseTo(1, 9);
    });
});
