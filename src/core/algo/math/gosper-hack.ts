/**
 * gosper-hack.ts - Gosper's Hack for Enumerating Fixed-Popcount Bitmasks.
 *
 * To list every n-bit word with exactly k set bits in increasing order, start
 * from the smallest such word, 2^k - 1, and repeatedly apply
 *   c = x & -x              (lowest set bit)
 *   r = x + c               (carry into the next block)
 *   x = (((r ^ x) >> 2) / c) | r
 * which moves the lowest block of ones up and re-packs the remaining ones at
 * the bottom. Every iteration costs O(1) machine words.
 *
 *   Time:  O(C(n,k)) iterations
 *   Space: O(1) beyond the emitted frames
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function bars(pattern: number, bits: number): VisualEntity[] {
    if (bits === 0) {
        return [{
            id: "bar-empty",
            type: "bar" as const,
            label: "0",
            value: 0,
            state: "idle" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: 0, initialPosition: true },
        }];
    }
    const out: VisualEntity[] = [];
    for (let i = 0; i < bits; i += 1) {
        const set = ((pattern >> i) & 1) === 1;
        out.push({
            id: `bar-${i}`,
            type: "bar" as const,
            label: set ? "1" : "0",
            value: set ? 1 : 0,
            state: (set ? "active" : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: i, bit: set ? 1 : 0 },
        });
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { bits?: number; choose?: number } | null) ?? {};
    const bits = typeof task.bits === "number" ? Math.max(0, Math.min(20, Math.trunc(task.bits))) : 5;
    const choose = typeof task.choose === "number" ? Math.max(0, Math.min(bits, Math.trunc(task.choose))) : 2;
    const limit = 1 << bits;
    let pattern = choose === 0 ? 0 : (1 << choose) - 1;
    if (choose > bits) pattern = limit;
    let count = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: bars(pattern >= limit ? 0 : pattern, bits),
        edges: [],
        description: `Enumerate all ${choose}-bit subsets of ${bits} positions; the first mask is ${choose === 0 ? 0 : (1 << choose) - 1}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { bits, choose, pattern: pattern >= limit ? 0 : pattern, count },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(pattern >= limit ? 0 : pattern, bits),
        edges: [],
        description: `Loop while the mask stays below 2^${bits} = ${limit}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { bits, choose, pattern: pattern >= limit ? 0 : pattern, count, limit },
    };
    step += 1;

    while (pattern < limit) {
        const current = pattern;
        count += 1;
        yield {
            stepNumber: step,
            entities: bars(current, bits),
            edges: [],
            description: `Combination ${count}: mask ${current} has bits [${bars(current, bits).map((b) => b.label).join(", ")}].`,
            codeLineNumber: 2,
            layout: "array",
            meta: { bits, choose, count, pattern: current },
        };
        step += 1;

        if (choose === 0) break;

        const c = current & -current;
        const r = current + c;
        yield {
            stepNumber: step,
            entities: bars(current, bits),
            edges: [],
            description: `Lowest set bit c = ${c} and carried value r = ${r}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { bits, choose, count, pattern: current, c, r },
        };
        step += 1;

        const next = (((r ^ current) >> 2) / c) | r;
        if (next >= limit) break;
        pattern = next;
        yield {
            stepNumber: step,
            entities: bars(pattern, bits),
            edges: [],
            description: `Re-pack the remaining bits: the next mask is ${pattern}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { bits, choose, count, pattern },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: bars(0, bits),
        edges: [],
        description: `Done: enumerated ${count} mask(s), matching C(${bits},${choose}).`,
        codeLineNumber: 5,
        layout: "array",
        meta: { bits, choose, count },
    };
}

const module: AlgorithmModule = {
    id: "gosper-hack",
    name: "Gosper's Hack",
    category: "math",
    complexity: { time: "O(C(n,k))", space: "O(1)" },
    defaultInput: { bits: 5, choose: 2 },
    visualType: "array",
    run,
    pseudocode: [
        "start with the smallest k-bit mask: (1 << k) - 1",
        "while the mask fits in n bits:",
        "record the mask as one k-subset",
        "let c be the lowest set bit and r = mask + c",
        "next mask = (((r xor mask) >> 2) / c) or r",
        "done: all C(n,k) combinations enumerated",
    ],
    education: {
        intuition:
            "A k-subset of n positions is just a bitmask with k ones. Listing them by brute force wastes time on masks with the wrong popcount. Gosper's hack jumps directly from one k-bit mask to the next larger one: it finds the lowest run of ones, carries it upward, and scatters the leftover ones at the bottom.",
        invariants: [
            "Every produced mask has exactly k set bits.",
            "The masks are produced in strictly increasing numeric order.",
            "No mask with k set bits below 2^n is skipped.",
        ],
        correctness:
            "Adding the lowest set bit c to x clears the lowest block of ones and sets the bit just above it, while r keeps the higher bits. The expression ((r ^ x) >> 2) / c counts how many ones were removed and re-places that many ones in the lowest positions. The result is therefore the smallest k-bit mask larger than x, so iterating from the minimum enumerates every k-subset exactly once in order.",
        complexityRationale:
            "Each transition uses a handful of word operations, so the cost is constant per generated mask. The total work is proportional to the binomial coefficient C(n,k), with only a few machine words of state.",
        uses: [
            "Iterating combinations in combinatorial search",
            "Enumerating subsets of fixed size in bitmask dynamic programming",
            "Generating test cases and hypergraph edges of bounded rank",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Volume 4A, Section 7.1.3",
            "Gosper, HAKMEM item 175, MIT Artificial Intelligence Laboratory, 1972",
        ],
        workedExample:
            "For n = 5 and k = 2 the masks are 3 (00011), 5 (00101), 6 (00110), 9 (01001), 10 (01010), 12 (01100), 17 (10001), 18 (10010), 20 (10100), and 24 (11000), which is exactly the ten two-element subsets.",
    },
};

export default module;
