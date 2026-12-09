/**
 * spaced-seed-matching.ts - Filter-and-verify matching with a spaced seed.
 *
 * A spaced seed is a binary mask over the pattern: 1 marks a position that
 * must match during the fast filter, 0 marks a don't-care position. The
 * filter compares only the required positions, so most alignments are
 * rejected after a few character checks. Survivors are verified character by
 * character. This seed-and-extend split is the idea behind read mappers such
 * as BLAST and PatternHunter.
 *
 *   Time:  O(n * m) worst case; O(n * (seed weight + m)) with few survivors
 *   Space: O(m)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * Build one character entity per text character with per-index states.
 *
 * @param text The text to display.
 * @param states Optional index to state overrides.
 * @returns Character entities for the text layout.
 */
function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

/**
 * Expand a seed mask to the pattern length. Positions past the mask are
 * don't-care, and an empty mask requires nothing.
 *
 * @param seed The 0/1 mask, required positions marked with 1.
 * @param length The pattern length.
 * @returns One boolean per pattern position.
 */
function requiredPositions(seed: string, length: number): boolean[] {
    return Array.from({ length }, (_, j) => j < seed.length && seed[j] === "1");
}

/**
 * The spaced-seed matching generator.
 *
 * @param input `{ text, pattern, seed }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; pattern?: string; seed?: string } | null) ?? {};
    const text = task.text ?? "GACATACGT";
    const pattern = task.pattern ?? "ACGT";
    const seed = task.seed ?? "11";

    const n = text.length;
    const m = pattern.length;
    const required = requiredPositions(seed, m);
    const hits: number[] = [];
    let seedChecks = 0;
    let verifications = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeText(text),
        edges: [],
        description: `Searching "${pattern}" in "${text}" with seed ${seed || "(none)"}.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { pattern, seed, hits: [...hits] },
    };
    step += 1;

    if (m === 0 || m > n) {
        yield {
            stepNumber: step,
            entities: makeText(text),
            edges: [],
            description:
                m === 0
                    ? "The pattern is empty, so there is nothing to match."
                    : "The pattern is longer than the text.",
            codeLineNumber: 6,
            layout: "text",
            meta: { seedChecks, verifications, hits: [] },
        };
        return;
    }

    for (let i = 0; i + m <= n; i += 1) {
        const windowStates = new Map<number, EntityState>();
        for (let j = 0; j < m; j += 1) {
            windowStates.set(i + j, required[j] ? "comparing" : "highlight");
        }
        yield {
            stepNumber: step,
            entities: makeText(text, windowStates),
            edges: [],
            description: `Aligning the seed at ${i}: 1 = required position, 0 = don't care.`,
            codeLineNumber: 1,
            layout: "text",
            meta: { alignment: i, seedChecks, verifications, hits: [...hits] },
        };
        step += 1;

        let survives = true;
        let firstMismatch = -1;
        for (let j = 0; j < m; j += 1) {
            if (!required[j]) continue;
            if (text[i + j] !== pattern[j]) {
                survives = false;
                firstMismatch = i + j;
                break;
            }
        }
        seedChecks += 1;

        const seedStates = new Map<number, EntityState>();
        for (let j = 0; j < m; j += 1) {
            const index = i + j;
            if (!required[j]) seedStates.set(index, "highlight");
            else if (index === firstMismatch) seedStates.set(index, "error");
            else seedStates.set(index, survives ? "sorted" : "visited");
        }
        yield {
            stepNumber: step,
            entities: makeText(text, seedStates),
            edges: [],
            description: survives
                ? `Seed survives at ${i}: every required position matches.`
                : `Seed rejects ${i}: position ${firstMismatch} differs.`,
            codeLineNumber: survives ? 2 : 3,
            layout: "text",
            meta: { alignment: i, seedChecks, verifications, hits: [...hits] },
        };
        step += 1;

        if (!survives) continue;

        verifications += 1;
        let full = true;
        let badOffset = -1;
        for (let j = 0; j < m; j += 1) {
            if (text[i + j] !== pattern[j]) {
                full = false;
                badOffset = j;
                break;
            }
        }
        const verifyStates = new Map<number, EntityState>();
        for (let j = 0; j < m; j += 1) {
            if (!full && j === badOffset) verifyStates.set(i + j, "error");
            else if (j < (full ? m : badOffset)) verifyStates.set(i + j, "sorted");
            else verifyStates.set(i + j, "visited");
        }
        if (full) hits.push(i);
        yield {
            stepNumber: step,
            entities: makeText(text, verifyStates),
            edges: [],
            description: full
                ? `Verification confirms "${pattern}" at ${i}.`
                : `Verification fails at ${i + badOffset}: the seed over-approximated.`,
            codeLineNumber: full ? 5 : 4,
            layout: "text",
            meta: { alignment: i, seedChecks, verifications, hits: [...hits] },
        };
        step += 1;
    }

    const finalStates = new Map<number, EntityState>();
    for (const start of hits) {
        for (let j = 0; j < m; j += 1) finalStates.set(start + j, "sorted");
    }
    yield {
        stepNumber: step,
        entities: makeText(text, finalStates),
        edges: [],
        description:
            hits.length === 0
                ? `No occurrence of "${pattern}".`
                : `Occurrences of "${pattern}" at ${hits.join(", ")}.`,
        codeLineNumber: 6,
        layout: "text",
        meta: { seedChecks, verifications, hits },
    };
}

/** The spaced-seed matching module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of comparing every pattern character at every alignment, a spaced seed checks a small set of well-chosen positions first. An alignment that disagrees anywhere in the seed cannot be a match, so it is dropped cheaply. Only the rare survivors pay for a full comparison. The gaps in the seed make it tolerant of small shifts and substitutions that a contiguous block would miss.",
        invariants: [
            "An alignment rejected by the seed filter is never a full match.",
            "Every reported hit survived the filter and passed full verification.",
            "Don't-care positions are never used to reject an alignment.",
            "The hit list depends only on the text and pattern, not on the seed.",
        ],
        correctness:
            "If an alignment is a true occurrence, every required seed position agrees because all pattern positions agree, so the filter can never discard a true match. The verifier then compares every position, so it accepts exactly the true occurrences. The seed therefore affects only how much work is done, not which hits are reported.",
        complexityRationale:
            "There are n - m + 1 alignments. Each pays O(seed weight) for the filter and O(m) only when it survives. In the worst case every alignment survives, giving O(n * m); with a selective seed the expected cost is O(n * seed weight) plus O(m) per hit.",
        uses: [
            "Read mapping and homology search in bioinformatics",
            "Fast candidate generation before exact verification",
            "Near-duplicate detection where a few positions may differ",
        ],
        references: [
            "Ma, Tromp, Li, PatternHunter: Faster and More Sensitive Homology Search, Bioinformatics 18 (2002)",
            "Altschul et al., Basic Local Alignment Search Tool, Journal of Molecular Biology 215 (1990)",
        ],
        workedExample:
            'With pattern "ACGT" and seed 11, only the first two positions are checked. The alignment "ACAT" survives the filter because A and C agree, but full verification fails at the third position. The alignment "ACGT" survives and verifies, so it is reported.',
    },
    id: "spaced-seed-matching",
    name: "Spaced-Seed Matching",
    category: "string",
    complexity: { time: "O(n * m) worst case", space: "O(m)" },
    defaultInput: { text: "GACATACGT", pattern: "ACGT", seed: "11" },
    visualType: "text",
    run,
    pseudocode: [
        "read the text, the pattern, and the seed mask",
        "align the seed under the text at position i",
        "compare only the mask's required positions",
        "if the seed is rejected, slide to the next alignment",
        "otherwise verify every pattern position",
        "if verification succeeds, record alignment i as a hit",
        "done: report all verified hits",
    ],
};

export default module;
