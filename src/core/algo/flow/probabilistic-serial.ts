/**
 * probabilistic-serial.ts – Probabilistic Serial (Fair Random Assignment)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Probabilistic Serial (PS) turns strict preferences over indivisible items
 * into a fair lottery. Picture each item as one unit of a divisible good. All
 * agents simultaneously "eat" their favorite item that still has food, each at
 * one unit per second. When an item runs out its eaters move to their next
 * choice. The amount each agent ate of each item is exactly the probability
 * that agent receives that item. The result is ordinally efficient and envy
 * free with respect to first-order stochastic dominance.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(A · I · P) for A agents, I items, and P preference entries
 *   Space: O(A · I) for the assignment matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The assignment matrix is drawn as a grid, one row per agent.
 *   - Items currently being eaten are YELLOW (comparing).
 *   - Positive allocations are GREEN (sorted).
 *   - The remaining-amount row is PURPLE (pivot) for exhausted items.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The matrix is doubly stochastic when agents and items are equal in number.
 *   - PS is envy free in the first-order stochastic dominance sense.
 *   - Unlike random priority, PS is weakly strategy-proof in important cases
 *     and always ordinally efficient.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    agents?: string[];
    items?: string[];
    preferences?: Record<string, string[]>;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const agents = task.agents ?? ["A", "B", "C"];
    const items = task.items ?? ["x", "y", "z"];
    const preferences: Record<string, string[]> = task.preferences ?? {
        A: ["x", "y", "z"],
        B: ["y", "x", "z"],
        C: ["x", "z", "y"],
    };

    const remaining = new Map<string, number>(items.map((item) => [item, 1]));
    const allocation = new Map<string, Map<string, number>>(
        agents.map((agent) => [agent, new Map(items.map((item) => [item, 0]))]),
    );

    let step = 0;
    let elapsed = 0;
    const eaters = new Map<string, string[]>();

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        agents.forEach((agent, row) => {
            items.forEach((item, col) => {
                const amount = allocation.get(agent)?.get(item) ?? 0;
                const eating = (eaters.get(item) ?? []).includes(agent);
                const state: EntityState = eating
                    ? "comparing"
                    : amount > 1e-9
                      ? "sorted"
                      : "unvisited";
                entities.push({
                    id: `alloc-${agent}-${item}`,
                    type: "cell",
                    label: amount.toFixed(2),
                    value: amount,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, kind: "allocation" },
                });
            });
        });
        items.forEach((item, col) => {
            const amount = remaining.get(item) ?? 0;
            entities.push({
                id: `remaining-${item}`,
                type: "cell",
                label: amount.toFixed(2),
                value: amount,
                state: amount <= 1e-9 ? "pivot" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: agents.length, col, kind: "remaining" },
            });
        });

        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                rows: agents.length + 1,
                cols: items.length,
                time: Number(elapsed.toFixed(3)),
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    const flat = (): number[] =>
        agents.flatMap((agent) => items.map((item) => allocation.get(agent)?.get(item) ?? 0));

    // Frame for pseudocode line 0: the untouched cafeteria.
    yield snap(
        `Each of ${items.length} items starts with one unit; ${agents.length} agents start with nothing.`,
        0,
        { allocation: flat() },
    );

    while (true) {
        eaters.clear();
        for (const agent of agents) {
            const choice = (preferences[agent] ?? []).find(
                (item) => (remaining.get(item) ?? 0) > 1e-12,
            );
            if (choice) {
                const list = eaters.get(choice) ?? [];
                list.push(agent);
                eaters.set(choice, list);
            }
        }
        if (eaters.size === 0) break;

        // Frame for pseudocode line 1: who eats what.
        yield snap(
            `Point every agent at a favorite available item: ${agents
                .map((agent) => `${agent}→${
                    (preferences[agent] ?? []).find((item) => (remaining.get(item) ?? 0) > 1e-12) ?? "–"
                }`)
                .join(", ")}.`,
            1,
            { allocation: flat(), eaters: [...eaters.values()].reduce((n, l) => n + l.length, 0) },
        );

        // Frame for pseudocode line 2: the next event time.
        let dt = Infinity;
        for (const [item, list] of eaters) {
            dt = Math.min(dt, (remaining.get(item) ?? 0) / list.length);
        }
        yield snap(
            `Next event in dt = ${dt.toFixed(3)}: the first pointed item runs out.`,
            2,
            { allocation: flat() },
        );

        // Frame for pseudocode line 3: eat for dt.
        for (const [item, list] of eaters) {
            const amount = dt * list.length;
            remaining.set(item, Math.max(0, (remaining.get(item) ?? 0) - amount));
            for (const agent of list) {
                const row = allocation.get(agent);
                if (row) row.set(item, (row.get(item) ?? 0) + dt);
            }
        }
        elapsed += dt;
        yield snap(
            `Eat for ${dt.toFixed(3)} time units; every eater gains ${dt.toFixed(3)} of its item.`,
            3,
            { allocation: flat() },
        );

        // Frame for pseudocode line 4: drop exhausted items.
        const exhausted = items.filter((item) => (remaining.get(item) ?? 0) <= 1e-9);
        for (const item of exhausted) remaining.set(item, 0);
        yield snap(
            exhausted.length > 0
                ? `Exhausted: ${exhausted.join(", ")} – their eaters move on.`
                : "No item is exhausted yet.",
            4,
            { allocation: flat(), exhausted: exhausted.length },
        );

        // Frame for pseudocode line 5: loop condition.
        const hungry = agents.some((agent) =>
            (preferences[agent] ?? []).some((item) => (remaining.get(item) ?? 0) > 1e-12),
        );
        if (!hungry) break;
        yield snap(
            `Time ${elapsed.toFixed(3)}: some agent still has an available item, so repeat.`,
            5,
            { allocation: flat() },
        );
    }

    const matrix = agents.map((agent) => items.map((item) => allocation.get(agent)?.get(item) ?? 0));
    // Frame for pseudocode line 6: the final lottery.
    yield snap(
        `Probabilistic serial complete after ${elapsed.toFixed(3)} time units: ${agents
            .map(
                (agent) =>
                    `${agent} gets {${items
                        .map((item) => `${item}:${(allocation.get(agent)?.get(item) ?? 0).toFixed(2)}`)
                        .join(", ")}}`,
            )
            .join("; ")}.`,
        6,
        { allocation: flat(), matrix: matrix.flat() },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Treat the items as divisible and let everyone eat their favorite remaining item at the same speed. An item disappears exactly when its eaters have consumed it, and they move to their next choice. The share each agent ate of each item is the probability of receiving it, so the process produces a lottery rather than a single matching.",
        invariants: [
            "Total remaining amount plus total allocation is constant for every item.",
            "Each agent eats at rate one whenever an acceptable item remains.",
            "An agent's allocation is always supported on its preference list.",
        ],
        correctness:
            "The eating process ends with a doubly stochastic matrix when the two sides are equal: every agent eats exactly one unit and every item is fully eaten. Envy freeness follows because an agent always eats its favorite available item, so at every time its consumed bundle first-order stochastically dominates any other agent's. Ordinal efficiency follows from the same exchange argument: no cycle of mutually beneficial reallocations can exist.",
        complexityRationale:
            "There are at most I events because each event exhausts at least one item. Each event scans A agents and their preference lists of length at most I, so the total is O(A I P). The assignment matrix and remaining amounts use O(A I) space.",
        uses: [
            "Fair allocation of courses, offices, or shifts",
            "Lotteries over assignments in matching markets",
            "Comparing fairness of random assignment mechanisms",
        ],
        references: [
            "A. Bogomolnaia and H. Moulin, \"A New Solution to the Random Assignment Problem\", Journal of Economic Theory, 2001",
            "A. Abdulkadiroğlu and T. Sönmez, \"Random Serial Dictatorship and the Core from Random Endowments\", Econometrica, 1998",
        ],
        workedExample:
            "Three agents with preferences A: x, y, z; B: y, x, z; C: x, z, y. At time 0 A and C eat x while B eats y. y runs out first, so B switches to x. At time 0.5 y is gone and x has eaten 0.5 by A and C. When x runs out, A switches to z and C to z as well, and the final matrix gives A and C equal lots while B gets all of y and a share of x.",
    },
    id: "probabilistic-serial",
    name: "Probabilistic Serial",
    category: "flow",
    complexity: { time: "O(A·I·P)", space: "O(A·I)" },
    defaultInput: {
        agents: ["A", "B", "C"],
        items: ["x", "y", "z"],
        preferences: {
            A: ["x", "y", "z"],
            B: ["y", "x", "z"],
            C: ["x", "z", "y"],
        },
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize each item with one unit and each agent with zero allocation",
        "each agent points to their most preferred item with positive remaining amount",
        "let dt be the smallest remaining amount divided by the number of its eaters",
        "advance time by dt and credit dt to every eater's assignment",
        "remove items whose remaining amount reaches zero",
        "repeat while some agent still has an available item",
        "done: the assignment matrix is the probabilistic serial lottery",
    ],
};

export default module;
