/**
 * knuth-yao-ddg.ts - Exact Sampling with a Discrete Distribution Generating Tree.
 *
 * Every probability is written as a binary fraction over a common denominator.
 * Level by level, the bits decide how many terminal leaves each symbol gets and
 * how many nodes keep expanding. A random bit string then walks the tree; it
 * stops as soon as it lands in a leaf block. The tree is exact: each symbol's
 * total leaf mass equals its probability.
 *
 * Time O(bits^2) to build the tree and O(bits) to sample, space O(bits^2).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    weights?: number[];
    bits?: number;
    seed?: number;
}

interface Node {
    kind: "leaf" | "expand";
    symbol: number;
}

const DEFAULT_WEIGHTS = [3, 1, 4];
const DEFAULT_BITS = 3;

function normalize(weights: number[] | undefined, bits: number | undefined): { weights: number[]; bits: number } {
    const raw = (weights ?? DEFAULT_WEIGHTS).map((w) => Math.max(0, Math.floor(Number(w) || 0)));
    const total = raw.reduce((sum, w) => sum + w, 0);
    const wanted = Number.isFinite(bits) ? Math.floor(Number(bits)) : Math.ceil(Math.log2(Math.max(1, total)));
    if (raw.length === 0 || total === 0 || wanted < 1 || wanted > 12 || total !== 2 ** wanted) {
        return { weights: [...DEFAULT_WEIGHTS], bits: DEFAULT_BITS };
    }
    return { weights: raw, bits: wanted };
}

function buildLevels(weights: number[], bits: number): Node[][] {
    const levels: Node[][] = [];
    levels.push([{ kind: "expand", symbol: -1 }]);
    for (let level = 1; level <= bits; level += 1) {
        const previous = levels[level - 1] ?? [];
        const expansions = previous.filter((node) => node.kind === "expand").length;
        const total = expansions * 2;
        const leafCount = weights.reduce(
            (sum, weight) => sum + ((weight >> (bits - level)) & 1),
            0,
        );
        const nodes: Node[] = [];
        let symbol = 0;
        let remaining = weights[0] ? (weights[0] >> (bits - level)) & 1 : 0;
        for (let index = 0; index < total; index += 1) {
            if (index < leafCount) {
                while (remaining === 0 && symbol + 1 < weights.length) {
                    symbol += 1;
                    remaining = (weights[symbol] ?? 0) >> (bits - level) & 1;
                }
                nodes.push({ kind: "leaf", symbol });
                remaining -= 1;
            } else {
                nodes.push({ kind: "expand", symbol: -1 });
            }
        }
        levels.push(nodes);
    }
    return levels;
}

function makeCells(
    levels: Node[][],
    symbols: string[],
    active: [number, number] | null,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const cols = 2 ** Math.max(0, levels.length - 1);
    for (let level = 0; level < levels.length; level += 1) {
        for (let index = 0; index < cols; index += 1) {
            const node = levels[level]?.[index];
            const isActive = active !== null && active[0] === level && active[1] === index;
            const state: EntityState = !node
                ? "unvisited"
                : isActive
                  ? "comparing"
                  : node.kind === "leaf"
                    ? "sorted"
                    : "visited";
            cells.push({
                id: `cell-${level}-${index}`,
                type: "cell",
                label: node ? (node.kind === "leaf" ? (symbols[node.symbol] ?? "?") : "E") : "-",
                value: node ? (node.kind === "leaf" ? node.symbol : -1) : -2,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: level, col: index, kind: node?.kind ?? "none", symbol: node?.symbol ?? -1 },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const { weights, bits } = normalize(task.weights, task.bits);
    const seed = Number.isFinite(task.seed) ? Math.floor(Number(task.seed)) >>> 0 : 12345;
    const symbols = weights.map((_, index) => String.fromCharCode(65 + index));

    let state = seed >>> 0;
    const nextBit = (): number => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return (state >>> 31) & 1;
    };

    const levels = buildLevels(weights, bits);
    const leafCounts = levels.map((nodes) => nodes.filter((node) => node.kind === "leaf").length);
    const cumulative: number[][] = [];
    for (let level = 1; level < levels.length; level += 1) {
        const row: number[] = [];
        let running = 0;
        for (const weight of weights) {
            running += (weight >> (bits - level)) & 1;
            row.push(running);
        }
        cumulative.push(row);
    }

    let step = 0;
    const snap = (
        description: string,
        line: number,
        active: [number, number] | null,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(levels, symbols, active),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            bits,
            weights: [...weights],
            symbols: [...symbols],
            leafCounts: [...leafCounts],
            expansions: levels.map((nodes) => nodes.filter((node) => node.kind === "expand").length),
            sampled: "",
            path: [],
            ...extra,
        },
    });

    yield snap(
        `Weights ${weights.join(", ")} over ${2 ** bits} equally likely bit strings: ${weights.map((w) => `${w}/${2 ** bits}`).join(", ")}.`,
        0,
        null,
    );
    step += 1;
    yield snap("A single expanding root starts the tree.", 1, [0, 0]);
    step += 1;

    for (let level = 1; level <= bits; level += 1) {
        yield snap(
            `Level ${level}: place ${leafCounts[level]} leaf node(s) from the next binary digit of each weight.`,
            2,
            [level, 0],
        );
        step += 1;
        const expansions = levels[level]?.filter((node) => node.kind === "expand").length ?? 0;
        yield snap(
            `Level ${level}: the remaining ${expansions} node(s) expand into ${expansions * 2} child node(s).`,
            3,
            [level, leafCounts[level] ?? 0],
        );
        step += 1;
    }

    yield snap("Draw random bits and enter the root's first child.", 4, [0, 0]);
    step += 1;

    const path: number[] = [];
    let level = 0;
    let index = 0;
    while (level <= bits) {
        const leaves = leafCounts[level] ?? 0;
        if (level > 0 && index < leaves) {
            let symbol = 0;
            const row = cumulative[level - 1] ?? [];
            while (symbol + 1 < row.length && (row[symbol] ?? 0) <= index) symbol += 1;
            yield snap(
                `Position ${index} at level ${level} is inside the leaf block, so output ${symbols[symbol]}.`,
                5,
                [level, index],
                { sampled: symbols[symbol] ?? "", path: [...path] },
            );
            step += 1;
            yield snap(
                `Sampled ${symbols[symbol]} with probability ${(weights[symbol] ?? 0)}/${2 ** bits}.`,
                7,
                [level, index],
                { sampled: symbols[symbol] ?? "", path: [...path] },
            );
            return;
        }
        const expansion = index - leaves;
        const bit = nextBit();
        index = 2 * expansion + bit;
        level += 1;
        path.push(bit);
        yield snap(
            `Skip ${leaves} leaf position(s), take bit ${bit}, and move to node ${index} at level ${level}.`,
            6,
            [level, index],
            { path: [...path] },
        );
        step += 1;
    }
}

const module: AlgorithmModule = {
    id: "knuth-yao-ddg",
    name: "Knuth-Yao Sampling (DDG Tree)",
    category: "dynamic-programming",
    complexity: { time: "O(bits^2)", space: "O(bits^2)" },
    defaultInput: { weights: [3, 1, 4], bits: 3, seed: 12345 },
    visualType: "grid",
    run,
    pseudocode: [
        "write every weight as a binary fraction over the common denominator 2^bits",
        "start with a single expanding root node",
        "at each level place the leaves required by the next binary digit of each weight",
        "mark every remaining node as expanding, and give it two children",
        "draw random bits and start at the root's first child",
        "if the current position lies in the leaf block, output that symbol",
        "otherwise skip the leaf block and descend with the next bit",
        "done: report the sampled symbol",
    ],
    education: {
        intuition:
            "A fair coin produces each bit string of length b with probability 2 to the minus b. If a symbol owns w of the 2^b strings, it should appear with probability w over 2^b. The DDG tree assigns strings to symbols level by level: at each level the binary digit of a weight says how many terminal leaves it needs, and the leftover nodes keep splitting. Walking the tree with random bits therefore samples exactly the requested distribution, using only fair bits.",
        invariants: [
            "At every level the number of nodes equals twice the number of expanding nodes on the previous level.",
            "The leaves at a level, in symbol order, consume exactly the binary digits of the weights at that level.",
            "After the final level every node is a leaf, because the weights sum to 2^bits.",
        ],
        correctness:
            "Each bit string of length b reaches exactly one node at level b, and the tree is full, so the leaf probabilities partition 1. A symbol owns exactly the leaves dictated by its binary expansion, and a leaf at level l is reached by 2^{-l} of the strings, so its total mass is the sum of its binary digits times the corresponding powers of one half, which is its weight over 2^bits. The sampling walk follows these strings one bit at a time, so its output distribution is exactly the input distribution.",
        complexityRationale:
            "There are b levels and at most 2^b nodes per level, but the total number of nodes is bounded by the sum of the expanding counts, which is O(2^b) in the worst case; for the small demonstrations here b is tiny. The sampling walk uses one bit per level, so O(b) time and O(b) memory, and the full tree is O(b 2^b) in the worst case.",
        uses: [
            "Exact random sampling when only fair bits are available",
            "Randomized algorithms that need reproducible draws from a discrete distribution",
            "Teaching the link between binary expansions and tree-based sampling",
        ],
        references: [
            "Knuth and Yao, The Complexity of Nonuniform Random Number Generation, 1976",
            "Devroye, Non-Uniform Random Variate Generation, Springer, 1986",
        ],
        workedExample:
            "For weights 3, 1, 4 over 8 strings, level one needs one leaf, so symbol A owns one half; the other half expands. At level two the remaining mass splits again, and by level three every node is a leaf. A is reached with mass 3/8, B with 1/8, and C with 4/8, matching the weights exactly.",
    },
};

export default module;
