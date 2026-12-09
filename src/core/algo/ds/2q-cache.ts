/**
 * 2q-cache.ts – 2Q Cache Replacement
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * 2Q (two-queue) splits a cache into three lists:
 *
 *   A1in   a small FIFO probation queue for first-time references
 *   Am     a large LRU main queue for keys that earned a second chance
 *   A1out  a ghost FIFO of keys recently evicted from A1in
 *
 * A miss normally enters A1in. A second reference promotes the key to Am. If a
 * miss hits a ghost in A1out, the key is known to be hot, so it enters Am
 * directly. A1in evictions feed A1out, which lets 2Q approximate LRU without
 * moving every first-time key to the front.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   get / put:  O(1) expected with hash membership
 *   Space:      O(capacity + ghost capacity)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is A1in (oldest on the left), row 1 is Am (LRU on the left),
 *     row 2 is A1out ghosts.
 *   - The accessed key is YELLOW (comparing); a promoted key is GREEN.
 *   - An evicted key is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - |A1in| ≤ kin, |Am| ≤ km, |A1out| ≤ kout.
 *   - A key lives in at most one of the three lists.
 *   - Total cached entries never exceed the capacity.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEntity,
    VisualFrame,
} from "@/types";

type CacheOp = { op: "get"; key: string } | { op: "put"; key: string; value: number };

interface TwoQTask {
    capacity?: number;
    operations?: CacheOp[];
}

interface AccessResult {
    event: "am-hit" | "a1in-hit" | "ghost-hit" | "miss";
    evictedAm: string | null;
    evictedA1in: string | null;
    droppedGhost: string | null;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TwoQTask | null) ?? {};
    const capacity = Math.max(2, Math.min(task.capacity ?? 4, 10));
    const kin = Math.max(1, Math.floor(capacity / 4));
    const km = Math.max(1, capacity - kin);
    const kout = Math.max(1, Math.floor(capacity / 2));
    const operations: CacheOp[] = Array.isArray(task.operations)
        ? task.operations.slice(0, 40)
        : [
              { op: "get", key: "a" },
              { op: "get", key: "b" },
              { op: "get", key: "b" },
              { op: "get", key: "a" },
              { op: "get", key: "c" },
              { op: "get", key: "d" },
              { op: "get", key: "c" },
              { op: "get", key: "e" },
              { op: "get", key: "f" },
              { op: "get", key: "b" },
              { op: "get", key: "g" },
              { op: "get", key: "f" },
          ];

    const a1in: string[] = [];
    const am: string[] = [];
    const a1out: string[] = [];
    const values = new Map<string, number>();
    let hits = 0;
    let misses = 0;
    let evictions = 0;
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        highlight: string | null = null,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const pushQueue = (name: string, queue: string[], row: number, offset: number): void => {
            queue.forEach((key, index) => {
                const id = `${name}:${key}`;
                entities.push({
                    id,
                    type: "cell",
                    label: key,
                    value: values.get(key) ?? 0,
                    state: states.get(id) ?? (highlight === key ? "comparing" : "unvisited"),
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col: offset + index, queue: name, key },
                });
            });
        };
        pushQueue("a1in", a1in, 0, 0);
        pushQueue("am", am, 1, 0);
        pushQueue("a1out", a1out, 2, 0);
        if (entities.length === 0) {
            entities.push({
                id: "cache-empty",
                type: "cell",
                label: "-",
                value: 0,
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: 0 },
            });
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                capacity,
                kin,
                km,
                kout,
                a1in: [...a1in],
                am: [...am],
                a1out: [...a1out],
                hits,
                misses,
                evictions,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    const access = (key: string): AccessResult => {
        const amIndex = am.indexOf(key);
        if (amIndex >= 0) {
            am.splice(amIndex, 1);
            am.push(key);
            return { event: "am-hit", evictedAm: null, evictedA1in: null, droppedGhost: null };
        }
        const inIndex = a1in.indexOf(key);
        if (inIndex >= 0) {
            a1in.splice(inIndex, 1);
            am.push(key);
            const evictedAm = am.length > km ? (am.shift() ?? null) : null;
            return { event: "a1in-hit", evictedAm, evictedA1in: null, droppedGhost: null };
        }
        const ghostIndex = a1out.indexOf(key);
        if (ghostIndex >= 0) {
            a1out.splice(ghostIndex, 1);
            am.push(key);
            const evictedAm = am.length > km ? (am.shift() ?? null) : null;
            return { event: "ghost-hit", evictedAm, evictedA1in: null, droppedGhost: null };
        }
        a1in.push(key);
        let evictedA1in: string | null = null;
        let droppedGhost: string | null = null;
        if (a1in.length > kin) {
            evictedA1in = a1in.shift() ?? null;
            if (evictedA1in !== null) {
                a1out.push(evictedA1in);
            }
            if (a1out.length > kout) {
                droppedGhost = a1out.shift() ?? null;
            }
        }
        return { event: "miss", evictedAm: null, evictedA1in, droppedGhost };
    };

    yield emit("2Q cache – A1in, Am, and A1out ghost queue are empty.", 0);

    for (let opIndex = 0; opIndex < operations.length; opIndex += 1) {
        const operation = operations[opIndex] as CacheOp;
        const key = operation.key;
        if (operation.op === "put") {
            values.set(key, operation.value);
        }
        const preHit = am.includes(key) || a1in.includes(key);
        if (!preHit) {
            yield emit(`miss on ${key}: check the ghost queue A1out.`, 1, key, new Map(), { opIndex, key });
        }
        const result = access(key);
        if (result.event === "ghost-hit") {
            hits += 1;
            yield emit(
                `${key} is a ghost – insert directly into Am at MRU.`,
                2,
                key,
                new Map([[`am:${key}`, "sorted"]]),
                { opIndex, key, event: result.event },
            );
        } else if (result.event === "miss") {
            misses += 1;
            yield emit(
                `${key} is new – append to A1in at the tail.`,
                3,
                key,
                new Map([[`a1in:${key}`, "active"]]),
                { opIndex, key, event: result.event },
            );
        } else if (result.event === "a1in-hit") {
            hits += 1;
            yield emit(
                `${key} was in A1in – promote it to Am.`,
                4,
                key,
                new Map([[`am:${key}`, "sorted"]]),
                { opIndex, key, event: result.event },
            );
        } else {
            hits += 1;
            yield emit(
                `${key} was in Am – move it to the MRU end.`,
                5,
                key,
                new Map([[`am:${key}`, "sorted"]]),
                { opIndex, key, event: result.event },
            );
        }

        if (result.evictedA1in !== null) {
            evictions += 1;
            yield emit(
                `A1in overflowed: move ${result.evictedA1in} to A1out${result.droppedGhost ? ` and drop ghost ${result.droppedGhost}` : ""}.`,
                6,
                result.evictedA1in,
                new Map([[`a1out:${result.evictedA1in}`, "error"]]),
                { opIndex, evicted: result.evictedA1in, dropped: result.droppedGhost ?? null },
            );
        }
        if (result.evictedAm !== null) {
            evictions += 1;
            yield emit(
                `Am overflowed: evict the LRU entry ${result.evictedAm}.`,
                7,
                result.evictedAm,
                new Map(),
                { opIndex, evicted: result.evictedAm },
            );
        }
    }

    yield emit("Done – report hits, misses, and evictions.", 8, null, new Map(), {
        finalAm: [...am],
        finalA1in: [...a1in],
        finalGhosts: [...a1out],
    });
}

/** The 2Q cache module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "2Q approximates LRU while resisting scans. New keys enter a short FIFO probation queue, A1in. Only a second reference promotes a key to the LRU main queue, Am. Keys evicted from probation are remembered in a ghost queue, A1out; if one comes back, it is known to be hot and goes straight to Am. A one-shot scan therefore fills only probation and the ghosts, never flushing the main queue.",
        invariants: [
            "A1in, Am, and A1out never exceed kin, km, and kout entries.",
            "A key appears in at most one of the three lists.",
            "Am is ordered from LRU on the left to MRU on the right.",
        ],
        correctness:
            "Membership is checked in the order Am, A1in, A1out, and a key is removed from the list it was found in before being placed in Am, so a key is never duplicated. Insertions keep each list within its bound by evicting exactly the head or LRU entry, which preserves the list invariants. Because A1out holds only keys that were recently evicted from probation, a ghost hit is evidence of a second reference, so promoting to Am is the same decision 2Q makes online.",
        complexityRationale:
            "Each access performs a constant number of hash lookups and list splices, O(1) expected. The cache holds at most capacity keys plus kout ghosts, O(capacity) space.",
        uses: [
            "Database buffer pools",
            "Web proxy and CDN caches",
            "Storage controller caches that see sequential scans",
        ],
        references: [
            "T. Johnson and D. Shasha, 2Q: A Low Overhead High Performance Buffer Management Replacement Algorithm, VLDB 1994",
            "L. Belady, A Study of Replacement Algorithms for a Virtual-Storage Computer, IBM Systems Journal, 1966",
        ],
        workedExample:
            "Capacity 4 gives kin = 1, km = 3, kout = 2. Access a then b: b evicts a from A1in into A1out. Access b again: it is promoted to Am. Access a: it is a ghost, so it enters Am directly. A later access to c fills probation while a and b stay protected in Am.",
    },
    id: "2q-cache",
    name: "2Q Cache",
    category: "data-structures",
    complexity: { time: "O(1) expected access", space: "O(capacity)" },
    defaultInput: {
        capacity: 4,
        operations: [
            { op: "get", key: "a" },
            { op: "get", key: "b" },
            { op: "get", key: "b" },
            { op: "get", key: "a" },
            { op: "get", key: "c" },
            { op: "get", key: "d" },
            { op: "get", key: "c" },
            { op: "get", key: "e" },
            { op: "get", key: "f" },
            { op: "get", key: "b" },
            { op: "get", key: "g" },
            { op: "get", key: "f" },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "split the cache into A1in (FIFO), Am (LRU), and A1out (ghosts)",
        "on a miss, check the ghost queue A1out for the key",
        "ghost hit: insert into Am at the MRU end",
        "otherwise insert into A1in at the tail",
        "on a hit in A1in, promote the key to Am",
        "on a hit in Am, move it to MRU",
        "when A1in overflows, evict its head into A1out",
        "when Am overflows, evict its LRU entry",
        "done: report hits, misses, and evictions",
    ],
};

export default module;
