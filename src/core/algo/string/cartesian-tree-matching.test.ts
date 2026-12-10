/** Independent monotonic-stack Cartesian tree oracle, frame shape, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./cartesian-tree-matching";
import type { VisualFrame } from "@/types";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Build the Cartesian tree with a monotonic stack and serialize its shape. */
function shape(values: number[]): string {
    const n = values.length;
    if (n === 0) return "";
    const left = new Array<number>(n).fill(-1);
    const right = new Array<number>(n).fill(-1);
    const stack: number[] = [];
    for (let i = 0; i < n; i += 1) {
        let last = -1;
        while (stack.length > 0 && (values[stack[stack.length - 1] as number] ?? 0) > (values[i] ?? 0)) {
            last = stack.pop() as number;
        }
        if (last !== -1) left[i] = last;
        if (stack.length > 0) right[stack[stack.length - 1] as number] = i;
        stack.push(i);
    }
    const root = stack[0] as number;
    const serialize = (node: number): string =>
        node === -1 ? "" : `(${serialize(left[node] as number)}|${serialize(right[node] as number)})`;
    return serialize(root);
}

function matches(input: unknown): number[] {
    const list = frames(input);
    return (list[list.length - 1]?.meta["matches"] as number[]) ?? [];
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Cartesian Tree Matching", () => {
    it("finds the window that repeats the pattern shape", () => {
        expect(matches(mod.defaultInput)).toEqual([1]);
    });

    it("agrees with the independent tree construction on random inputs", () => {
        let seed = 777;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) % 2147483648;
            return seed;
        };
        for (let trial = 0; trial < 50; trial += 1) {
            const n = 2 + (next() % 7);
            const m = 1 + (next() % n);
            let text = "";
            let pattern = "";
            for (let i = 0; i < n; i += 1) text += String(next() % 5);
            for (let i = 0; i < m; i += 1) pattern += String(next() % 5);

            const expected: number[] = [];
            const patternShape = shape(pattern.split("").map((char) => char.charCodeAt(0)));
            for (let start = 0; start + m <= n; start += 1) {
                const windowShape = shape(text.slice(start, start + m).split("").map((char) => char.charCodeAt(0)));
                if (windowShape === patternShape) expected.push(start);
            }
            expect(matches({ text, pattern })).toEqual(expected);
        }
    });

    it("distinguishes a decreasing window from an increasing pattern", () => {
        expect(matches({ text: "987", pattern: "123" })).toEqual([]);
        expect(matches({ text: "987", pattern: "321" })).toEqual([0]);
        expect(matches({ text: "123", pattern: "123" })).toEqual([0]);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
