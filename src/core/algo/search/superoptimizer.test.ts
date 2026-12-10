/**
 * superoptimizer.test.ts – Independent simulation and optimality checks.
 *
 * The oracle re-simulates the reported program and re-enumerates every shorter
 * program with its own interpreter, so a reported program must be equivalent
 * and must be the first length at which any equivalent program exists.
 */

import { describe, expect, it } from "vitest";
import superoptimizer from "./superoptimizer";

function drain(input: unknown) {
    return [...superoptimizer.run(input)];
}

function referencedLines(frames: ReturnType<typeof drain>): number[] {
    return [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort((a, b) => a - b);
}

const OPS = ["xor x", "and x", "or x", "add x", "shl", "shr", "not"];

function execute(program: string[], x: number): number {
    let a = x;
    for (const op of program) {
        switch (op) {
            case "xor x":
                a = a ^ x;
                break;
            case "and x":
                a = a & x;
                break;
            case "or x":
                a = a | x;
                break;
            case "add x":
                a = a + x;
                break;
            case "shl":
                a = a << 1;
                break;
            case "shr":
                a = a >> 1;
                break;
            default:
                a = ~a;
                break;
        }
        a &= 7;
    }
    return a;
}

function equivalent(program: string[]): boolean {
    for (let x = 0; x < 8; x += 1) {
        if (execute(program, x) !== ((x ^ (x << 1)) & 7)) {
            return false;
        }
    }
    return true;
}

function existsShorter(limit: number): boolean {
    for (let length = 1; length < limit; length += 1) {
        const total = OPS.length ** length;
        for (let code = 0; code < total; code += 1) {
            let rest = code;
            const program: string[] = [];
            for (let i = 0; i < length; i += 1) {
                program.push(OPS[rest % OPS.length] as string);
                rest = Math.floor(rest / OPS.length);
            }
            if (equivalent(program)) {
                return true;
            }
        }
    }
    return false;
}

describe("Superoptimizer", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(superoptimizer.defaultInput);
        const pseudo = superoptimizer.pseudocode ?? [];

        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("grid");
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pseudo.length);
        });

        expect(referencedLines(frames)).toEqual(pseudo.map((_, index) => index));
        expect(frames.length).toBeLessThan(2000);
    });

    it("is deterministic", () => {
        const first = drain(superoptimizer.defaultInput);
        const second = drain(superoptimizer.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("reports a shortest equivalent program", () => {
        const meta = drain(superoptimizer.defaultInput).at(-1)?.meta ?? {};
        const best = String(meta.best ?? "none");

        expect(best).not.toBe("none");
        const program = best.split("; ");
        expect(equivalent(program)).toBe(true);
        expect(existsShorter(program.length)).toBe(false);
    });

    it("reports a miss when the bound is too small", () => {
        const meta = drain({ maxLength: 1 }).at(-1)?.meta ?? {};
        expect(Boolean(meta.found)).toBe(false);
        expect(String(meta.best)).toBe("none");
    });
});
