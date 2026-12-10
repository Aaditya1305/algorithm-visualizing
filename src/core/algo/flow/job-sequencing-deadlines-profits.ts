/**
 * job-sequencing-deadlines-profits.ts – Job Sequencing With Deadlines
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each job takes one unit of time, has a deadline d, and earns a profit p when
 * it is completed by that deadline. Only one job runs at a time. The goal is a
 * feasible subset of maximum total profit.
 *
 * The classic greedy is optimal because feasible job sets form a matroid:
 * sort jobs by decreasing profit, then schedule a job in the latest free slot
 * at or before its deadline. A disjoint-set over slots answers "latest free
 * slot" in almost constant time.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n + n α(D)) – sorting plus near-constant slot lookups
 *   Space: O(n + D) for jobs and the slot disjoint-set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The job under consideration is YELLOW (comparing).
 *   - Scheduled jobs and their slots are GREEN (sorted).
 *   - Rejected jobs are RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Feasible sets form a matroid, so the profit greedy is exact.
 *   - Deadlines are counted in whole time units starting at 1.
 *   - Jobs with deadline 0 can never be scheduled.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Job {
    name: string;
    deadline: number;
    profit: number;
}

interface Task {
    jobs?: Job[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const jobs: Job[] = (
        task.jobs ?? [
            { name: "A", deadline: 2, profit: 100 },
            { name: "B", deadline: 1, profit: 19 },
            { name: "C", deadline: 2, profit: 27 },
            { name: "D", deadline: 1, profit: 25 },
            { name: "E", deadline: 3, profit: 15 },
        ]
    ).map((j) => ({
        name: j.name,
        deadline: Math.max(0, Math.floor(j.deadline)),
        profit: j.profit,
    }));
    const maxDeadline = Math.max(1, ...jobs.map((j) => j.deadline));
    const slots: Array<string | null> = Array<string | null>(maxDeadline).fill(null);
    const ordered = jobs
        .map((j, i) => ({ ...j, index: i }))
        .sort((a, b) => b.profit - a.profit || a.index - b.index);

    const parent: number[] = Array.from({ length: maxDeadline + 1 }, (_, i) => i);
    const find = (x: number): number => {
        let root = x;
        while ((parent[root] ?? 0) !== root) root = parent[root] as number;
        let cur = x;
        while ((parent[cur] ?? 0) !== cur) {
            const next = parent[cur] as number;
            parent[cur] = root;
            cur = next;
        }
        return root;
    };

    const states = new Map<string, EntityState>();
    const entities = (): VisualEntity[] => {
        const out: VisualEntity[] = [];
        ordered.forEach((job, position) => {
            const id = `job-${job.index}`;
            out.push({
                id,
                type: "cell",
                label: `${job.name} d${job.deadline} p${job.profit}`,
                value: job.name,
                state: states.get(id) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: position, deadline: job.deadline, profit: job.profit },
            });
        });
        for (let slot = 1; slot <= maxDeadline; slot += 1) {
            const id = `slot-${slot}`;
            out.push({
                id,
                type: "cell",
                label: slots[slot - 1] ?? "free",
                value: slots[slot - 1] ?? "",
                state: states.get(id) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: slot - 1, slot },
            });
        }
        return out;
    };

    let step = 0;
    let profit = 0;
    const scheduled: string[] = [];
    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const current = step;
        step += 1;
        return {
            stepNumber: current,
            entities: entities(),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { profit, scheduled: scheduled.slice(), ...extra },
        };
    };

    yield frame(
        `Sorted ${jobs.length} jobs by decreasing profit: ${ordered.map((j) => `${j.name}(${j.profit})`).join(", ")}.`,
        0,
        { slots: maxDeadline },
    );

    yield frame(
        `Created a disjoint-set over ${maxDeadline} time slots so the latest free slot is found quickly.`,
        1,
        { slots: maxDeadline },
    );

    for (const job of ordered) {
        states.set(`job-${job.index}`, "comparing");
        yield frame(`Consider ${job.name}: deadline ${job.deadline}, profit ${job.profit}.`, 2, {
            job: job.name,
        });

        const slot = job.deadline > 0 ? find(job.deadline) : 0;
        yield frame(
            slot > 0
                ? `Latest free slot for ${job.name} is slot ${slot}.`
                : `No free slot at or before deadline ${job.deadline} for ${job.name}.`,
            3,
            { job: job.name, slot },
        );

        if (slot > 0) {
            slots[slot - 1] = job.name;
            parent[slot] = find(slot - 1);
            profit += job.profit;
            scheduled.push(job.name);
            states.set(`job-${job.index}`, "sorted");
            states.set(`slot-${slot}`, "sorted");
            yield frame(`Schedule ${job.name} in slot ${slot}; total profit is now ${profit}.`, 4, {
                job: job.name,
                slot,
            });
        } else {
            states.set(`job-${job.index}`, "error");
            yield frame(`Skip ${job.name} – every slot up to its deadline is taken.`, 5, {
                job: job.name,
            });
        }
    }

    yield frame(`Maximum profit ${profit} from the jobs ${scheduled.join(", ") || "(none)"}.`, 6, {
        finished: true,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "High-profit jobs should get the first chance at a slot, and each one is best placed as late as possible to leave early slots for jobs with tight deadlines. A disjoint-set over slots makes that placement fast.",
        invariants: [
            "The scheduled set is feasible: job t of the deadline order finishes by its deadline.",
            "Every processed job is either scheduled or provably cannot be added.",
            "The disjoint-set maps each occupied slot to the next free slot below it.",
        ],
        correctness:
            "The family of feasible job sets is a matroid (the scheduling matroid). Greedy over a matroid with weights yields a maximum-weight independent set, so accepting a job whenever its deadline set has a free slot is optimal. The exchange property guarantees that rejecting a job when no slot is free never loses a better solution.",
        complexityRationale:
            "Sorting costs O(n log n). Each job performs one find with path compression, which is O(α(D)) amortized, so the scheduling phase is O(n α(D)). Storage is O(n) for jobs and O(D) for the slot array and disjoint-set.",
        uses: [
            "Batching tasks with due dates and rewards",
            "Admission control with per-period capacity",
            "Teaching weighted matroid greedy",
        ],
        references: [
            "Jackson, Scheduling a production line to minimize maximum tardiness (1955)",
            "Edmonds, Matroids and the greedy algorithm (1971)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, greedy algorithms",
        ],
        workedExample:
            "Jobs A(deadline 2, profit 100), C(2, 27), D(1, 25), B(1, 19), E(3, 15). A takes slot 2, C takes slot 1, D and B are skipped, E takes slot 3. Total profit 142, which is the maximum over all feasible subsets.",
    },
    id: "job-sequencing-deadlines-profits",
    name: "Job Sequencing With Deadlines",
    category: "flow",
    complexity: { time: "O(n log n + n α(D))", space: "O(n + D)" },
    defaultInput: {
        jobs: [
            { name: "A", deadline: 2, profit: 100 },
            { name: "B", deadline: 1, profit: 19 },
            { name: "C", deadline: 2, profit: 27 },
            { name: "D", deadline: 1, profit: 25 },
            { name: "E", deadline: 3, profit: 15 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "sort jobs by decreasing profit",
        "create a disjoint-set over time slots 1..maxDeadline",
        "for each job in sorted order",
        "  find the latest free slot at or before its deadline",
        "  if a slot exists: schedule the job there and occupy the slot",
        "  otherwise skip the job",
        "done: scheduled jobs form a maximum-profit feasible set",
    ],
};

export default module;
