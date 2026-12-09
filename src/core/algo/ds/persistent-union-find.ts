/**
 * persistent-union-find.ts – Partially Persistent Union-Find
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A normal union-find supports only the current state. Partial persistence
 * keeps every past version alive: each union creates a new version, and a
 * find(x, t) answers connectivity as it was at version t. The trick is that
 * union by size bounds tree depth by O(log n), so each node's parent changes
 * only O(log n) times. Storing that change history per node lets a past find
 * binary-search the parent that was valid at version t and walk the old tree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Union:        O(log n) – find plus one history append
 *   Find at time: O(log n · log n) – O(log n) steps, each a binary search
 *   Space:        O(n log n) history entries in the worst case
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each CELL shows "element → parent at the displayed version".
 *   - The touched elements are YELLOW (comparing).
 *   - Current roots are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every version is immutable once written.
 *   - The parent forest at any version is a valid union-by-size forest.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface HistoryEntry {
    version: number;
    parent: number;
}

type Operation = { op: "union"; a: number; b: number } | { op: "find"; x: number; version: number };

interface PersistentTask {
    n?: number;
    ops?: Operation[];
}

/**
 * The persistent union-find generator.
 *
 * @param input `{ n, ops }` – element count and a sequence of operations.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PersistentTask | null) ?? {};
    const n = task.n ?? 5;
    const ops: Operation[] = task.ops ?? [
        { op: "union", a: 0, b: 1 },
        { op: "union", a: 2, b: 3 },
        { op: "union", a: 0, b: 2 },
        { op: "find", x: 3, version: 1 },
        { op: "find", x: 3, version: 3 },
    ];

    const parentHistory: HistoryEntry[][] = Array.from({ length: n }, (_, i) => [
        { version: 0, parent: i },
    ]);
    const size: number[] = Array.from({ length: n }, () => 1);
    let version = 0;
    let step = 0;

    const parentAt = (x: number, at: number): number => {
        const history = parentHistory[x] ?? [{ version: 0, parent: x }];
        let lo = 0;
        let hi = history.length - 1;
        let best = 0;
        while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            if ((history[mid]?.version ?? 0) <= at) {
                best = mid;
                lo = mid + 1;
            } else {
                hi = mid - 1;
            }
        }
        return history[best]?.parent ?? x;
    };

    const findAt = (x: number, at: number): number => {
        let cursor = x;
        for (let guard = 0; guard <= n; guard += 1) {
            const parent = parentAt(cursor, at);
            if (parent === cursor) {
                return cursor;
            }
            cursor = parent;
        }
        return cursor;
    };

    const componentsAt = (at: number): number => {
        const roots = new Set<number>();
        for (let i = 0; i < n; i += 1) {
            roots.add(findAt(i, at));
        }
        return roots.size;
    };

    const snap = (touched: Set<number>, at: number, message: string, line: number): VisualFrame => {
        const entities: VisualEntity[] = Array.from({ length: n }, (_, i) => {
            const parent = parentAt(i, at);
            const state: EntityState = touched.has(i)
                ? "comparing"
                : parent === i
                  ? "sorted"
                  : "unvisited";
            return {
                id: `puf-${i}`,
                type: "cell" as const,
                label: `${i}→${parent}`,
                value: i,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: i, parent, version: at },
            };
        });
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description: message,
            codeLineNumber: line,
            layout: "grid",
            meta: { version: at, components: componentsAt(at) },
        };
        step += 1;
        return frame;
    };

    yield snap(
        new Set(),
        version,
        `Persistent union-find over ${n} elements at version 0 – every element is its own root.`,
        0,
    );

    for (const operation of ops) {
        if (operation.op === "union") {
            const rootA = findAt(operation.a, version);
            const rootB = findAt(operation.b, version);
            yield snap(
                new Set([operation.a, operation.b]),
                version,
                `union(${operation.a}, ${operation.b}) at version ${version} – roots are ${rootA} and ${rootB}.`,
                1,
            );
            if (rootA === rootB) {
                yield snap(
                    new Set([operation.a, operation.b]),
                    version,
                    `${operation.a} and ${operation.b} already share root ${rootA} – no new version.`,
                    2,
                );
                continue;
            }
            const sizeA = size[rootA] ?? 1;
            const sizeB = size[rootB] ?? 1;
            const big = sizeA >= sizeB ? rootA : rootB;
            const small = big === rootA ? rootB : rootA;
            size[big] = sizeA + sizeB;
            size[small] = 0;
            yield snap(
                new Set([big, small]),
                version,
                `Attach smaller tree ${small} under larger tree ${big} – depth stays O(log n).`,
                2,
            );
            version += 1;
            (parentHistory[small] ??= []).push({ version, parent: big });
            yield snap(
                new Set([small]),
                version,
                `Recorded parent[${small}] = ${big} at version ${version}; older versions still see the old parent.`,
                3,
            );
        } else {
            const at = Math.min(operation.version, version);
            yield snap(
                new Set([operation.x]),
                at,
                `find(${operation.x}, ${at}) – binary-search each node's history for the parent valid at version ${at}.`,
                4,
            );
            const root = findAt(operation.x, at);
            yield snap(
                new Set([operation.x, root]),
                at,
                `Following version-${at} parents reaches root ${root}.`,
                5,
            );
        }
    }

    yield snap(
        new Set(),
        version,
        `Done: ${version} version(s) stored, ${componentsAt(version)} component(s) at the latest version, ${parentHistory.reduce((sum, history) => sum + history.length, 0)} history entries.`,
        6,
    );
}

/** The partially persistent union-find module, registered with the engine. */
const module: AlgorithmModule = {
    id: "persistent-union-find",
    name: "Persistent Union-Find",
    category: "data-structures",
    complexity: { time: "O(log² n) find at a past version", space: "O(n log n)" },
    defaultInput: {
        n: 5,
        ops: [
            { op: "union", a: 0, b: 1 },
            { op: "union", a: 2, b: 3 },
            { op: "union", a: 0, b: 2 },
            { op: "find", x: 3, version: 1 },
            { op: "find", x: 3, version: 3 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize n singleton nodes at version 0",
        "union(a, b): find the roots of a and b at the current version",
        "if the roots differ, attach the smaller tree under the larger",
        "record the new parent together with the next version number",
        "find(x, t): binary-search x's history for the latest entry ≤ t",
        "follow the parent recorded at version t until a root is reached",
        "done: every past version can still answer connectivity queries",
    ],
    education: {
        intuition:
            "Partial persistence keeps an append-only history per node instead of copying the whole structure. Union by size means a node changes parent only O(log n) times, so the histories stay small, and a query at an old version replays exactly the pointers that existed then.",
        invariants: [
            "History entries for a node are written in strictly increasing version order.",
            "At every version the parent pointers form a forest with depth O(log n).",
            "A find at version t never reads an entry written after t.",
        ],
        correctness:
            "The binary search returns the last parent written at or before t, which is precisely the parent that node had at version t. Repeating that lookup walks the version-t forest, so the returned root is the version-t representative. Because union by size keeps depth logarithmic, the walk is short and cannot loop.",
        complexityRationale:
            "Each union appends one history entry, so storage is the total number of parent changes, at most O(n log n) when union by size is used. A find at a past version takes O(log n) parent steps and O(log n) per binary search, giving O(log² n) time.",
        uses: [
            "Offline dynamic connectivity with rollback",
            "Versioned configuration and database snapshots",
            "Incremental constraint solving where earlier states must be queried",
        ],
        references: [
            "Driscoll, Sarnak, Sleator, and Tarjan, Making Data Structures Persistent, JCSS 1989",
            "Tarjan, Efficiency of a Good But Not Linear Set Union Algorithm, JACM 1975",
        ],
        workedExample:
            "Elements 0..4. After union(0,1) and union(2,3), version 2 has trees {0,1} and {2,3}. union(0,2) makes version 3 a single tree. A find(3, 1) still sees 3 as its own root because the parent change on node 3 was recorded at version 3, not version 1.",
    },
};

export default module;
