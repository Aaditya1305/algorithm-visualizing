/**
 * cartesian-tree-matching.ts - Match windows with the same Cartesian tree.
 *
 * The Cartesian tree of a sequence is the min-heap ordered binary tree whose
 * inorder traversal is the sequence. Two windows match when their trees have
 * the same shape, which is a stricter and more structural relation than plain
 * order-isomorphism. Encoding a tree as balanced parentheses turns the test
 * into string equality.
 *
 *   Time:  O(n · m²) for text length n and pattern length m
 *   Space: O(n + m)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Tree encoding with a separator so left and right subtrees stay distinct. */
function encode(values: number[]): string {
    if (values.length === 0) return "";
    let minIndex = 0;
    for (let i = 1; i < values.length; i += 1) {
        if ((values[i] ?? 0) < (values[minIndex] ?? 0)) minIndex = i;
    }
    const left = encode(values.slice(0, minIndex));
    const right = encode(values.slice(minIndex + 1));
    return `(${left}|${right})`;
}

function codes(text: string): number[] {
    return text.split("").map((char) => char.charCodeAt(0));
}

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
 * The Cartesian tree matching generator.
 *
 * @param input `{ text, pattern }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; pattern?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "21325";
    const pattern = typeof task.pattern === "string" ? task.pattern : "132";
    const m = pattern.length;
    const n = text.length;
    const patternEncoding = encode(codes(pattern));
    const matches: number[] = [];

    let step = 0;
    let windowStart = -1;
    let windowEncoding = "";
    let windowMatched = false;

    const frame = (description: string, codeLineNumber: number): VisualFrame => {
        const entities: VisualEntity[] = [];
        pattern.split("").forEach((char, col) => entities.push(cell(0, col, char, "highlight")));
        text.split("").forEach((char, col) => {
            const inWindow = windowStart >= 0 && col >= windowStart && col < windowStart + m;
            const inMatch = matches.some((start) => col >= start && col < start + m);
            const state: EntityState = inWindow ? "comparing" : inMatch ? "sorted" : "idle";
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
                windowStart,
                patternEncoding,
                windowEncoding,
                matched: windowMatched,
                matches: matches.slice(),
            },
        };
    };

    yield frame(`Search "${pattern}" in "${text}" by Cartesian tree shape.`, 0);
    step += 1;

    yield frame(`Pattern "${pattern}" encodes as ${patternEncoding}.`, 1);
    step += 1;

    for (let start = 0; start + m <= n; start += 1) {
        windowStart = start;
        windowMatched = false;
        yield frame(`Slide the window to position ${start}.`, 2);
        step += 1;

        const values = codes(text.slice(start, start + m));
        yield frame(`Build the Cartesian tree of "${text.slice(start, start + m)}".`, 3);
        step += 1;

        windowEncoding = encode(values);
        yield frame(`The window encodes as ${windowEncoding}.`, 4);
        step += 1;

        windowMatched = windowEncoding === patternEncoding;
        if (windowMatched) matches.push(start);
        yield frame(
            windowMatched
                ? `Encodings match, so record window ${start}.`
                : `Encodings differ (${windowEncoding} vs ${patternEncoding}).`,
            5,
        );
        step += 1;

        yield frame(`Advance the window past position ${start}.`, 6);
        step += 1;
    }

    windowStart = -1;
    windowMatched = false;
    yield frame(`Return ${matches.length} matching window(s): [${matches.join(", ")}].`, 7);
}

/** The Cartesian tree matching module, registered with the engine. */
const module: AlgorithmModule = {
    id: "cartesian-tree-matching",
    name: "Cartesian Tree Matching",
    category: "string",
    complexity: { time: "O(n · m²)", space: "O(n + m)" },
    defaultInput: { text: "21325", pattern: "132" },
    visualType: "grid",
    run,
    pseudocode: [
        "build the Cartesian tree of the pattern",
        "encode that tree as a nested string",
        "slide a window of length m over the text",
        "build the Cartesian tree of the window",
        "encode the window tree the same way",
        "if the encodings match, record the window start",
        "move the window one position right",
        "return every recorded start",
    ],
    education: {
        intuition:
            "Relative order alone is not enough to describe a sequence: [1,3,2] and [2,3,1] have the same ranks but different shapes. The Cartesian tree captures where the minima sit, so matching trees finds windows with the same structural pattern even when the values differ.",
        invariants: [
            "The parentheses encoding is a bijection between ordered binary tree shapes and balanced strings.",
            "Every recorded window has an encoding equal to the pattern's.",
            "Inorder traversal of a window's tree reproduces the window.",
        ],
        correctness:
            "The leftmost minimum is the root, and the parts to its left and right form the subtrees, so the recursive encoding uniquely determines the tree. Two windows match exactly when their encodings are equal, which is exactly when their Cartesian trees are isomorphic as ordered trees. Scanning every window therefore records every match and nothing else.",
        complexityRationale:
            "Each window of length m is encoded in O(m²) time because finding minima and slicing costs up to m per recursion level. There are n - m + 1 windows, giving the cubic-in-m bound for a single pattern. The encodings and the two strings are linear in size.",
        uses: [
            "Structural pattern matching in time series and stock prices",
            "Finding repeated shapes in genomic sequences",
            "Teaching the difference between order-isomorphism and tree-isomorphism",
        ],
        references: [
            "Park, Amir, Landau, Park, String matching with Cartesian trees, Theoretical Computer Science, 2019",
            "Vuillemin, A unifying look at data structures, Communications of the ACM, 1980",
        ],
        workedExample:
            'For the pattern "132" the root is 1, with a right subtree rooted at 2 whose left child is 3. A window such as "132" matches, while "231" has the mirror-image tree and does not.',
    },
};

export default module;
