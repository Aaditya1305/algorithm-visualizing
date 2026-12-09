/**
 * anagram-grouping.ts - Group words that are anagrams of one another.
 *
 * Two words are anagrams when they use the same multiset of letters. Sorting a
 * word's letters gives a canonical key, so words with equal keys land in the
 * same bucket in one pass with a hash map.
 *
 *   Time:  O(total letters · log per word)
 *   Space: O(total letters) for the groups
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(row: number, col: number, label: string, value: string, state: EntityState = "idle"): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function keyOf(word: string): string {
    return word.split("").sort().join("");
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { words?: string[] } | null) ?? {};
    const words = Array.isArray(task.words) && task.words.length > 0
        ? task.words.map((word) => String(word))
        : ["listen", "silent", "enlist", "google", "gooegl", "cat", "tac"];

    const groups = new Map<string, string[]>();
    const keyOrder: string[] = [];
    let active = -1;
    let currentKey = "";
    let step = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        words.forEach((word, index) => {
            const state: EntityState = index === active ? "active" : index < active ? "sorted" : "idle";
            entities.push(cell(0, index, word, word, state));
        });
        keyOrder.forEach((key, groupIndex) => {
            (groups.get(key) ?? []).forEach((word, position) => {
                entities.push(cell(groupIndex + 1, position, word, word, "sorted"));
            });
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { groups: keyOrder.map((key) => (groups.get(key) ?? []).slice()), currentKey, ...meta },
        };
    };

    yield frame("Group the words into anagram families.", 0);
    step += 1;

    for (let index = 0; index < words.length; index += 1) {
        active = index;
        const word = words[index] ?? "";
        yield frame(`Take the next word "${word}".`, 1);
        step += 1;

        const key = keyOf(word);
        currentKey = key;
        yield frame(`Sort its letters to get the key "${key}".`, 2);
        step += 1;

        let bucket = groups.get(key);
        if (!bucket) {
            bucket = [];
            groups.set(key, bucket);
            keyOrder.push(key);
        }
        bucket.push(word);
        yield frame(`Append "${word}" to the group for "${key}" (now ${bucket.length} word(s)).`, 3);
        step += 1;

        yield frame(`Advance to word ${index + 1} of ${words.length}.`, 4);
        step += 1;
    }

    active = -1;
    yield frame(`Done: ${keyOrder.length} anagram group(s).`, 5, { groupCount: keyOrder.length });
}

const module: AlgorithmModule = {
    id: "anagram-grouping",
    name: "Anagram Grouping",
    category: "string",
    complexity: { time: "O(total letters · log per word)", space: "O(total letters)" },
    defaultInput: { words: ["listen", "silent", "enlist", "google", "gooegl", "cat", "tac"] },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty map from key to group",
        "take the next word from the list",
        "build its key by sorting its letters",
        "append the word to the group for that key",
        "repeat until every word is grouped",
        "done: return the groups",
    ],
    education: {
        intuition:
            "Anagrams are exactly the words with the same letter counts. Sorting the letters turns that multiset into a plain string, so equal strings mean equal letter counts and a hash map can bucket the words in a single pass.",
        invariants: [
            "Every word sits in exactly one bucket.",
            "All words in a bucket share the same sorted key and are therefore mutual anagrams.",
            "The order of keys follows their first appearance in the input.",
        ],
        correctness:
            "Sorting is a canonical form: two words sort to the same string if and only if they are anagrams. Bucketing by that key therefore places a word with its anagrams and with nothing else, and processing every word once assigns each to its bucket.",
        complexityRationale:
            "Sorting a word of length L costs O(L log L), and every word is sorted once, so the total is the sum over words. The map and buckets store each letter once, giving linear space.",
        uses: [
            "Deduplicating and clustering text",
            "Word games and dictionary tooling",
            "Teaching canonical forms and hash-map bucketing",
        ],
        references: [
            "Sedgewick and Wayne, Algorithms, symbol-table chapter",
        ],
        workedExample:
            "The words listen, silent, and enlist all sort to eilnst, so they form one group. google and gooegl both sort to eggloo, forming a second group, while cat and tac share act.",
    },
};

export default module;
