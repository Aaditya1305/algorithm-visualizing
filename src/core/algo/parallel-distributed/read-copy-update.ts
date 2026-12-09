/**
 * read-copy-update.ts - Read-Copy-Update (RCU)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * RCU lets many readers traverse shared data without locking while a writer
 * updates it. The writer copies the data, edits the copy privately, then
 * publishes the new version with a single atomic pointer store. Readers that
 * started before the store keep using the old version; new readers see the new
 * one. The writer must not free the old version until a grace period passes:
 * every reader that could still hold the old pointer has left its read-side
 * critical section. Readers never block the writer, and the writer never blocks
 * readers - only the reclamation waits.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) per read-side access; grace period waits for active readers
 *   Space: O(1) extra pointers plus the copied data
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Reader nodes link to the data version they currently hold.
 *   - Versions V0 and V1 sit on the right; the writer node publishes V1.
 *   - The old version is freed only after every pre-existing reader leaves.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

function clampInt(value: unknown, lo: number, hi: number, fallback: number): number {
    const n = Math.floor(Number(value));
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, n));
}

interface Scene {
    held: number[];
    current: number;
    version1Exists: boolean;
    published: boolean;
    freed: boolean;
    graceDone: boolean;
    writerState: EntityState;
}

function makeEntities(scene: Scene): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const readers = scene.held.length;
    for (let i = 0; i < readers; i += 1) {
        const isNew = i === readers - 1;
        const held = scene.held[i]!;
        const state: EntityState = held >= 0 ? "active" : isNew && scene.published ? "idle" : "unvisited";
        entities.push({
            id: `reader-${i}`,
            type: "node" as const,
            label: isNew ? "new" : `R${i}`,
            value: i,
            state,
            x: 80,
            y: 90 + i * 70,
            width: 0,
            height: 0,
            metadata: { index: i, held },
        });
    }
    entities.push({
        id: "writer",
        type: "node" as const,
        label: "W",
        value: "writer",
        state: scene.writerState,
        x: 220,
        y: 40,
        width: 0,
        height: 0,
        metadata: { role: "writer" },
    });

    const heldByAnyone = (v: number): boolean => scene.held.some((h) => h === v);
    const v0State: EntityState = scene.freed ? "unvisited" : heldByAnyone(0) ? "active" : "visited";
    const v1State: EntityState = !scene.version1Exists
        ? "unvisited"
        : scene.published
          ? "active"
          : "comparing";
    entities.push({
        id: "version-0",
        type: "node" as const,
        label: scene.freed ? "V0 (freed)" : "V0",
        value: 0,
        state: v0State,
        x: 400,
        y: 150,
        width: 0,
        height: 0,
        metadata: { version: 0, current: scene.current === 0 },
    });
    entities.push({
        id: "version-1",
        type: "node" as const,
        label: scene.version1Exists ? "V1" : "V1 (none)",
        value: 1,
        state: v1State,
        x: 400,
        y: 280,
        width: 0,
        height: 0,
        metadata: { version: 1, current: scene.current === 1 },
    });
    return entities;
}

function makeEdges(scene: Scene): VisualEdge[] {
    const edges: VisualEdge[] = [];
    scene.held.forEach((held, i) => {
        if (held >= 0) {
            edges.push({
                id: `e-reader-${i}`,
                sourceId: `reader-${i}`,
                targetId: `version-${held}`,
                label: `uses V${held}`,
                state: "active",
                directed: true,
            });
        }
    });
    if (scene.published) {
        edges.push({
            id: "e-writer",
            sourceId: "writer",
            targetId: `version-${scene.current}`,
            label: "publishes",
            state: "highlight",
            directed: true,
        });
    }
    return edges;
}

/** RCU with a deterministic reader/writer schedule. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { readers?: number } | null) ?? {};
    const m = clampInt(task.readers ?? 3, 1, 5, 3);

    const held = new Array<number>(m + 1).fill(-1);
    const scene: Scene = {
        held,
        current: 0,
        version1Exists: false,
        published: false,
        freed: false,
        graceDone: false,
        writerState: "idle",
    };
    const preexisting = new Set<number>();

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        writerState: EntityState = scene.writerState,
    ): VisualFrame => {
        scene.writerState = writerState;
        const preexistingActive = [...preexisting].filter((i) => held[i]! >= 0);
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(scene),
            edges: makeEdges(scene),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                readers: m,
                heldVersions: held.slice(),
                currentVersion: scene.current,
                published: scene.published,
                preexistingActive,
                graceDone: scene.graceDone,
                freed: scene.freed,
                activeReaders: held.filter((h) => h >= 0).length,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(`Shared data starts at V0; ${m} reader(s) and one writer are idle.`, 0);

    for (let i = 0; i < m; i += 1) {
        held[i] = 0;
        preexisting.add(i);
    }
    yield emit(`All ${m} reader(s) call rcu_read_lock and pin V0.`, 0, "idle");

    scene.version1Exists = true;
    yield emit("The writer copies V0 into V1 and edits the copy privately.", 1, "active");

    scene.current = 1;
    scene.published = true;
    yield emit("The writer publishes V1 with one atomic pointer store.", 2, "active");

    held[m] = 1;
    yield emit("A new reader enters after the store and sees V1 immediately.", 3, "active");

    for (let i = 0; i < m; i += 1) {
        held[i] = -1;
        const remaining = [...preexisting].filter((j) => held[j]! >= 0);
        if (remaining.length === 0) scene.graceDone = true;
        yield emit(
            `Reader ${i} calls rcu_read_unlock; ${remaining.length} pre-existing reader(s) still hold V0.`,
            4,
            "active",
        );
    }

    yield emit("Every pre-existing reader has left, so the grace period is over.", 5, "sorted");

    scene.freed = true;
    yield emit("The writer frees V0; no reader could still hold it.", 6, "sorted");

    yield emit("Done: readers overlapped the update and V0 was reclaimed exactly once safely.", 7, "sorted");
}

const module: AlgorithmModule = {
    id: "read-copy-update",
    name: "Read-Copy-Update",
    category: "parallel-distributed",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { readers: 3 },
    visualType: "graph",
    run,
    education: {
        intuition:
            "Instead of locking data that many readers share, a writer makes a new copy, changes it in private, and flips a single pointer. Readers that were already inside keep their old pointer and finish undisturbed; new readers pick up the new copy. The only thing the writer waits for is the grace period, the moment when all old readers are gone, after which the old copy can be deleted.",
        invariants: [
            "A reader holds the same version for its whole read-side critical section.",
            "The old version is not freed while any pre-existing reader is active.",
            "Readers never block, and the writer never blocks readers.",
        ],
        correctness:
            "The pointer store is atomic, so each reader sees either the old or the new version, never a torn mixture. A reader that entered before the store can only hold the old pointer, and it keeps holding it until it unlocks. Once every such reader has passed a quiescent state, no thread can reach the old version, so freeing it is safe. New readers cannot acquire the old pointer after the store, so they do not extend the grace period.",
        complexityRationale:
            "Read-side lock and unlock are constant-time flag updates with no contention, and publishing is one store, so ordinary operations are O(1). The grace period's latency depends on the slowest pre-existing reader, not on the number of readers.",
        uses: [
            "Linux kernel data structures such as routing tables",
            "Read-mostly configuration and lookup tables",
            "Lock-free reclamation in concurrent data structures",
        ],
        references: [
            "McKenney and Slingwine, Read-Copy Update: Using Execution History to Solve Concurrency Problems, 1998",
            "McKenney et al., Read-Copy Update, Linux kernel documentation",
        ],
        workedExample:
            "Three readers pin V0. The writer copies to V1 and publishes it. A fourth reader now sees V1 and does not delay reclamation. As the first three unlock one by one, the count of pre-existing readers falls to zero; then the writer frees V0.",
    },
    pseudocode: [
        "readers enter rcu_read_lock and pin the current version",
        "the writer copies the data and edits the copy privately",
        "the writer publishes the new version with one atomic store",
        "new readers now see the new version immediately",
        "each reader leaves rcu_read_unlock at a quiescent state",
        "the grace period ends when every pre-existing reader has left",
        "the writer frees the old version safely",
        "done: no reader ever saw freed memory",
    ],
};

export default module;
