/**
 * ratcliff-obershelp-similarity.ts - Gestalt pattern matching similarity.
 *
 * The Ratcliff-Obershelp ratio measures how much two strings have in common.
 * It finds the longest matching block, records it, and recurses into the parts
 * before and after that block. With a matched length M and a total length T the
 * similarity is 2M / T, the score Python's difflib.SequenceMatcher reports.
 *
 *   Time:  O(n^2) typical, O(n^3) worst case
 *   Space: O(n + m) for the strings and the match list
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface Block {
    aStart: number;
    bStart: number;
    size: number;
}

/**
 * Find the longest block shared by the two ranges.
 *
 * @param a First string.
 * @param b Second string.
 * @param alo Start of the active range in a.
 * @param ahi End of the active range in a (exclusive).
 * @param blo Start of the active range in b.
 * @param bhi End of the active range in b (exclusive).
 * @returns The earliest longest matching block, or a zero-size block.
 */
function longestBlock(a: string, b: string, alo: number, ahi: number, blo: number, bhi: number): Block {
    let best: Block = { aStart: alo, bStart: blo, size: 0 };
    const width = bhi - blo;
    let previous = new Array<number>(width + 1).fill(0);
    for (let i = alo + 1; i <= ahi; i += 1) {
        const current = new Array<number>(width + 1).fill(0);
        for (let j = blo + 1; j <= bhi; j += 1) {
            if (a[i - 1] === b[j - 1]) {
                const size = (previous[j - blo - 1] ?? 0) + 1;
                current[j - blo] = size;
                if (size > best.size) best = { aStart: i - size, bStart: j - size, size };
            }
        }
        previous = current;
    }
    return best;
}

/** Paint matched characters green, the active range yellow, and the rest idle. */
function paint(
    entities: VisualEntity[],
    matched: Block[],
    side: "aStart" | "bStart",
    lo: number,
    hi: number,
): VisualEntity[] {
    return entities.map((entity) => {
        const index = Number(entity.metadata["index"]);
        let state: EntityState = "idle";
        if (matched.some((block) => index >= block[side] && index < block[side] + block.size)) state = "sorted";
        else if (index >= lo && index < hi) state = "comparing";
        return { ...entity, state };
    });
}

/**
 * The Ratcliff-Obershelp generator.
 *
 * @param input `{ a, b }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: string; b?: string } | null) ?? {};
    const a = typeof task.a === "string" ? task.a : "xabcdey";
    const b = typeof task.b === "string" ? task.b : "pabcdq";

    const matches: Block[] = [];
    let step = 0;
    let activeRange: [number, number, number, number] = [0, a.length, 0, b.length];

    const frame = (description: string, codeLineNumber: number): VisualFrame => ({
        stepNumber: step,
        entities: [
            ...paint(makeCharacters(a, "a"), matches, "aStart", activeRange[0], activeRange[1]),
            ...paint(makeCharacters(b, "b"), matches, "bStart", activeRange[2], activeRange[3]),
        ],
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: {
            matches: matches.map((block) => [block.aStart, block.bStart, block.size]),
            matched: matches.reduce((total, block) => total + block.size, 0),
            a,
            b,
        },
    });

    yield frame(`Compare "${a}" with "${b}" using longest matching blocks.`, 0);
    step += 1;

    function* explore(alo: number, ahi: number, blo: number, bhi: number): Generator<VisualFrame, void, unknown> {
        activeRange = [alo, ahi, blo, bhi];
        yield frame(`Search the range a[${alo}, ${ahi}) against b[${blo}, ${bhi}).`, 1);
        step += 1;

        const block = longestBlock(a, b, alo, ahi, blo, bhi);
        if (block.size === 0) {
            yield frame("No nonempty block remains in this range.", 2);
            step += 1;
            return;
        }

        matches.push(block);
        yield frame(
            `Match "${a.slice(block.aStart, block.aStart + block.size)}" at a[${block.aStart}] and b[${block.bStart}] (length ${block.size}).`,
            3,
        );
        step += 1;

        activeRange = [alo, block.aStart, blo, block.bStart];
        yield frame("Recurse into the region before the block.", 4);
        step += 1;
        yield* explore(alo, block.aStart, blo, block.bStart);

        activeRange = [
            block.aStart + block.size,
            ahi,
            block.bStart + block.size,
            bhi,
        ];
        yield frame("Recurse into the region after the block.", 5);
        step += 1;
        yield* explore(block.aStart + block.size, ahi, block.bStart + block.size, bhi);
    }

    yield* explore(0, a.length, 0, b.length);

    activeRange = [0, a.length, 0, b.length];
    const matched = matches.reduce((total, block) => total + block.size, 0);
    yield frame(`Add the block lengths: ${matches.map((block) => block.size).join(" + ") || 0} = ${matched}.`, 6);
    step += 1;

    const total = a.length + b.length;
    const ratio = total === 0 ? 1 : (2 * matched) / total;
    yield frame(`Similarity is 2 · ${matched} / ${total} = ${ratio.toFixed(4)}.`, 7);
}

/** The Ratcliff-Obershelp module, registered with the engine. */
const module: AlgorithmModule = {
    id: "ratcliff-obershelp-similarity",
    name: "Ratcliff-Obershelp Similarity",
    category: "string",
    complexity: { time: "O(n²) typical, O(n³) worst", space: "O(n + m)" },
    defaultInput: { a: "xabcdey", b: "pabcdq" },
    visualType: "text",
    run,
    pseudocode: [
        "set up the two strings and an empty match list",
        "find the longest block shared by the active ranges",
        "if no nonempty block remains, stop this range",
        "record the block as a match",
        "recurse into the part before the block",
        "recurse into the part after the block",
        "sum the matched lengths",
        "similarity = 2 · matched / (|a| + |b|)",
    ],
    education: {
        intuition:
            "Two strings are similar when they share long stretches in the same order. Ratcliff-Obershelp finds the single longest shared stretch, then repeats the search on the left and right leftovers, so every shared region is discovered exactly once.",
        invariants: [
            "Recorded blocks never overlap and each is a common substring of the two inputs.",
            "Every character outside the recorded blocks lies in exactly one pending range.",
            "The matched total is the sum of the recorded block lengths.",
        ],
        correctness:
            "The recursion partitions each input into the block plus the regions before and after it, and those regions are disjoint. A shared substring inside a region is found when that region is processed, so the union of the blocks is exactly the set of characters the recursive procedure attributes to matches. The ratio is a monotone function of that total, which is why identical strings score one and disjoint strings score zero.",
        complexityRationale:
            "Each range runs a dynamic-programming longest-common-substring scan taking the product of the two range lengths. Ranges shrink after every match, so typical inputs behave quadratically, while adversarial strings that peel off one character at a time reach cubic time. Only the two strings and the block list are retained.",
        uses: [
            "Fuzzy duplicate detection and record linkage",
            "Explaining similarity scores in diff and merge tools",
            "Ranking search suggestions by closeness",
        ],
        references: [
            "Ratcliff and Metzener, Pattern Matching: The Gestalt Approach, Dr. Dobb's Journal, 1988",
            "Python Software Foundation, difflib documentation (SequenceMatcher)",
        ],
        workedExample:
            'For "xabcdey" and "pabcdq" the longest block is "abcd" of length 4. The left leftovers "x" and "p" share nothing, and the right leftovers "ey" and "q" share nothing, so the ratio is 2 · 4 / 13 ≈ 0.6154.',
    },
};

export default module;
