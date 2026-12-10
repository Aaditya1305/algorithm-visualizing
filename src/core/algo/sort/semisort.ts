/**
 * semisort.ts – Semisort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Semisort is a relaxed sort: equal keys must end up contiguous, but the
 * groups themselves need not be in sorted order. A single pass over the input
 * hashes each key into a table of groups and appends it to its group's list.
 * Concatenating the groups in first-seen order then makes every value occupy
 * one contiguous block. This is the core primitive behind MapReduce shuffles,
 * database joins, and graph processing, where collecting equal keys is the
 * goal and their relative order is irrelevant.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) expected with a hash table
 *   Space: O(n) for the groups and the hash table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The key being read is YELLOW (comparing).
 *   - Other members of its group are PINK (highlight).
 *   - Keys already assigned to another group are BLUE (visited).
 *   - Unread keys stay neutral (idle); the final grouping is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Not a full sort: only equality classes are made contiguous.
 *   - Stable within each group by construction, since keys are appended.
 *   - Group order is the order in which each distinct key first appears.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = [3, 1, 2, 3, 1, 2, 3, 1];

/**
 * Build the array of bar entities for a frame.
 *
 * @param values The displayed values, in order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of bars with unset positions for the layout engine.
 */
function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The Semisort generator.
 *
 * @param input The array of numbers to group by equality.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const values = Array.isArray(input) ? [...(input as number[])] : [...DEFAULT_INPUT];
    const n = values.length;

    const groups: number[][] = [];
    const groupOf: number[] = new Array(n).fill(-1);
    const groupIndex = new Map<number, number>();

    let step = 0;
    let lookups = 0;

    const frame = (
        displayed: number[],
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(displayed, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { lookups, groups: groups.length },
    });

    const scanStates = (current: number, activeGroup: number | null): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (let j = 0; j < n; j += 1) {
            if (j === current) {
                states.set(j, "comparing");
            } else if (groupOf[j] === -1) {
                states.set(j, "idle");
            } else if (activeGroup !== null && groupOf[j] === activeGroup) {
                states.set(j, "highlight");
            } else {
                states.set(j, "visited");
            }
        }
        return states;
    };

    yield frame(
        values,
        new Map(),
        "Initial array – group equal keys without ordering the groups.",
        0,
    );

    for (let i = 0; i < n; i += 1) {
        const key = values[i] as number;
        yield frame(values, scanStates(i, null), `Read the next key ${key}.`, 1);

        lookups += 1;
        const found = groupIndex.get(key);
        yield frame(
            values,
            scanStates(i, found ?? null),
            found === undefined
                ? `Hash lookup: ${key} is not in the table yet.`
                : `Hash lookup: ${key} already belongs to group ${found}.`,
            2,
        );

        let group = found;
        if (group === undefined) {
            group = groups.length;
            groups.push([]);
            groupIndex.set(key, group);
            yield frame(
                values,
                scanStates(i, group),
                `No group for ${key}; create group ${group}.`,
                3,
            );
        }

        (groups[group] as number[]).push(key);
        groupOf[i] = group;
        yield frame(values, scanStates(i, group), `Append ${key} to group ${group}.`, 4);
    }

    const grouped = groups.flat();
    const boundary = new Map<number, EntityState>();
    let offset = 0;
    for (let g = 0; g < groups.length; g += 1) {
        const size = (groups[g] as number[]).length;
        for (let j = 0; j < size; j += 1) {
            boundary.set(offset + j, g % 2 === 0 ? "sorted" : "highlight");
        }
        offset += size;
    }
    yield frame(grouped, boundary, "Concatenate the groups in first-seen order.", 5);
    yield frame(
        grouped,
        boundary,
        "Done: equal keys are adjacent; the groups are not globally sorted.",
        6,
    );
}

/** The Semisort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "semisort",
    name: "Semisort",
    category: "sorting",
    complexity: { time: "O(n) expected", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start: scan the input and group equal keys",
        "take the next key",
        "look it up in the hash table of groups",
        "if no group exists for it, create a new group",
        "append the key to its group",
        "concatenate the groups in first-seen order",
        "done: equal keys are adjacent (groups are not sorted)",
    ],
    education: {
        intuition:
            "Full sorting orders everything; semisorting only gathers equal keys together. A hash table maps each distinct key to a list, and one scan appends every occurrence to its list. Concatenating the lists finishes the job in linear expected time.",
        invariants: [
            "Each group contains only one distinct key.",
            "Every processed key appears in exactly one group, in input order within that group.",
            "Group indices follow the first appearance of each distinct key.",
        ],
        correctness:
            "The hash lookup returns the unique group for a key, creating it on first sight, so every occurrence is appended to the same list. Concatenation places each list in one contiguous block, hence equal keys are adjacent. No key is lost or duplicated because each input element is appended exactly once.",
        complexityRationale:
            "Each key costs one expected O(1) hash lookup and one append, for O(n) expected time. The groups together store n elements and the table stores at most n distinct keys, so space is O(n). Worst-case hashing could degrade to O(n²), which is why the bound is stated as expected.",
        uses: [
            "MapReduce shuffle and reduce phases",
            "Hash joins in databases",
            "Graph processing that groups edges by endpoint",
        ],
        references: [
            "Gu, Y., Shun, J., Sun, Y., and Blelloch, G. E., A Top-Down Parallel Semisort, SPAA 2015",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 11 (hash tables)",
            "Sedgewick and Wayne, Algorithms, Chapter 3 (symbol tables)",
        ],
        workedExample:
            "For [3, 1, 2, 3, 1, 2, 3, 1] the first occurrences create groups 3, 1, 2. Appending every key gives group 3 = [3, 3, 3], group 1 = [1, 1, 1], and group 2 = [2, 2]. Concatenation yields [3, 3, 3, 1, 1, 1, 2, 2]: every value is contiguous, but the groups are not in ascending order.",
    },
};

export default module;
