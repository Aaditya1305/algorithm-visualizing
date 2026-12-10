/** LALR(1) table checked against an Earley recognizer, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod, { DEFAULT_GRAMMAR } from "./lalr-lookahead";
import type { VisualFrame } from "@/types";

type Table = Record<string, Record<string, string>>;

interface EItem {
    prod: number;
    dot: number;
    origin: number;
}

function earley(grammar: string[], input: string): boolean {
    const rules = grammar.map((line) => {
        const [lhs, rhs] = line.split("->").map((part) => part.trim());
        return { lhs: lhs ?? "", rhs: rhs ? rhs.split(/\s+/) : [] };
    });
    const all = [{ lhs: "$accept", rhs: [rules[0]?.lhs ?? "S"] }, ...rules];
    const nonterminals = new Set(all.map((rule) => rule.lhs));
    const n = input.length;
    const chart: Array<Map<string, EItem>> = Array.from({ length: n + 1 }, () => new Map());
    const add = (pos: number, item: EItem): boolean => {
        const key = `${item.prod}:${item.dot}:${item.origin}`;
        const bucket = chart[pos] as Map<string, EItem>;
        if (bucket.has(key)) return false;
        bucket.set(key, item);
        return true;
    };
    add(0, { prod: 0, dot: 0, origin: 0 });
    for (let pos = 0; pos <= n; pos += 1) {
        const queue = [...(chart[pos] as Map<string, EItem>).values()];
        while (queue.length > 0) {
            const item = queue.pop() as EItem;
            const rule = all[item.prod];
            if (!rule) continue;
            if (item.dot < rule.rhs.length) {
                const sym = rule.rhs[item.dot] as string;
                if (nonterminals.has(sym)) {
                    all.forEach((candidate, index) => {
                        if (candidate.lhs === sym) {
                            const next = { prod: index, dot: 0, origin: pos };
                            if (add(pos, next)) queue.push(next);
                        }
                    });
                } else if (pos < n && input[pos] === sym) {
                    add(pos + 1, { prod: item.prod, dot: item.dot + 1, origin: item.origin });
                }
            } else {
                for (const prev of (chart[item.origin] as Map<string, EItem>).values()) {
                    const p = all[prev.prod];
                    if (p && prev.dot < p.rhs.length && p.rhs[prev.dot] === rule.lhs) {
                        const next = { prod: prev.prod, dot: prev.dot + 1, origin: prev.origin };
                        if (add(pos, next)) queue.push(next);
                    }
                }
            }
        }
    }
    return [...(chart[n] as Map<string, EItem>).values()].some(
        (item) => item.prod === 0 && item.dot === 1 && item.origin === 0,
    );
}

function lrParse(table: Table, productions: string[], input: string): boolean {
    const stack = [0];
    const tokens = [...input.split(""), "$"];
    let pos = 0;
    for (let guard = 0; guard < 10000; guard += 1) {
        const state = stack[stack.length - 1] as number;
        const action = table[String(state)]?.[tokens[pos] ?? "$"];
        if (!action) return false;
        if (action === "acc") return pos === tokens.length - 1;
        if (action.startsWith("s")) {
            stack.push(Number(action.slice(1)));
            pos += 1;
        } else if (action.startsWith("r")) {
            const line = productions[Number(action.slice(1))] ?? "";
            const [lhs, rhsRaw] = line.split("->").map((part) => part.trim());
            const rhs = rhsRaw ? rhsRaw.split(/\s+/) : [];
            stack.splice(stack.length - rhs.length, rhs.length);
            const go = table[String(stack[stack.length - 1])]?.[lhs ?? ""];
            if (!go || !go.startsWith("g")) return false;
            stack.push(Number(go.slice(1)));
        } else {
            return false;
        }
    }
    return false;
}

function final(input: unknown): VisualFrame {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1] as VisualFrame;
}

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        const ids = new Set<string>();
        frame.entities.forEach((entity) => {
            expect(entity.id).toBeTruthy();
            expect(ids.has(entity.id)).toBe(false);
            ids.add(entity.id);
        });
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function allWords(alpha: string[], maxLength: number): string[] {
    const out = [""];
    let frontier = [""];
    for (let length = 1; length <= maxLength; length += 1) {
        const next: string[] = [];
        for (const prefix of frontier) for (const ch of alpha) next.push(prefix + ch);
        out.push(...next);
        frontier = next;
    }
    return out;
}

describe("LALR(1) Lookaheads", () => {
    it("builds a conflict-free table for the classic grammar", () => {
        const frame = final(mod.defaultInput);
        expect(frame.meta["conflicts"]).toBe(0);
        expect(frame.meta["table"]).toBeDefined();
        expect(frame.meta["mergedCount"]).toBeLessThanOrEqual(frame.meta["stateCount"] as number);
    });

    it("accepts exactly the language recognized by Earley", () => {
        const frame = final(mod.defaultInput);
        const table = frame.meta["table"] as Table;
        const productions = frame.meta["productions"] as string[];
        for (const word of allWords(["c", "d"], 4)) {
            expect(lrParse(table, productions, word)).toBe(earley(DEFAULT_GRAMMAR, word));
        }
    });

    it("reports conflicts for an ambiguous grammar", () => {
        const frame = final({ grammar: ["E -> E + E", "E -> n"] });
        expect(Number(frame.meta["conflicts"])).toBeGreaterThan(0);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)], true);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });
});
