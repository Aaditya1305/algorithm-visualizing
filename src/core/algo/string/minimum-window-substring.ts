/**
 * minimum-window-substring.ts - Smallest Window Containing a Pattern.
 *
 * Find the shortest contiguous slice of text that contains every character of
 * pattern with the required multiplicity. A sliding window keeps counts of the
 * pattern characters still missing: the right end grows until the window is
 * covered, then the left end shrinks while the window stays valid, recording the
 * shortest cover seen. Each index enters and leaves the window once.
 *
 *   Time:  O(n + m)
 *   Space: O(alphabet)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

function makeText(
    text: string,
    pattern: string,
    left: number,
    right: number,
    bestStart: number,
    bestEnd: number,
): VisualEntity[] {
    const main = makeCharacters(text, "text").map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (bestStart >= 0 && index >= bestStart && index <= bestEnd) state = "sorted";
        else if (index >= left && index <= right) state = "active";
        else if (index === right) state = "comparing";
        return { ...char, state };
    });
    const pat = makeCharacters(pattern, "pattern").map((char) => ({ ...char, state: "highlight" as EntityState }));
    return [...main, ...pat];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; pattern?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "ADOBECODEBANC";
    const pattern = typeof task.pattern === "string" ? task.pattern : "ABC";
    let step = 0;

    const summary = (remaining: Map<string, number>): string[] =>
        [...remaining.entries()].map(([char, count]) => `${char}:${count}`);

    const frame = (
        description: string,
        codeLineNumber: number,
        left: number,
        right: number,
        bestStart: number,
        bestEnd: number,
        meta: VisualFrame["meta"],
    ): VisualFrame => {
        const result: VisualFrame = {
            stepNumber: step,
            entities: makeText(text, pattern, left, right, bestStart, bestEnd),
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta: {
                text,
                pattern,
                left,
                right,
                best: bestStart >= 0 ? text.slice(bestStart, bestEnd + 1) : "",
                bestLength: bestStart >= 0 ? bestEnd - bestStart + 1 : 0,
                ...meta,
            },
        };
        step += 1;
        return result;
    };

    const remaining = new Map<string, number>();
    for (const char of pattern) remaining.set(char, (remaining.get(char) ?? 0) + 1);
    let missing = pattern.length;

    yield frame(
        `Find the smallest window of "${text}" containing all of "${pattern}".`,
        0,
        0,
        -1,
        -1,
        -1,
        { missing, remaining: summary(remaining) },
    );

    if (pattern.length === 0) {
        yield frame("The pattern is empty, so the empty window is the answer.", 6, 0, -1, -1, -1, { missing: 0 });
        return;
    }

    yield frame("Scan right from 0, growing a window until it covers the pattern.", 1, 0, -1, -1, -1, { missing, remaining: summary(remaining) });

    let left = 0;
    let bestStart = -1;
    let bestEnd = -1;
    for (let right = 0; right < text.length; right += 1) {
        const char = text[right] as string;
        if (remaining.has(char)) {
            const count = remaining.get(char) as number;
            if (count > 0) missing -= 1;
            remaining.set(char, count - 1);
        }
        yield frame(
            `Include text[${right}] = '${char}'; ${missing} pattern character(s) still missing.`,
            2,
            left,
            right,
            bestStart,
            bestEnd,
            { missing, remaining: summary(remaining) },
        );

        while (missing === 0) {
            yield frame(
                `Window [${left}, ${right}] covers the pattern; try to shrink it.`,
                3,
                left,
                right,
                bestStart,
                bestEnd,
                { missing, remaining: summary(remaining) },
            );

            if (bestStart < 0 || right - left + 1 < bestEnd - bestStart + 1) {
                bestStart = left;
                bestEnd = right;
                yield frame(
                    `New best window "${text.slice(bestStart, bestEnd + 1)}" of length ${bestEnd - bestStart + 1}.`,
                    4,
                    left,
                    right,
                    bestStart,
                    bestEnd,
                    { missing, remaining: summary(remaining) },
                );
            }

            const drop = text[left] as string;
            if (remaining.has(drop)) {
                const count = remaining.get(drop) as number;
                remaining.set(drop, count + 1);
                if (count + 1 > 0) missing += 1;
            }
            left += 1;
            yield frame(
                `Exclude text[${left - 1}] = '${drop}' and move left to ${left}.`,
                5,
                left,
                right,
                bestStart,
                bestEnd,
                { missing, remaining: summary(remaining) },
            );
        }
    }

    yield frame(
        bestStart >= 0
            ? `Done: the smallest covering window is "${text.slice(bestStart, bestEnd + 1)}" of length ${bestEnd - bestStart + 1}.`
            : "Done: no window contains every pattern character.",
        6,
        left,
        text.length - 1,
        bestStart,
        bestEnd,
        { missing, remaining: summary(remaining) },
    );
}

const module: AlgorithmModule = {
    id: "minimum-window-substring",
    name: "Minimum Window Substring",
    category: "string",
    complexity: { time: "O(n + m)", space: "O(alphabet)" },
    defaultInput: { text: "ADOBECODEBANC", pattern: "ABC" },
    visualType: "text",
    run,
    pseudocode: [
        "count how many of each pattern character are still needed",
        "for each right end of the window:",
        "include text[right], decreasing its remaining need",
        "while every pattern character is covered:",
        "if the window is shorter than the best so far, remember it",
        "exclude text[left] and advance left",
        "done: report the smallest covering window",
    ],
    education: {
        intuition:
            "Grow a window to the right until it contains everything the pattern needs, then shrink it from the left as long as it still does. Every time it stops being valid, grow again. The shortest valid window seen during the shrinking phases is the answer, and no window is examined twice.",
        invariants: [
            "The remaining counts equal the pattern counts minus the characters currently in the window.",
            "missing is zero exactly when the window covers the pattern.",
            "The best window recorded so far is a valid cover and no longer than the current one when it is updated.",
        ],
        correctness:
            "For every right end, the inner loop shrinks the left end until the window is minimal for that right end, because it stops exactly when removing one more character would break coverage. Any optimal window ends at some right index and starts at or after the minimal left for that index, so its length is at least the candidate recorded there. Taking the minimum over all right ends therefore yields a shortest covering window.",
        complexityRationale:
            "The right pointer visits each index once and the left pointer only moves forward, so the total inner-loop work is O(n). Building the pattern counts costs O(m), and the maps hold at most one entry per distinct character, giving O(alphabet) space.",
        uses: [
            "Log and trace slicing around a set of required events",
            "Text search with repeated pattern symbols",
            "Streaming detection of the shortest segment satisfying quotas",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, sliding-window exercises",
            "LeetCode 76, Minimum Window Substring, for the canonical statement",
        ],
        workedExample:
            'For text "ADOBECODEBANC" and pattern "ABC", the window around "ADOBEC" is valid but long; later "BANC" contains A, B, and C in length 4, which is the minimum.',
    },
};

export default module;
