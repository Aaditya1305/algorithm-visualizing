/**
 * bgp-best-path-selection.ts - BGP Best Path Selection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A router can learn several routes for the same prefix. BGP breaks the tie
 * with a fixed sequence of criteria, and the first criterion that separates
 * two routes decides: highest local preference, shortest AS path, best origin
 * type, lowest multi-exit discriminator (only between routes from the same
 * neighbor AS), eBGP over iBGP, lowest interior metric to the next hop, and
 * finally the lowest router ID. The order matters because each step only
 * compares the routes that survived the steps before it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(criteria * routes) for a constant number of criteria
 *   Space: O(routes) for the survivor set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per candidate route, one column per attribute.
 *   - The criterion being applied is highlighted on surviving rows.
 *   - Eliminated rows are dimmed; the selected route is green at the end.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface BgpRoute {
    id: number;
    localPref: number;
    asPath: number;
    origin: number;
    med: number;
    neighborAs: number;
    ebgp: boolean;
    igpMetric: number;
    routerId: number;
}

const COLUMNS = ["route", "LP", "AS", "org", "MED", "eBGP", "IGP", "RID"];

/** Demonstration routes where each criterion removes at least one candidate. */
export const DEFAULT_BGP_ROUTES: BgpRoute[] = [
    {
        id: 0,
        localPref: 100,
        asPath: 4,
        origin: 0,
        med: 0,
        neighborAs: 65010,
        ebgp: true,
        igpMetric: 2,
        routerId: 9,
    },
    {
        id: 1,
        localPref: 200,
        asPath: 5,
        origin: 0,
        med: 0,
        neighborAs: 65020,
        ebgp: true,
        igpMetric: 2,
        routerId: 8,
    },
    {
        id: 2,
        localPref: 200,
        asPath: 2,
        origin: 1,
        med: 0,
        neighborAs: 65020,
        ebgp: true,
        igpMetric: 2,
        routerId: 7,
    },
    {
        id: 3,
        localPref: 200,
        asPath: 2,
        origin: 0,
        med: 20,
        neighborAs: 65001,
        ebgp: true,
        igpMetric: 2,
        routerId: 6,
    },
    {
        id: 4,
        localPref: 200,
        asPath: 2,
        origin: 0,
        med: 5,
        neighborAs: 65001,
        ebgp: false,
        igpMetric: 2,
        routerId: 5,
    },
    {
        id: 5,
        localPref: 200,
        asPath: 2,
        origin: 0,
        med: 5,
        neighborAs: 65001,
        ebgp: true,
        igpMetric: 9,
        routerId: 4,
    },
    {
        id: 6,
        localPref: 200,
        asPath: 2,
        origin: 0,
        med: 5,
        neighborAs: 65001,
        ebgp: true,
        igpMetric: 3,
        routerId: 7,
    },
    {
        id: 7,
        localPref: 200,
        asPath: 2,
        origin: 0,
        med: 5,
        neighborAs: 65001,
        ebgp: true,
        igpMetric: 3,
        routerId: 2,
    },
];

function routeValues(route: BgpRoute): Array<string | number> {
    return [
        route.id,
        route.localPref,
        route.asPath,
        route.origin,
        route.med,
        route.ebgp ? "Y" : "N",
        route.igpMetric,
        route.routerId,
    ];
}

function makeCells(
    routes: BgpRoute[],
    survivors: Set<number>,
    criterionColumn: number,
    finalWinner: number | null,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    routes.forEach((route, row) => {
        const values = routeValues(route);
        for (let col = 0; col < COLUMNS.length; col += 1) {
            const alive = survivors.has(route.id);
            const state: EntityState =
                finalWinner === route.id
                    ? "sorted"
                    : !alive
                      ? "unvisited"
                      : col === criterionColumn
                        ? "comparing"
                        : "idle";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: String(values[col] ?? ""),
                value: values[col] ?? "",
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, role: COLUMNS[col] ?? "value", route: route.id, alive },
            });
        }
    });
    return entities;
}

/** One tie-breaking stage: keep only the routes that satisfy the criterion. */
export function applyCriterion(routes: BgpRoute[], stage: number): BgpRoute[] {
    if (routes.length === 0) return [];
    if (stage === 0) {
        const best = Math.max(...routes.map((route) => route.localPref));
        return routes.filter((route) => route.localPref === best);
    }
    if (stage === 1) {
        const best = Math.min(...routes.map((route) => route.asPath));
        return routes.filter((route) => route.asPath === best);
    }
    if (stage === 2) {
        const best = Math.min(...routes.map((route) => route.origin));
        return routes.filter((route) => route.origin === best);
    }
    if (stage === 3) {
        const bestMed = new Map<number, number>();
        for (const route of routes) {
            bestMed.set(
                route.neighborAs,
                Math.min(bestMed.get(route.neighborAs) ?? Infinity, route.med),
            );
        }
        return routes.filter((route) => route.med === bestMed.get(route.neighborAs));
    }
    if (stage === 4) {
        return routes.some((route) => route.ebgp) ? routes.filter((route) => route.ebgp) : routes;
    }
    if (stage === 5) {
        const best = Math.min(...routes.map((route) => route.igpMetric));
        return routes.filter((route) => route.igpMetric === best);
    }
    const best = Math.min(...routes.map((route) => route.routerId));
    return routes.filter((route) => route.routerId === best);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { routes?: BgpRoute[] } | null) ?? {};
    const routes: BgpRoute[] =
        Array.isArray(task.routes) && task.routes.length > 0
            ? task.routes.map((route, index) => ({
                  id: index,
                  localPref: Math.trunc(route.localPref ?? 100),
                  asPath: Math.trunc(route.asPath ?? 0),
                  origin: Math.trunc(route.origin ?? 0),
                  med: Math.trunc(route.med ?? 0),
                  neighborAs: Math.trunc(route.neighborAs ?? 0),
                  ebgp: route.ebgp === true,
                  igpMetric: Math.trunc(route.igpMetric ?? 0),
                  routerId: Math.trunc(route.routerId ?? 0),
              }))
            : DEFAULT_BGP_ROUTES.map((route) => ({ ...route }));

    let step = 0;
    const survivors = new Set<number>(routes.map((route) => route.id));
    const push = (
        codeLineNumber: number,
        description: string,
        alive: Set<number>,
        criterionColumn: number,
        winner: number | null,
        meta: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(routes, alive, criterionColumn, winner),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { rows: routes.length, cols: COLUMNS.length, ...meta },
        };
        step += 1;
        return frame;
    };

    const eliminatedSoFar = (alive: Set<number>): number[] =>
        routes.filter((route) => !alive.has(route.id)).map((route) => route.id);

    yield push(0, `Read ${routes.length} candidate route(s) for one prefix.`, survivors, -1, null, {
        stage: "init",
        survivors: [...survivors],
        eliminated: [],
    });

    let current = [...routes];
    const stages = [
        { line: 1, col: 1, name: "local preference", text: "keep the highest local preference" },
        { line: 2, col: 2, name: "AS path length", text: "keep the shortest AS path" },
        {
            line: 3,
            col: 3,
            name: "origin type",
            text: "keep the best origin (IGP, then EGP, then incomplete)",
        },
        { line: 4, col: 4, name: "MED", text: "keep the lowest MED within each neighbor AS" },
        { line: 5, col: 5, name: "eBGP", text: "prefer eBGP over iBGP" },
        { line: 6, col: 6, name: "IGP metric", text: "keep the lowest IGP metric to the next hop" },
        { line: 7, col: 7, name: "router ID", text: "break the last tie by the lowest router ID" },
    ];

    for (let stage = 0; stage < stages.length; stage += 1) {
        const before = new Set(current.map((route) => route.id));
        current = applyCriterion(current, stage);
        const after = new Set(current.map((route) => route.id));
        const removed = [...before].filter((id) => !after.has(id));
        const stageInfo = stages[stage];
        yield push(
            stageInfo?.line ?? 0,
            removed.length > 0
                ? `Apply ${stageInfo?.name}: ${stageInfo?.text}; remove route(s) ${removed.join(", ")}.`
                : `Apply ${stageInfo?.name}: ${stageInfo?.text}; no route is removed.`,
            after,
            stageInfo?.col ?? -1,
            null,
            {
                stage: stage + 1,
                criterion: stageInfo?.name ?? "",
                survivors: [...after],
                eliminated: removed,
                allEliminated: eliminatedSoFar(after),
            },
        );
    }

    const winner = current[0]?.id ?? -1;
    yield push(
        8,
        winner >= 0
            ? `Done: route ${winner} is selected after all seven criteria.`
            : `Done: no route survives.`,
        new Set(winner >= 0 ? [winner] : []),
        -1,
        winner >= 0 ? winner : null,
        {
            stage: "done",
            winner,
            survivors: winner >= 0 ? [winner] : [],
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "BGP has to choose one route among many that may all reach the same prefix. Rather than combining attributes into a score, it applies a strict priority list: local preference decides policy first, AS path length measures distance next, and only later do technical attributes such as origin, MED, peering type, interior metric, and router ID matter. Because the list is ordered, a route that wins an early criterion can never be overturned by a later one.",
        invariants: [
            "The survivor set only shrinks as criteria are applied.",
            "Every eliminated route is strictly worse than a survivor on the criterion that removed it.",
            "MED is compared only among routes learned from the same neighbor AS.",
            "The final survivor set is nonempty whenever the input is nonempty.",
        ],
        correctness:
            "Each stage keeps exactly the routes that are optimal on one attribute among the current survivors. Any route removed at a stage cannot be the overall winner, because a surviving route is at least as good on every earlier attribute and strictly better on this one, and earlier attributes dominate later ones. Induction over the stages shows that the survivor set always contains every route that could still win, and after the last stage all remaining routes are tied on every attribute, so picking any one of them is a valid best path.",
        complexityRationale:
            "There are seven criteria and each scans the surviving routes once, so the time is O(7 * routes), written O(criteria * routes). The MED stage builds a map keyed by neighbor AS, which is O(routes) space, and the survivor set itself is O(routes).",
        uses: [
            "Inter-domain routing on the Internet backbone",
            "Traffic engineering with local preference and MED",
            "Teaching policy-based path selection in network courses",
        ],
        references: [
            "Rekhter, Li, and Hares, A Border Gateway Protocol 4 (BGP-4), RFC 4271",
            "Walton, Retana, Chen, and Scudder, The BGP Best Path Selection Algorithm, RFC 8272",
            "Quoitin, Pelsser, Swinnen, and Bonaventure, Interdomain traffic engineering with BGP, IEEE Communications Magazine 2003",
        ],
        workedExample:
            "Two routes have local preference 200. The first has an AS path of length 3 and the second length 2, so the second survives the AS path stage and the first is removed. If both had length 2 but came from the same neighbor AS with MEDs 10 and 4, the second would survive the MED stage. Only after all seven stages does a single route remain.",
    },
    id: "bgp-best-path-selection",
    name: "BGP Best Path Selection",
    category: "production-systems",
    complexity: { time: "O(criteria * routes)", space: "O(routes)" },
    defaultInput: { routes: DEFAULT_BGP_ROUTES },
    visualType: "grid",
    run,
    pseudocode: [
        "read every candidate route and its attributes",
        "keep routes with the highest local preference",
        "keep routes with the shortest AS path",
        "keep routes with the best origin type",
        "within each neighbor AS keep the lowest MED",
        "prefer eBGP routes over iBGP routes",
        "keep the lowest IGP metric to the next hop",
        "break remaining ties by the lowest router ID",
        "done: report the selected best path",
    ],
};

export default module;
