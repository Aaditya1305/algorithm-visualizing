/**
 * tunstall-coding.ts - Tunstall (variable-to-fixed) coding.
 *
 * Tunstall coding is the mirror image of Huffman coding. Instead of giving
 * frequent symbols short codewords, it grows a dictionary of input phrases so
 * that the most probable phrase is split first, and every finished phrase gets
 * the same fixed-length codeword. The result is a variable-to-fixed code that
 * is optimal for a memoryless source when the dictionary is complete.
 *
 *   Time:  O(leaves * alphabet + text length * phrase length)
 *   Space: O(leaves) for the dictionary
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Leaf {
    phrase: string;
    probability: number;
    code: string;
}

function leafCells(leaves: Leaf[], active: number): VisualEntity[] {
    return leaves.map((leaf, index) => ({
        id: `leaf-${index}`,
        type: "cell" as const,
        label: leaf.code ? `${leaf.phrase || "ε"}→${leaf.code}` : leaf.phrase || "ε",
        value: leaf.probability,
        state: (index === active ? "active" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index, probability: leaf.probability },
    }));
}

function textCells(text: string, position: number): VisualEntity[] {
    return text.split("").map((char, index) => ({
        id: `txt-${index}`,
        type: "cell" as const,
        label: char,
        value: char,
        state: (index < position ? "sorted" : index === position ? "comparing" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 1, col: index, char },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; bits?: number } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "ababbaabab";
    const bits = Math.min(6, Math.max(2, Math.trunc(task.bits ?? 3)));
    const target = 1 << bits;
    const alphabet = [...new Set(text.split(""))].sort();
    const symbols = alphabet.length > 0 ? alphabet : ["a"];
    const counts = new Map<string, number>();
    for (const ch of text) counts.set(ch, (counts.get(ch) ?? 0) + 1);
    const total = text.length || 1;

    let leaves: Leaf[] =
        symbols.length === 1
            ? [{ phrase: symbols[0], probability: 1, code: "" }]
            : [{ phrase: "", probability: 1, code: "" }];

    let step = 0;
    const frame = (
        entities: VisualEntity[],
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities,
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { rows: 2, cols: Math.max(text.length, leaves.length), ...meta },
    });

    yield frame(
        [...leafCells(leaves, -1), ...textCells(text, 0)],
        `Building a Tunstall dictionary with ${target} leaves from "${text}".`,
        0,
        { leaves: leaves.length, target, bits },
    );

    if (symbols.length > 1) {
        while (leaves.length < target) {
            let best = 0;
            for (let i = 1; i < leaves.length; i += 1) {
                if (leaves[i].probability > leaves[best].probability) best = i;
            }
            const chosen = leaves[best];
            const children: Leaf[] = symbols.map((sym) => ({
                phrase: chosen.phrase + sym,
                probability: chosen.probability * ((counts.get(sym) ?? 0) / total),
                code: "",
            }));
            leaves = [...leaves.slice(0, best), ...children, ...leaves.slice(best + 1)];
            yield frame(
                [...leafCells(leaves, -1), ...textCells(text, 0)],
                `Expanded the most probable phrase "${chosen.phrase || "ε"}" into ${children.length} children; ${leaves.length} of ${target} leaves ready.`,
                1,
                { leaves: leaves.length, target, bits },
            );
        }
    }

    const width = Math.max(1, Math.ceil(Math.log2(leaves.length)));
    const ordered = [...leaves].sort((a, b) => (a.phrase < b.phrase ? -1 : a.phrase > b.phrase ? 1 : 0));
    ordered.forEach((leaf, index) => {
        leaf.code = index.toString(2).padStart(width, "0");
    });
    leaves = ordered;

    yield frame(
        [...leafCells(leaves, -1), ...textCells(text, 0)],
        `Dictionary complete: ${leaves.length} phrases encoded with ${width} bit(s) each.`,
        2,
        {
            leaves: leaves.length,
            target,
            bits,
            width,
            dictionary: leaves.map((leaf) => ({ phrase: leaf.phrase, code: leaf.code })),
        },
    );

    let position = 0;
    let encoded = "";
    while (position < text.length) {
        let match = -1;
        for (let i = 0; i < leaves.length; i += 1) {
            const phrase = leaves[i].phrase;
            if (
                phrase.length > 0 &&
                text.startsWith(phrase, position) &&
                (match < 0 || phrase.length > leaves[match].phrase.length)
            ) {
                match = i;
            }
        }
        if (match < 0) break;
        const leaf = leaves[match];
        yield frame(
            [...leafCells(leaves, match), ...textCells(text, position)],
            `At position ${position} the longest phrase is "${leaf.phrase}".`,
            3,
            { position, phrase: leaf.phrase, code: leaf.code },
        );
        encoded += leaf.code;
        position += leaf.phrase.length;
        yield frame(
            [...leafCells(leaves, match), ...textCells(text, position)],
            `Emitted ${leaf.code}; ${position} of ${text.length} characters consumed.`,
            4,
            { position, phrase: leaf.phrase, code: leaf.code, encoded },
        );
    }

    yield frame(
        [...leafCells(leaves, -1), ...textCells(text, position)],
        `Encoded ${encoded.length} bit(s) for ${position} of ${text.length} character(s).`,
        5,
        {
            leaves: leaves.length,
            target,
            bits,
            width,
            encoded,
            dictionary: leaves.map((leaf) => ({ phrase: leaf.phrase, code: leaf.code })),
        },
    );
}

const module: AlgorithmModule = {
    id: "tunstall-coding",
    name: "Tunstall Coding",
    category: "string",
    complexity: { time: "O(leaves * alphabet + n * phrase)", space: "O(leaves)" },
    defaultInput: { text: "ababbaabab", bits: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with a single leaf holding the empty phrase",
        "while the leaf count is below 2^k, expand the most probable leaf into its children",
        "assign every finished leaf a fixed-length binary code",
        "scan the input and find the longest phrase that matches here",
        "emit that phrase's code and advance by the phrase length",
        "done: the concatenated codes form the output",
    ],
    education: {
        intuition:
            "Tunstall coding flips the usual compression idea. Rather than shortening the codes of common symbols, it groups input characters into phrases and makes the common phrases short, then gives every phrase the same number of output bits. Expanding the most probable phrase first keeps the average phrase long for likely text, so fewer bits are spent per input character.",
        invariants: [
            "The leaves of the phrase tree always form a prefix-free set.",
            "Every leaf probability equals the product of its symbols' probabilities.",
            "The leaf with the largest probability is the one chosen for the next expansion.",
            "Every finished phrase receives a code of the same fixed width.",
        ],
        correctness:
            "Expanding a leaf replaces it by all of its children, so the leaf set stays prefix-free and complete and every input can be parsed greedily into phrases. Assigning distinct fixed-width codes to the leaves makes the mapping from phrases to bits injective, so decoding a code recovers exactly the phrase that produced it. Greedy longest-match parsing is well defined because the leaf set is prefix-free.",
        complexityRationale:
            "Each expansion scans the current leaves for the maximum, and at most 2^k leaves are ever created, giving O(leaves * alphabet) construction work. Encoding compares phrases at each text position, bounded by the number of leaves times the longest phrase, and the dictionary itself is the only storage beyond the emitted frames.",
        uses: [
            "Low-complexity entropy coding in hardware",
            "Variable-to-fixed codes for memoryless sources",
            "Teaching the dual of Huffman coding",
        ],
        references: [
            "Tunstall, Synthesis of Noiseless Compression Codes, Georgia Institute of Technology, 1967",
            "Sayood, Introduction to Data Compression, Chapter 5",
        ],
        workedExample:
            'For "ababbaabab" with 3-bit codes, the tree starts with the empty phrase and repeatedly splits the most probable leaf. Once 8 leaves exist each gets a 3-bit code, and scanning the text emits one code per matched phrase.',
    },
};

export default module;
