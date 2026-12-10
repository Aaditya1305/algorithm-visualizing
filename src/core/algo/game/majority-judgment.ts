/**
 * majority-judgment.ts - Majority Judgment
 *
 * Voters grade every candidate on a common scale (Reject up to Excellent)
 * instead of ranking them. A candidate's majority grade is the median of her
 * grades: the grade a majority gives at least and a majority gives at most.
 * When two candidates share the same median, the tie is broken by removing
 * one median from each and comparing the next medians, repeating until the
 * sequences differ. The full sequence of medians is the candidate's merit
 * profile, and profiles are ordered lexicographically.
 *
 * Time O(v * m log v) for v ballots over m candidates; space O(v * m).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Grade words for the default five-point scale, from worst to best. */
export const GRADE_LABELS = ["Reject", "Poor", "Acceptable", "Good", "Excellent"];

/** The sequence of medians obtained by repeatedly removing the lower median. */
export function meritProfile(grades: number[]): number[] {
    const remaining = [...grades].sort((a, b) => a - b);
    const profile: number[] = [];
    while (remaining.length > 0) {
        const index = Math.floor((remaining.length - 1) / 2);
        profile.push(remaining[index] ?? 0);
        remaining.splice(index, 1);
    }
    return profile;
}

/** Compare merit profiles: negative when a ranks above b, positive when below. */
export function compareProfiles(a: number[], b: number[]): number {
    const length = Math.max(a.length, b.length);
    for (let i = 0; i < length; i += 1) {
        if ((a[i] ?? -1) !== (b[i] ?? -1)) return (b[i] ?? -1) - (a[i] ?? -1);
    }
    return 0;
}

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, Math.trunc(value)));
}

function makeCells(
    rows: number[][],
    cols: number,
    activeRow: number,
    sortedRows: boolean[],
    winners: number[],
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < rows.length; row += 1) {
        const grades = rows[row] ?? [];
        for (let col = 0; col < cols; col += 1) {
            const present = col < grades.length;
            const value = present ? (grades[col] ?? 0) : -1;
            const state: EntityState = winners.includes(row)
                ? "sorted"
                : row === activeRow
                  ? "comparing"
                  : sortedRows[row]
                    ? "visited"
                    : "idle";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: present ? String(value) : "",
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, candidate: row, present },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { ballots?: number[][]; candidates?: number; maxGrade?: number } | null) ?? {};
    const maxGrade = clamp(
        typeof task.maxGrade === "number" ? task.maxGrade : GRADE_LABELS.length - 1,
        1,
        GRADE_LABELS.length - 1,
    );
    const ballots =
        Array.isArray(task.ballots) && task.ballots.length > 0
            ? task.ballots.map((ballot) =>
                  Array.isArray(ballot) ? ballot.map((grade) => clamp(grade, 0, maxGrade)) : [],
              )
            : [
                  [2, 3, 1],
                  [3, 3, 2],
                  [4, 4, 2],
                  [4, 4, 3],
              ];
    const m = Math.max(
        2,
        typeof task.candidates === "number"
            ? Math.trunc(task.candidates)
            : Math.max(...ballots.map((b) => b.length)),
    );

    const grades: number[][] = Array.from({ length: m }, (_, c) =>
        ballots.map((ballot) => ballot[c] ?? 0),
    );
    const profiles = grades.map(meritProfile);
    const ranking = Array.from({ length: m }, (_, c) => c).sort(
        (a, b) => compareProfiles(profiles[a] ?? [], profiles[b] ?? []) || a - b,
    );
    const topProfile = profiles[ranking[0] ?? 0] ?? [];
    const winners = ranking.filter((c) => compareProfiles(profiles[c] ?? [], topProfile) === 0);
    const cols = Math.max(m, ...grades.map((row) => row.length));
    const display = grades.map((row) => [...row]);
    const sortedRows = new Array<boolean>(m).fill(false);

    let step = 0;
    const push = (
        codeLineNumber: number,
        description: string,
        activeRow: number,
        meta: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(display, cols, activeRow, sortedRows, winners),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta,
        };
        step += 1;
        return frame;
    };

    const base = {
        rows: m,
        cols,
        candidates: m,
        ballots: ballots.length,
        maxGrade,
    };

    yield push(
        0,
        `Read ${ballots.length} ballot(s) grading ${m} candidate(s) on a scale from 0 to ${maxGrade}.`,
        -1,
        {
            ...base,
            phase: "init",
        },
    );

    for (let c = 0; c < m; c += 1) {
        const row = display[c] ?? [];
        yield push(1, `Candidate ${c} gathers ${row.length} grade(s): [${row.join(", ")}].`, c, {
            ...base,
            phase: "collect",
            candidate: c,
            grades: [...row],
        });
    }

    for (let c = 0; c < m; c += 1) {
        display[c] = [...(grades[c] ?? [])].sort((a, b) => a - b);
        sortedRows[c] = true;
        yield push(2, `Sort candidate ${c}'s grades: [${(display[c] ?? []).join(", ")}].`, c, {
            ...base,
            phase: "sort",
            candidate: c,
            sorted: [...(display[c] ?? [])],
        });
    }

    for (let c = 0; c < m; c += 1) {
        const median = profiles[c]?.[0] ?? 0;
        yield push(
            3,
            `Candidate ${c}'s majority grade is the median ${median} (${GRADE_LABELS[median] ?? "grade"}).`,
            c,
            {
                ...base,
                phase: "median",
                candidate: c,
                median,
                profile: [...(profiles[c] ?? [])],
            },
        );
    }

    let tied = ranking.filter(
        (c) => (profiles[c]?.[0] ?? -1) === (profiles[ranking[0] ?? 0]?.[0] ?? -2),
    );
    let depth = 0;
    const maxDepth = Math.max(...profiles.map((profile) => profile.length), 1);
    while (tied.length > 1 && depth < maxDepth) {
        yield push(
            4,
            `Candidates ${tied.join(", ")} share median ${profiles[tied[0] ?? 0]?.[depth] ?? 0} at depth ${depth}.`,
            tied[0] ?? -1,
            {
                ...base,
                phase: "tie-check",
                depth,
                tied: [...tied],
                medians: tied.map((c) => profiles[c]?.[depth] ?? -1),
            },
        );
        yield push(
            5,
            `Remove one median grade from each tied candidate and look one level deeper.`,
            tied[0] ?? -1,
            {
                ...base,
                phase: "tie-strip",
                depth,
                tied: [...tied],
            },
        );
        const nextDepth = depth + 1;
        const values = tied.map((c) => profiles[c]?.[nextDepth] ?? -1);
        const best = Math.max(...values);
        const survivors = tied.filter((_, index) => values[index] === best);
        yield push(
            6,
            `Next medians are [${values.join(", ")}]; the largest is ${best}.`,
            survivors[0] ?? tied[0] ?? -1,
            {
                ...base,
                phase: "tie-break",
                depth: nextDepth,
                tied: [...survivors],
                medians: [...values],
            },
        );
        tied = survivors;
        depth = nextDepth;
    }

    yield push(
        7,
        `Rank by merit profile: ${ranking.map((c) => `${c}:[${(profiles[c] ?? []).join(",")}]`).join("  ")}.`,
        -1,
        {
            ...base,
            phase: "rank",
            ranking: [...ranking],
            profiles: profiles.map((profile) => profile.join(",")).join(" | "),
        },
    );

    yield push(
        8,
        winners.length === 1
            ? `Done: candidate ${winners[0]} wins with majority grade ${topProfile[0] ?? 0}.`
            : `Done: candidates ${winners.join(", ")} tie on the full merit profile.`,
        -1,
        {
            ...base,
            phase: "done",
            ranking: [...ranking],
            winners: [...winners],
            winningMedian: topProfile[0] ?? 0,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Majority judgment asks for grades rather than rankings, then looks for the grade that splits the electorate in half. That median is the majority grade: a majority rates the candidate at least that high and a majority rates her no higher. Comparing medians first, then stripping one median from each tied candidate and comparing again, gives a complete order without ever adding grades across voters.",
        invariants: [
            "Every recorded median is a majority grade of the grades that remain at that depth.",
            "Removing one median from each tied candidate preserves the relative order of the rest.",
            "A candidate's merit profile has exactly as many entries as she has grades.",
            "Raising one grade can never lower a candidate's merit profile lexicographically.",
        ],
        correctness:
            "At each depth the median is the smallest grade such that at least half of the remaining grades are greater than or equal to it, and the largest such that at least half are less than or equal to it. When two candidates share a median, deleting one copy from each leaves the question of which candidate's remaining distribution is better, so the comparison moves to the next median. Lexicographic comparison of the resulting sequences is therefore exactly the majority-judgment order, and sorting by that comparison yields the ranking with the maximal-profile candidates as winners.",
        complexityRationale:
            "Sorting each candidate's v grades costs O(v log v), so all m candidates cost O(v m log v). Building each merit profile removes v medians with a linear scan per removal, O(v^2) per candidate, which is dominated for the small ballot counts shown here. The grid stores one cell per candidate and grade position, O(v m) space.",
        uses: [
            "Multi-candidate elections where grades are more natural than rankings",
            "Aggregating expert ratings, such as wine or figure-skating scores",
            "Ranking options in participatory budgeting and procurement decisions",
        ],
        references: [
            "Balinski and Laraki, Majority Judgment: Measuring, Ranking, and Electing, MIT Press 2010",
            "Arrow, Social Choice and Individual Values, 1951",
            "Felsenthal and Machover, The Measurement of Voting Power, 1998",
        ],
        workedExample:
            "Two candidates and four voters give A the grades 2, 3, 4, 4 and B the grades 3, 3, 4, 4. Both have lower median 3, so one median is removed from each. The remaining grades are A: 2, 4, 4 and B: 3, 4, 4, whose medians are both 4. Removing those leaves A: 2, 4 and B: 3, 4, whose medians are 2 and 3, so B wins on the third comparison even though their first medians were equal.",
    },
    id: "majority-judgment",
    name: "Majority Judgment",
    category: "game",
    complexity: { time: "O(v * m log v)", space: "O(v * m)" },
    defaultInput: {
        ballots: [
            [2, 3, 1],
            [3, 3, 2],
            [4, 4, 2],
            [4, 4, 3],
        ],
        candidates: 3,
        maxGrade: 4,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the ballots and the ordered grade scale",
        "for each candidate gather one grade from every ballot",
        "sort that candidate's grades in increasing order",
        "record the median grade as the candidate's majority grade",
        "while leading candidates share the same median",
        "remove one median grade from each tied candidate",
        "compare the next median grade to break the tie",
        "rank candidates by their full sequence of medians",
        "done: report the ranking and the winner",
    ],
};

export default module;
