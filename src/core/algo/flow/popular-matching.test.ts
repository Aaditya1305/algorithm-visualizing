/**
 * popular-matching.test.ts – Independent exhaustive popularity check, best-size
 * comparison, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./popular-matching";

type Input = {
    applicants: string[];
    posts: string[];
    preferences: Record<string, string[]>;
};

function lastFrame(input: unknown) {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]!;
}

/** Every legal assignment, encoded as post index or -1 per applicant. */
function allAssignments(input: Input): number[][] {
    const { applicants, posts, preferences } = input;
    const options = posts.length + 1;
    const total = Math.pow(options, applicants.length);
    const result: number[][] = [];
    for (let code = 0; code < total; code += 1) {
        let value = code;
        const assignment: number[] = [];
        for (let i = 0; i < applicants.length; i += 1) {
            assignment.push((value % options) - 1);
            value = Math.floor(value / options);
        }
        const matched = assignment.filter((p) => p >= 0);
        if (new Set(matched).size !== matched.length) continue;
        let legal = true;
        assignment.forEach((postIndex, i) => {
            if (postIndex >= 0) {
                const post = posts[postIndex] as string;
                if (!(preferences[applicants[i] as string] ?? []).includes(post)) legal = false;
            }
        });
        if (legal) result.push(assignment);
    }
    return result;
}

function rank(input: Input, assignment: number[], applicantIndex: number): number {
    const postIndex = assignment[applicantIndex] as number;
    if (postIndex < 0) return Number.MAX_SAFE_INTEGER;
    const applicant = input.applicants[applicantIndex] as string;
    const post = input.posts[postIndex] as string;
    const index = (input.preferences[applicant] ?? []).indexOf(post);
    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
}

function isPopular(input: Input, candidate: number[], all: number[][]): boolean {
    for (const opponent of all) {
        let margin = 0;
        for (let i = 0; i < input.applicants.length; i += 1) {
            const o = rank(input, opponent, i);
            const c = rank(input, candidate, i);
            if (o < c) margin += 1;
            else if (c < o) margin -= 1;
        }
        if (margin > 0) return false;
    }
    return true;
}

function bruteBestSize(input: Input): number {
    const all = allAssignments(input);
    let best = -1;
    for (const candidate of all) {
        if (isPopular(input, candidate, all)) {
            best = Math.max(best, candidate.filter((p) => p >= 0).length);
        }
    }
    return best;
}

describe("PopularMatching", () => {
    it("matches the exhaustive best popular size on the default instance", () => {
        const input = mod.defaultInput as Input;
        const meta = lastFrame(input).meta;
        const best = bruteBestSize(input);
        expect(meta.bestSize).toBe(best);
        expect(meta.popular).toBeGreaterThan(0);
    });

    it("returns a matching that is popular by definition", () => {
        const input = mod.defaultInput as Input;
        const meta = lastFrame(input).meta;
        const pairs = meta.matching as string[];
        const assignment = input.applicants.map((applicant) => {
            const pair = pairs.find((p) => p.startsWith(`${applicant}-`));
            if (!pair) return -1;
            const post = pair.slice(applicant.length + 1);
            return input.posts.indexOf(post);
        });
        expect(isPopular(input, assignment, allAssignments(input))).toBe(true);
        expect(new Set(assignment.filter((p) => p >= 0)).size).toBe(
            assignment.filter((p) => p >= 0).length,
        );
        expect(assignment.filter((p) => p >= 0).length).toBe(meta.bestSize);
    });

    it("emits well-shaped frames and references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(10);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities).toHaveLength(7);
            expect(frame.edges).toHaveLength(7);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber!).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber!);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeLessThan(5000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
