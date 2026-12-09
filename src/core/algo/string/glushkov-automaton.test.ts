/** glushkov-automaton.test.ts - Language equivalence with JS RegExp, frame shape, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./glushkov-automaton";
import type { VisualFrame } from "@/types";

interface Transition {
    from: number;
    char: string;
    to: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const pc = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pc);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
    });
}

function allStrings(alphabet: string[], maxLength: number): string[] {
    const out = [""];
    let frontier = [""];
    for (let length = 1; length <= maxLength; length += 1) {
        const next: string[] = [];
        for (const prefix of frontier) for (const char of alphabet) next.push(prefix + char);
        out.push(...next);
        frontier = next;
    }
    return out;
}

describe("Glushkov automaton", () => {
    const regexes = ["(a|b)*abb", "a(b|c)*", "ab*", "(ab|b)+", "a?b"];

    for (const regex of regexes) {
        it(`accepts the same language as RegExp for ${regex}`, () => {
            const frames = [...mod.run({ regex })];
            checkFrames(frames);
            const meta = frames[frames.length - 1].meta;
            const start = Number(meta["start"]);
            const accepting = meta["accepting"] as number[];
            const transitions = meta["transitions"] as unknown as Transition[];
            const positions = Number(meta["positions"]);

            for (const transition of transitions) {
                expect(transition.from).toBeGreaterThanOrEqual(0);
                expect(transition.from).toBeLessThanOrEqual(positions);
                expect(transition.to).toBeGreaterThanOrEqual(1);
                expect(transition.to).toBeLessThanOrEqual(positions);
            }

            const accepts = (text: string): boolean => {
                let current = new Set<number>([start]);
                for (const char of text) {
                    const next = new Set<number>();
                    for (const state of current) {
                        for (const transition of transitions) {
                            if (transition.from === state && transition.char === char) next.add(transition.to);
                        }
                    }
                    current = next;
                }
                return [...current].some((state) => accepting.includes(state));
            };

            const reference = new RegExp(`^(?:${regex})$`);
            const alphabet = [...new Set(regex.replace(/[^a-z]/g, "").split(""))];
            for (const text of allStrings(alphabet, 4)) {
                expect(accepts(text)).toBe(reference.test(text));
            }
        });
    }

    it("references every pseudocode line on the default input", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
