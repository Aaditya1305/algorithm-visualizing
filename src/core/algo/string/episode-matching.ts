/**
 * episode-matching.ts - Minimal text windows that contain a pattern as a subsequence.
 *
 * An episode is the shortest stretch of text in which the pattern appears in
 * order, gaps allowed. For each start the algorithm matches the pattern
 * forward, then matches it backward from that end to pull the left edge as far
 * right as possible. The resulting window is minimal, and the scan resumes one
 * position after its start so overlapping episodes are not lost.
 *
 *   Time:  O(n · m) for text length n and pattern length m
 *   Space: O(1) beyond the output
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(row: number, col: number, label: string, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

/**
 * The episode matching generator.
 *
 * @param input `{ text, pattern }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; pattern?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "abcabacbab";
    const pattern = typeof task.pattern === "string" ? task.pattern : "abc";

    const windows: Array<[number, number]> = [];
    let scan = 0;
    let forward: number[] = [];
    let backward: number[] = [];
    let step = 0;

    const frame = (description: string, codeLineNumber: number): VisualFrame => {
        const entities: VisualEntity[] = [];
        pattern.split("").forEach((char, col) => entities.push(cell(0, col, char, "highlight")));
        text.split("").forEach((char, col) => {
            let state: EntityState = "idle";
            if (backward.includes(col)) state = "highlight";
            else if (forward.includes(col)) state = "comparing";
            else if (windows.some(([start, end]) => col >= start && col <= end)) state = "sorted";
            entities.push(cell(1, col, char, state));
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                text,
                pattern,
                scan,
                forward: forward.slice(),
                backward: backward.slice(),
                windows: windows.map(([start, end]) => [start, end]),
            },
        };
    };

    yield frame(`Find windows of "${text}" containing "${pattern}" as a subsequence.`, 0);
    step += 1;

    if (pattern.length > 0) {
        while (scan < text.length) {
            forward = [];
            backward = [];
            let matched = 0;
            let end = -1;
            for (let i = scan; i < text.length && matched < pattern.length; i += 1) {
                if (text[i] === pattern[matched]) {
                    forward.push(i);
                    matched += 1;
                    yield frame(`Forward: pattern character ${matched} of ${pattern.length} at text position ${i}.`, 1);
                    step += 1;
                    if (matched === pattern.length) end = i;
                }
            }
            if (end === -1) {
                yield frame(`The pattern cannot be completed from position ${scan}.`, 2);
                step += 1;
                break;
            }

            let backMatched = 0;
            let start = -1;
            for (let i = end; i >= 0 && backMatched < pattern.length; i -= 1) {
                if (text[i] === pattern[pattern.length - 1 - backMatched]) {
                    backward.push(i);
                    backMatched += 1;
                    yield frame(`Backward: pattern character ${pattern.length - backMatched + 1} at text position ${i}.`, 3);
                    step += 1;
                    if (backMatched === pattern.length) start = i;
                }
            }

            windows.push([start, end]);
            yield frame(`Record the minimal window [${start}, ${end}].`, 4);
            step += 1;

            scan = start + 1;
            yield frame(`Resume the scan at position ${scan}.`, 5);
            step += 1;
        }
    }

    yield frame(`Return ${windows.length} minimal window(s).`, 6);
}

/** The episode matching module, registered with the engine. */
const module: AlgorithmModule = {
    id: "episode-matching",
    name: "Episode Matching",
    category: "string",
    complexity: { time: "O(n · m)", space: "O(1)" },
    defaultInput: { text: "abcabacbab", pattern: "abc" },
    visualType: "grid",
    run,
    pseudocode: [
        "set the scan start to the beginning of the text",
        "match the pattern forward from the start as a subsequence",
        "if the pattern cannot be completed, stop",
        "shrink the window by matching the pattern backward from its end",
        "record the resulting minimal window",
        "resume the scan just after the window start",
        "return every recorded window",
    ],
    education: {
        intuition:
            "Sometimes you care only that the letters of a pattern appear in order, not that they are adjacent. The tightest stretch around such an occurrence is called an episode, and finding all of them is useful for locating a sparse signal in a long stream.",
        invariants: [
            "The forward positions are increasing and spell a prefix of the pattern.",
            "The backward positions are decreasing and complete the pattern from the right.",
            "Every recorded window contains the pattern as a subsequence and no proper sub-window of it does.",
        ],
        correctness:
            "Greedy forward matching finishes at the earliest end where the pattern can complete, because taking each character as early as possible can only help. Matching backward from that end pulls the start to the latest possible position, so neither edge can move inward without losing the pattern. Resuming at start + 1 skips only windows contained in the one just recorded, so every minimal window is found exactly once.",
        complexityRationale:
            "Each forward and backward pass scans the current window once, and the scan pointer only moves right, so the total work is bounded by the product of the text and pattern lengths. Only a few indices and the output list are stored.",
        uses: [
            "Detecting ordered event sequences in logs or telemetry",
            "Finding sparse motifs in biological sequences",
            "Locating query terms that must appear in order within a document",
        ],
        references: [
            "Das, Ciriani, Karlsson, and Ukkonen, Episode matching, Lecture Notes in Computer Science, 1997",
            "Gusfield, Algorithms on Strings, Trees, and Sequences, subsequence matching",
        ],
        workedExample:
            'For "abcabacbab" and "abc", the first episode is [0, 2] ("abc"). The scan restarts at 1 and finds [3, 6] ("abac"), after which no further completion exists.',
    },
};

export default module;
