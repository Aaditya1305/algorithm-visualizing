/**
 * clock-pro-page-replacement.ts - CLOCK-Pro Page Replacement
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Plain CLOCK gives every resident page one reference bit and cannot tell a
 * page that is used once from a page that is used often. CLOCK-Pro borrows the
 * key idea of LIRS: remember a bounded number of recently evicted pages as
 * "test" pages with no data, and let a hit on one of those ghosts prove that
 * the reuse distance was short. Ghost hits come back as hot pages, while the
 * hand demotes hot pages to cold before it evicts a cold unreferenced page.
 * The result approximates the low inter-reference recency policy with the
 * constant memory and simple hand of CLOCK.
 *
 * This is a teaching model: the test list is a bounded FIFO of ghost page ids.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(accesses * capacity) in the worst case for hand scans
 *   Space: O(capacity) for slots plus O(capacity) for test pages
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per memory slot: page, reference bit, hot flag, status.
 *   - The summary row lists test pages and the hit and miss counters.
 *   - The slot touched by the hand or by the request is highlighted.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface HandMove {
    slot: number;
    action: "clear" | "demote" | "evict" | "free";
    page: number | null;
}

export interface ClockProStep {
    page: number;
    hit: boolean;
    ghostHit: boolean;
    promoted: boolean;
    evicted: number | null;
    handMoves: HandMove[];
    resident: Array<number | null>;
    hot: boolean[];
    ref: boolean[];
    test: number[];
    hits: number;
    misses: number;
}

interface Slot {
    page: number | null;
    ref: boolean;
    hot: boolean;
}

/**
 * Replay a request sequence under the CLOCK-Pro policy and record every
 * decision. The returned trace is the oracle the frames are built from.
 */
export function replayClockPro(capacity: number, accesses: number[]): ClockProStep[] {
    const cap = Math.max(1, Math.trunc(capacity));
    const slots: Slot[] = Array.from({ length: cap }, () => ({
        page: null,
        ref: false,
        hot: false,
    }));
    let hand = 0;
    let test: number[] = [];
    let hits = 0;
    let misses = 0;
    const steps: ClockProStep[] = [];

    const find = (page: number): number => slots.findIndex((slot) => slot.page === page);

    const scan = (): { victim: number; moves: HandMove[]; evicted: number | null } => {
        const moves: HandMove[] = [];
        let evicted: number | null = null;
        let guard = 0;
        while (guard < 4 * cap + 4) {
            const slot = slots[hand];
            if (!slot) break;
            if (slot.page === null) {
                moves.push({ slot: hand, action: "free", page: null });
                const victim = hand;
                hand = (hand + 1) % cap;
                return { victim, moves, evicted };
            }
            if (slot.ref) {
                slot.ref = false;
                moves.push({ slot: hand, action: "clear", page: slot.page });
                hand = (hand + 1) % cap;
            } else if (slot.hot) {
                slot.hot = false;
                moves.push({ slot: hand, action: "demote", page: slot.page });
                hand = (hand + 1) % cap;
            } else {
                evicted = slot.page;
                moves.push({ slot: hand, action: "evict", page: slot.page });
                test.push(slot.page);
                if (test.length > cap) test.shift();
                const victim = hand;
                hand = (hand + 1) % cap;
                return { victim, moves, evicted };
            }
            guard += 1;
        }
        const victim = hand;
        hand = (hand + 1) % cap;
        return { victim, moves, evicted };
    };

    for (const rawPage of accesses) {
        const page = Math.trunc(rawPage);
        let hit = false;
        let ghostHit = false;
        let promoted = false;
        let evicted: number | null = null;
        let handMoves: HandMove[] = [];
        const residentIndex = find(page);

        if (residentIndex >= 0) {
            hit = true;
            hits += 1;
            const slot = slots[residentIndex];
            if (slot && !slot.hot && slot.ref) {
                slot.hot = true;
                promoted = true;
            }
            if (slot) slot.ref = true;
        } else {
            misses += 1;
            const ghost = test.indexOf(page);
            if (ghost >= 0) {
                ghostHit = true;
                test = test.filter((entry) => entry !== page);
            }
            const result = scan();
            handMoves = result.moves;
            evicted = result.evicted;
            slots[result.victim] = { page, ref: true, hot: ghostHit };
        }

        steps.push({
            page,
            hit,
            ghostHit,
            promoted,
            evicted,
            handMoves,
            resident: slots.map((slot) => slot.page),
            hot: slots.map((slot) => slot.hot),
            ref: slots.map((slot) => slot.ref),
            test: [...test],
            hits,
            misses,
        });
    }
    return steps;
}

function makeCells(
    step: ClockProStep | null,
    capacity: number,
    activeSlot: number,
    phaseLabel: string,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < capacity; row += 1) {
        const page = step?.resident[row] ?? null;
        const hot = step?.hot[row] ?? false;
        const ref = step?.ref[row] ?? false;
        const values: Array<string | number> = [
            page === null ? "-" : page,
            ref ? 1 : 0,
            hot ? "H" : page === null ? "-" : "C",
            page === null ? "free" : hot ? "hot" : "cold",
        ];
        for (let col = 0; col < 4; col += 1) {
            const state: EntityState =
                row === activeSlot
                    ? "comparing"
                    : page === null
                      ? "unvisited"
                      : hot
                        ? "active"
                        : "idle";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: String(values[col] ?? ""),
                value:
                    typeof values[col] === "number"
                        ? (values[col] as number)
                        : String(values[col] ?? ""),
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row,
                    col,
                    role: ["page", "ref", "hot", "status"][col] ?? "value",
                    slot: row,
                },
            });
        }
    }
    const summary: Array<string | number> = [
        "test",
        (step?.test ?? []).join(",") || "-",
        step?.hits ?? 0,
        step?.misses ?? 0,
    ];
    for (let col = 0; col < 4; col += 1) {
        entities.push({
            id: `cell-${capacity}-${col}`,
            type: "cell",
            label: String(summary[col] ?? ""),
            value:
                typeof summary[col] === "number"
                    ? (summary[col] as number)
                    : String(summary[col] ?? ""),
            state: col === 0 ? "highlight" : "visited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row: capacity,
                col,
                role: ["summary", "test", "hits", "misses"][col] ?? "value",
                phase: phaseLabel,
            },
        });
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { capacity?: number; accesses?: number[] } | null) ?? {};
    const capacity =
        typeof task.capacity === "number" ? Math.max(1, Math.min(6, Math.trunc(task.capacity))) : 3;
    const accesses =
        Array.isArray(task.accesses) && task.accesses.length > 0
            ? task.accesses.map((page) => Math.trunc(page))
            : [0, 1, 2, 0, 3, 1, 4, 2, 0, 5];
    const steps = replayClockPro(capacity, accesses);

    let stepNumber = 0;
    const push = (
        codeLineNumber: number,
        description: string,
        trace: ClockProStep | null,
        activeSlot: number,
        phase: string,
        meta: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber,
            entities: makeCells(trace, capacity, activeSlot, phase),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                rows: capacity + 1,
                cols: 4,
                capacity,
                phase,
                ...meta,
            },
        };
        stepNumber += 1;
        return frame;
    };

    yield push(
        0,
        `CLOCK-Pro with ${capacity} slot(s) over ${accesses.length} request(s).`,
        null,
        -1,
        "init",
        {
            page: -1,
            hits: 0,
            misses: 0,
            test: [],
        },
    );
    yield push(
        1,
        `Each slot keeps a page, a reference bit, and a hot flag; ${capacity} ghost test page(s) may be remembered.`,
        null,
        -1,
        "setup",
        {
            page: -1,
            hits: 0,
            misses: 0,
            test: [],
        },
    );

    for (const trace of steps) {
        if (trace.hit) {
            yield push(
                2,
                `Request ${trace.page} is resident: set its reference bit.`,
                trace,
                trace.resident.indexOf(trace.page),
                "hit",
                {
                    page: trace.page,
                    hits: trace.hits,
                    misses: trace.misses,
                    test: trace.test,
                },
            );
            if (trace.promoted) {
                yield push(
                    3,
                    `Request ${trace.page} was cold but already referenced, so promote it to hot.`,
                    trace,
                    trace.resident.indexOf(trace.page),
                    "promote",
                    {
                        page: trace.page,
                        hits: trace.hits,
                        misses: trace.misses,
                        test: trace.test,
                    },
                );
            }
            continue;
        }

        if (trace.ghostHit) {
            yield push(
                4,
                `Request ${trace.page} hits a test page: the reuse distance was short, so bring it back as hot.`,
                trace,
                -1,
                "ghost-hit",
                {
                    page: trace.page,
                    hits: trace.hits,
                    misses: trace.misses,
                    test: trace.test,
                },
            );
        } else {
            yield push(
                5,
                `Request ${trace.page} misses; scan the clock hand for a victim.`,
                trace,
                -1,
                "miss",
                {
                    page: trace.page,
                    hits: trace.hits,
                    misses: trace.misses,
                    test: trace.test,
                },
            );
        }

        for (const move of trace.handMoves) {
            if (move.action === "clear") {
                yield push(
                    6,
                    `Hand at slot ${move.slot}: clear the reference bit of page ${move.page}.`,
                    trace,
                    move.slot,
                    "clear",
                    {
                        page: move.page ?? -1,
                        hits: trace.hits,
                        misses: trace.misses,
                        test: trace.test,
                    },
                );
            } else if (move.action === "demote") {
                yield push(
                    6,
                    `Hand at slot ${move.slot}: demote hot page ${move.page} to cold.`,
                    trace,
                    move.slot,
                    "demote",
                    {
                        page: move.page ?? -1,
                        hits: trace.hits,
                        misses: trace.misses,
                        test: trace.test,
                    },
                );
            } else if (move.action === "evict") {
                yield push(
                    7,
                    `Hand at slot ${move.slot}: evict cold page ${move.page} and keep it as a test page.`,
                    trace,
                    move.slot,
                    "evict",
                    {
                        page: move.page ?? -1,
                        hits: trace.hits,
                        misses: trace.misses,
                        test: trace.test,
                    },
                );
            }
        }
    }

    const last = steps[steps.length - 1];
    yield push(
        8,
        `Done: ${last?.hits ?? 0} hit(s), ${last?.misses ?? 0} miss(es); resident set [${(last?.resident ?? []).map((page) => (page === null ? "-" : page)).join(", ")}].`,
        last ?? null,
        -1,
        "done",
        {
            page: -1,
            hits: last?.hits ?? 0,
            misses: last?.misses ?? 0,
            test: last?.test ?? [],
            resident: (last?.resident ?? []).map((page) => (page === null ? -1 : page)),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "LRU needs a timestamp per page and CLOCK only has one bit, so neither sees the difference between a page touched once and a page touched repeatedly. CLOCK-Pro keeps a small memory of pages it recently evicted, without their data. If a request lands on one of those ghosts, the page must have come back quickly, so it deserves hot status. The hand demotes hot pages to cold before it evicts a cold unreferenced page, which keeps frequently reused pages resident while still running in constant space per slot.",
        invariants: [
            "Every slot holds at most one page and the resident pages are distinct.",
            "A test page is never resident and the test list holds at most capacity entries.",
            "A page leaves memory only after its reference bit and hot flag have both been cleared.",
            "The hand advances by one slot for every action it takes.",
        ],
        correctness:
            "A resident request can only improve the page's standing, never evict it, so it always remains available. On a miss the hand first gives referenced pages a second chance by clearing the bit, then demotes hot pages to cold, and only evicts a page that is cold and unreferenced. Because the hand keeps moving, each full revolution clears every reference bit and demotes every hot page, so an eviction is reached in a bounded number of steps. Remembering evicted pages in the test list and restoring them as hot on a ghost hit is exactly the reuse-distance signal that makes the policy approximate LIRS.",
        complexityRationale:
            "Each request touches a constant amount of slot state, while a hand scan can cross the whole cache before finding a victim, so the worst case is O(capacity) per access and O(accesses * capacity) overall. Slots and test entries are each bounded by the capacity, giving O(capacity) space.",
        uses: [
            "Database buffer pools and file system page caches",
            "CDN and web proxy caches where scan resistance matters",
            "Teaching the bridge between CLOCK and LIRS",
        ],
        references: [
            "Jiang, Chen, and Zhang, CLOCK-Pro: An Effective Improvement of the CLOCK Replacement, USENIX ATC 2005",
            "Jiang and Zhang, LIRS: An Efficient Low Inter-reference Recency Set Replacement Policy, SIGMETRICS 2002",
            "Corbet, The Clock-Pro page replacement algorithm, LWN.net 2005",
        ],
        workedExample:
            "With three slots, requests 0, 1, 2 fill the cache. A second request for 0 promotes it to hot. The next miss scans the hand: it clears reference bits, demotes 0, and evicts a cold page, which becomes a test page. If that page is requested again while its ghost remains, it returns directly as hot instead of as a cold newcomer.",
    },
    id: "clock-pro-page-replacement",
    name: "CLOCK-Pro Page Replacement",
    category: "production-systems",
    complexity: { time: "O(accesses * capacity)", space: "O(capacity)" },
    defaultInput: { capacity: 3, accesses: [0, 1, 2, 0, 3, 1, 4, 2, 0, 5] },
    visualType: "grid",
    run,
    pseudocode: [
        "read the cache capacity and the request sequence",
        "keep m slots, each with a page, a reference bit, and a hot flag",
        "on a request, if the page is resident set its reference bit",
        "if it is cold and was already referenced, promote it to hot",
        "if it is a test page, bring it back in as hot",
        "on a miss, scan the clock hand for a victim",
        "clear reference bits and demote hot pages before evicting",
        "evict a cold unreferenced page and keep it as a test page",
        "done: report hits, misses, and the resident set",
    ],
};

export default module;
