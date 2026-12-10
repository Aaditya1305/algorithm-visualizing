/** Independent pairwise-distance oracle and MSA consistency checks. */
import { describe, expect, it } from "vitest";
import mod from "./center-star-multiple-alignment";
import type { VisualFrame } from "@/types";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent global alignment distance. */
function distance(a: string, b: string): number {
    let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i += 1) {
        const current = new Array<number>(b.length + 1).fill(0);
        current[0] = i;
        for (let j = 1; j <= b.length; j += 1) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            current[j] = Math.min((previous[j] ?? 0) + 1, (current[j - 1] ?? 0) + 1, (previous[j - 1] ?? 0) + cost);
        }
        previous = current;
    }
    return previous[b.length] ?? 0;
}

function score(a: string, b: string): number {
    let total = 0;
    for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
        const x = a[i] ?? "-";
        const y = b[i] ?? "-";
        total += x === "-" || y === "-" ? 1 : x === y ? 0 : 1;
    }
    return total;
}

function ungap(row: string): string {
    return row.replace(/-/g, "");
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

describe("Center-Star Multiple Alignment", () => {
    const cases = [
        ["GATTACA", "GATACA", "GACTACA"],
        ["kitten", "sitting", "written"],
        ["ACGT", "ACGT", "ACGT"],
    ];

    for (const sequences of cases) {
        it(`builds a consistent alignment for ${sequences.length} sequences`, () => {
            const list = frames({ sequences });
            checkShape(list);
            const last = list[list.length - 1];
            const rows = last?.meta["rows"] as string[];
            const order = last?.meta["order"] as number[];
            const center = Number(last?.meta["center"]);

            expect(new Set(rows.map((row) => row.length)).size).toBe(1);
            order.forEach((original, row) => expect(ungap(rows[row] ?? "")).toBe(sequences[original]));

            const totals = sequences.map((_, i) =>
                sequences.reduce((sum, __, j) => (i === j ? sum : sum + distance(sequences[i] ?? "", sequences[j] ?? "")), 0),
            );
            expect(totals[center]).toBe(Math.min(...totals));

            for (let row = 1; row < rows.length; row += 1) {
                const centerRow = rows[0] ?? "";
                const otherRow = rows[row] ?? "";
                let pa = "";
                let pb = "";
                for (let i = 0; i < centerRow.length; i += 1) {
                    const x = centerRow[i] ?? "-";
                    const y = otherRow[i] ?? "-";
                    if (x === "-" && y === "-") continue;
                    pa += x;
                    pb += y;
                }
                expect(score(pa, pb)).toBe(distance(sequences[center] ?? "", sequences[order[row] ?? 0] ?? ""));
            }
        });
    }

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
