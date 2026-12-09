/**
 * space-saving.ts – Space-Saving Heavy Hitters Summary
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Space-Saving summarizes a stream with at most k counters. A new item either
 * gets a free counter or evicts the item with the smallest count, inheriting
 * that count plus one and an error equal to the evicted count. Every tracked
 * count is therefore an upper bound on the true frequency, and any item that
 * is not tracked occurs at most minCount times. One pass, O(k) work per item,
 * and it reliably surfaces the heavy hitters.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · k) with a linear scan for the minimum (O(n log k) with a heap)
 *   Space: O(k)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each counter is a cell labeled item:count.
 *   - The incoming item is YELLOW (comparing).
 *   - The current minimum (the eviction victim) is RED (error).
 *   - Tracked counters are GREEN (sorted) when the stream ends.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Sum of estimates equals the number of streamed items.
 *   - estimate[x] ≥ trueCount[x] for every tracked x.
 *   - trueCount[x] ≤ minCount for every item x that is not tracked.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Counter {
    item: string;
    count: number;
    error: number;
}

interface SpaceSavingTask {
    stream?: Array<string | number>;
    capacity?: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SpaceSavingTask | null) ?? {};
    const stream = (task.stream ?? ["a", "b", "a", "c", "a", "b", "d", "a", "c", "b", "e", "a"]).map(
        String,
    );
    const capacity = Math.max(1, task.capacity ?? 3);

    const counters: Counter[] = [];
    let step = 0;
    let processed = 0;
    let current: string | null = null;
    let victim: string | null = null;
    let finalReport = false;

    const minCounter = (): Counter | null => {
        let best: Counter | null = null;
        for (const counter of counters) {
            if (
                best === null ||
                counter.count < best.count ||
                (counter.count === best.count && counter.item < best.item)
            ) {
                best = counter;
            }
        }
        return best;
    };

    const emit = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = counters.map((counter, index) => {
            let state: EntityState = finalReport ? "sorted" : "unvisited";
            if (!finalReport) {
                if (counter.item === current) {
                    state = "comparing";
                } else if (counter.item === victim) {
                    state = "error";
                }
            }
            return {
                id: `slot-${index}`,
                type: "cell",
                label: `${counter.item}:${counter.count}`,
                value: counter.count,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: 0,
                    col: index,
                    item: counter.item,
                    count: counter.count,
                    error: counter.error,
                },
            };
        });
        const min = minCounter();
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                processed,
                capacity,
                tracked: counters.length,
                minCount: min?.count ?? 0,
                estimates: Object.fromEntries(counters.map((c) => [c.item, c.count])),
                errors: Object.fromEntries(counters.map((c) => [c.item, c.error])),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(`Space-Saving with k = ${capacity} counters over ${stream.length} items.`, 0, {
        streamLength: stream.length,
    });

    for (const item of stream) {
        current = item;
        victim = null;
        processed += 1;
        yield emit(`Read item "${item}" (position ${processed}).`, 1);

        const tracked = counters.find((counter) => counter.item === item);
        if (tracked) {
            tracked.count += 1;
            yield emit(`"${item}" is tracked – increment to ${tracked.count}.`, 2, {
                item,
                count: tracked.count,
            });
        } else if (counters.length < capacity) {
            counters.push({ item, count: 1, error: 0 });
            yield emit(`"${item}" is new and a slot is free – add it with count 1.`, 3, {
                item,
                count: 1,
            });
        } else {
            const min = minCounter() as Counter;
            victim = min.item;
            const inherited = min.count;
            min.item = item;
            min.count = inherited + 1;
            min.error = inherited;
            yield emit(
                `No free slot: evict the minimum "${victim}" (${inherited}) and give "${item}" count ${inherited + 1} with error ${inherited}.`,
                4,
                { item, evicted: victim, count: inherited + 1, error: inherited },
            );
        }
        current = null;
        victim = null;
    }

    finalReport = true;
    const min = minCounter();
    yield emit(
        `Done: ${counters.length} tracked item(s), smallest count ${min?.count ?? 0}; every estimate is an upper bound.`,
        5,
        {
            minCount: min?.count ?? 0,
            finalItems: counters.map((c) => c.item).join(","),
        },
    );
}

/** The Space-Saving module, registered with the engine. */
const module: AlgorithmModule = {
    id: "space-saving",
    name: "Space-Saving",
    category: "data-structures",
    complexity: { time: "O(n · k)", space: "O(k)" },
    defaultInput: {
        stream: ["a", "b", "a", "c", "a", "b", "d", "a", "c", "b", "e", "a"],
        capacity: 3,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize an empty summary of at most k counters",
        "for each streamed item x",
        "  if x is tracked: increment its counter",
        "  else if fewer than k items are tracked: add x with count 1",
        "  else: let m be the tracked item with the smallest count; replace m by x and set count[x] ← count[m] + 1",
        "done: report count[x] as an upper bound with error at most the evicted minimum",
    ],
    education: {
        intuition:
            "Keeping exact counts for every distinct item can be impossible. Space-Saving bets that a frequent item will survive eviction: when a new item arrives and all slots are full, it takes over the smallest counter and inherits its count. A truly frequent item is evicted only by paying a high minimum, so its estimate stays close to the truth.",
        invariants: [
            "The sum of all counter values equals the number of items processed.",
            "For every tracked item, estimate ≥ true count, and estimate − error ≤ true count.",
            "For every untracked item, true count ≤ the smallest counter.",
        ],
        correctness:
            "When an item is inserted into a free slot its count is 1, exactly its frequency so far. When it evicts the minimum m, the new count is count[m] + 1 and the error is count[m]. Any occurrence of the new item beyond the inherited ones is added one by one, while the inherited count[m] bounds how many of its true occurrences could have been counted before it was tracked. Induction over the stream gives estimate ≥ true count for tracked items and true count ≤ minCount for untracked ones.",
        complexityRationale:
            "Each item does a lookup, an increment, or a scan of the k counters for the minimum, so the pass costs O(n·k). A heap keyed by count lowers the minimum query to O(log k). Only k counters, each with an item and an error, are stored.",
        uses: [
            "Finding heavy hitters in network traffic",
            "Hot-key detection in databases and caches",
            "Approximate frequency summaries in one pass",
        ],
        references: [
            "Metwally, Agrawal, and El Abbadi, Efficient Computation of Frequent and Top-k Elements in Data Streams (2005)",
            "Cormode and Hadjieleftheriou, Finding the frequent items in streams of data (2009)",
        ],
        workedExample:
            "With k = 3, the stream a b a c a b d a c b e a ends with counters a:5, c:3, e:4. The true frequencies are a:5, b:3, c:2, d:1, e:1. Every estimate is at least the truth, and the untracked b has true count 3 equal to the smallest counter, which is exactly the guaranteed error bound.",
    },
};

export default module;
