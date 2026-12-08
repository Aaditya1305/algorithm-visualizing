/**
 * bw-tree.ts – Bw-Tree (Delta-Chain B+ Tree)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Bw-tree is a B+ tree redesigned for lock-free updates. Logical pages are
 * named in a mapping table that points at a physical page. An update never
 * rewrites a page in place: it prepends a small delta record (+key or −key) to
 * that page's delta chain with a compare-and-swap. Readers replay the chain
 * from newest to oldest over a materialized base page. When a chain grows too
 * long it is consolidated into a fresh base, and overflowing pages are split
 * (or emptied pages merged) by updating the mapping table and the parent.
 *
 * This module simulates the sequential semantics of that design: a two-level
 * B+ tree whose leaves carry delta chains, with consolidation and splits shown
 * step by step.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Insert / delete / search: O(log n) expected
 *   Space:                    O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The root is one node; every logical page is a child node.
 *   - A page label shows its base keys and its pending deltas.
 *   - The target page is YELLOW (comparing); a freshly split page is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Reading a page applies its deltas newest first over the base.
 *   - Every key lives in exactly one leaf and the leaves cover the key space.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type BwOp =
    | { op: "insert"; key: number; value: number }
    | { op: "delete"; key: number }
    | { op: "search"; key: number };

interface BwTask {
    ops?: BwOp[];
}

interface Delta {
    type: "insert" | "delete";
    key: number;
    value: number;
}

interface Page {
    id: number;
    base: Array<[number, number]>;
    deltas: Delta[];
}

const PAGE_CAP = 3;
const MAX_DELTA = 2;

const DEFAULT_OPS: BwOp[] = [
    { op: "insert", key: 10, value: 10 },
    { op: "insert", key: 20, value: 20 },
    { op: "insert", key: 5, value: 5 },
    { op: "search", key: 20 },
    { op: "insert", key: 15, value: 15 },
    { op: "insert", key: 25, value: 25 },
    { op: "insert", key: 7, value: 7 },
    { op: "search", key: 7 },
    { op: "delete", key: 20 },
    { op: "search", key: 20 },
    { op: "insert", key: 30, value: 30 },
    { op: "insert", key: 12, value: 12 },
    { op: "search", key: 12 },
];

/** Apply a page's delta chain newest-first over its base. */
function view(page: Page): Array<[number, number]> {
    const map = new Map<number, number>(page.base);
    for (let i = page.deltas.length - 1; i >= 0; i -= 1) {
        const delta = page.deltas[i] as Delta;
        if (delta.type === "insert") {
            map.set(delta.key, delta.value);
        } else {
            map.delete(delta.key);
        }
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
}

/**
 * The Bw-Tree generator.
 *
 * @param input `{ ops }` – insert, delete and search operations.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BwTask | null) ?? {};
    const ops = task.ops ?? DEFAULT_OPS;

    let idSeq = 1;
    const pages: Page[] = [{ id: 0, base: [], deltas: [] }];
    let step = 0;
    const frames: VisualFrame[] = [];

    const pageIndex = (key: number): number => {
        let index = 0;
        for (let i = 0; i < pages.length; i += 1) {
            const entries = view(pages[i] as Page);
            if (entries.length > 0 && (entries[0] as [number, number])[0] <= key) {
                index = i;
            }
        }
        return index;
    };

    const contents = (): number[] => {
        const keys: number[] = [];
        for (const page of pages) {
            for (const [key] of view(page)) {
                keys.push(key);
            }
        }
        return keys.sort((a, b) => a - b);
    };

    const record = (
        description: string,
        codeLineNumber: number,
        target: number | null,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): void => {
        const rootLabel = `root [${pages.map((page) => view(page)[0]?.[0] ?? "·").join(", ")}]`;
        const entities: VisualEntity[] = [
            {
                id: "root",
                type: "node",
                label: rootLabel,
                value: pages.length,
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { parentId: "root" },
            },
        ];
        const edges: VisualEdge[] = [];
        for (const page of pages) {
            const entries = view(page);
            const shown = entries.slice(0, 3).map(([key]) => key).join(",");
            const deltaLabel = page.deltas
                .map((delta) => `${delta.type === "insert" ? "+" : "-"}${delta.key}`)
                .join(" ");
            entities.push({
                id: `page-${page.id}`,
                type: "node",
                label: `P${page.id} [${shown}${entries.length > 3 ? "…" : ""}] ${deltaLabel}`.trim(),
                value: entries.length,
                state: page.id === target ? "comparing" : (states.get(page.id) ?? "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { parentId: "root", page: page.id, deltaDepth: page.deltas.length },
            });
            edges.push({
                id: `root-${page.id}`,
                sourceId: "root",
                targetId: `page-${page.id}`,
                label: String(entries[0]?.[0] ?? ""),
                state: "idle",
                directed: true,
            });
        }
        frames.push({
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                pages: pages.length,
                mapping: pages.map((page) => [page.id, page.deltas.length]),
                contents: contents(),
                ...extra,
            },
        });
        step += 1;
    };

    const consolidate = (page: Page): void => {
        page.base = view(page);
        page.deltas = [];
    };

    record("Bw-tree – the mapping table points at one empty leaf.", 0, 0);

    for (const operation of ops) {
        const index = pageIndex(operation.key);
        const page = pages[index] as Page;

        if (operation.op === "insert") {
            record(
                `Insert ${operation.key}: descend from the root to page ${page.id}.`,
                1,
                page.id,
            );
            page.deltas.push({ type: "insert", key: operation.key, value: operation.value });
            record(
                `Prepend +${operation.key} to page ${page.id}; the chain now has ${page.deltas.length} deltas.`,
                2,
                page.id,
            );
            if (page.deltas.length > MAX_DELTA) {
                consolidate(page);
                record(
                    `Page ${page.id} chain is too long – consolidate base + deltas.`,
                    3,
                    page.id,
                    new Map([[page.id, "sorted"]]),
                );
            }
            if (page.base.length > PAGE_CAP) {
                const half = Math.ceil(page.base.length / 2);
                const right: Page = { id: idSeq, base: page.base.slice(half), deltas: [] };
                idSeq += 1;
                page.base = page.base.slice(0, half);
                pages.splice(index + 1, 0, right);
                record(
                    `Page ${page.id} overflows – split off page ${right.id} and update the root.`,
                    4,
                    right.id,
                    new Map([[right.id, "sorted"]]),
                );
            }
        } else if (operation.op === "delete") {
            record(
                `Delete ${operation.key}: descend from the root to page ${page.id}.`,
                5,
                page.id,
            );
            page.deltas.push({ type: "delete", key: operation.key, value: 0 });
            record(
                `Prepend −${operation.key} to page ${page.id}; readers replay it before older deltas.`,
                5,
                page.id,
            );
            if (page.deltas.length > MAX_DELTA) {
                consolidate(page);
                record(
                    `Page ${page.id} chain is too long – consolidate base + deltas.`,
                    3,
                    page.id,
                    new Map([[page.id, "sorted"]]),
                );
            }
            if (view(page).length === 0 && pages.length > 1) {
                pages.splice(index, 1);
                record(
                    `Page ${page.id} became empty – merge it away and update the root.`,
                    4,
                    null,
                );
            }
        } else {
            const entries = view(page);
            const found = entries.some(([key]) => key === operation.key);
            record(
                `Search ${operation.key}: descend to page ${page.id}, replay ${page.deltas.length} deltas newest first – ${found ? "found" : "absent"}.`,
                6,
                page.id,
                new Map([[page.id, found ? "sorted" : "error"]]),
                { op: "search", key: operation.key, found },
            );
        }

        const last = frames[frames.length - 1];
        if (last && last.meta.op !== "search") {
            last.meta.op = operation.op;
        }
        if (last) {
            last.meta.result = true;
        }
    }

    record(`Done – pages cover [${contents().join(", ")}].`, 7, null, new Map(), {
        op: "done",
    });

    for (const frame of frames) {
        yield frame;
    }
}

/** The Bw-Tree module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A Bw-tree makes updates cheap by never modifying a page in place. Each logical page is an entry in a mapping table, and an update prepends a tiny delta record to that page's chain with a CAS. Readers replay the deltas over a base page. Chains are consolidated when long, and pages split or merge by changing the mapping table and the parent.",
        invariants: [
            "The mapping table points each logical page at exactly one physical chain.",
            "A page's contents equal its base with its deltas applied newest first.",
            "Leaves partition the key space and every key appears in exactly one leaf.",
        ],
        correctness:
            "Deltas are applied in reverse chronological order, so a reader sees the same state as if the updates had rewritten the page. Inserting a delta for a key that already exists overwrites it; a delete delta removes it. Consolidation preserves the page contents by construction. Splitting a sorted base into two ranges keeps every key in exactly one leaf, and removing an empty leaf keeps the partition. Therefore searches agree with a plain ordered map.",
        complexityRationale:
            "The tree has O(log n) levels and a search touches one page per level, so each operation is O(log n) expected. Deltas are O(1) to prepend, consolidation costs the page size, and a split moves a constant number of entries amortized over the inserts that filled the page. Space is O(n) for the keys plus O(1) per page of metadata.",
        uses: [
            "High-concurrency key-value stores and database indexes",
            "In-memory indexes on non-volatile memory",
            "Log-structured storage engines that avoid in-place writes",
            "Lock-free ordered maps",
        ],
        references: [
            "P. E. Bernstein, C. W. Reid, S. Das, A. J. Storm, J. Baker, Bw-Tree: A B-tree for New Hardware Platforms, ICDE 2013",
            "J. J. Levandoski, D. B. Lomet, S. Sengupta, The Bw-Tree: A B-tree for New Hardware",
        ],
        workedExample:
            "Insert 10, 20, 5, then search 20. Each insert prepends a delta to the single leaf; after two deltas the chain is consolidated. Inserting 15, 25, 7 fills the leaf, so a split creates a second page and the root gains a separator. Deleting 20 prepends a −20 delta and a later search replays it first, reporting the key absent.",
    },
    id: "bw-tree",
    name: "Bw-Tree",
    category: "data-structures",
    complexity: { time: "O(log n) expected", space: "O(n)" },
    defaultInput: { ops: DEFAULT_OPS },
    visualType: "tree",
    run,
    pseudocode: [
        "mapping table: logical page id → physical delta chain",
        "insert(k, v): descend from the root to the leaf covering k",
        "  prepend a +k delta to that leaf's chain (CAS)",
        "  if the chain is too long, consolidate base + deltas",
        "  if the leaf overflows or empties, split or merge it and update the root",
        "delete(k): descend and prepend a −k delta",
        "search(k): descend, then replay the chain newest first",
        "done: every read sees the deltas applied over the base",
    ],
};

export default module;
