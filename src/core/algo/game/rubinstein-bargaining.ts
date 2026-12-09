/**
 * rubinstein-bargaining.ts - Rubinstein Alternating-Offers Bargaining
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two players split a pie of size one by alternating offers. Player 1 proposes
 * first; the responder may accept or reject, and a rejection moves to the next
 * round where the roles swap and both future payoffs shrink by discount factors
 * delta1 and delta2. Solving the finite-horizon game by backward induction shows
 * that the responder is offered exactly their discounted continuation value,
 * and the first-round split converges to the Rubinstein equilibrium
 * (1 - delta2) / (1 - delta1*delta2) for the first proposer.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T) rounds of backward induction
 *   Space: O(T) for the per-round values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Two bars show the two players' equilibrium shares at each round.
 *   - The proposing player's bar is active; the responder's is comparing.
 *   - The final frame compares the first-round split with the closed form.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function clamp(value: unknown, lo: number, hi: number, fallback: number): number {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, n));
}

function makeBars(shares: [number, number], proposer: number, final: boolean): VisualEntity[] {
    const states: EntityState[] = final
        ? ["sorted", "sorted"]
        : proposer === 0
          ? ["active", "comparing"]
          : ["comparing", "active"];
    return shares.map((share, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `P${index + 1} ${(share * 100).toFixed(1)}%`,
        value: share,
        state: states[index]!,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { player: index + 1, share },
    }));
}

/** Rubinstein bargaining by backward induction. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rounds?: number; delta1?: number; delta2?: number } | null) ?? {};
    const T = Math.floor(clamp(task.rounds ?? 6, 1, 24, 6));
    const d1 = clamp(task.delta1 ?? 0.9, 0.01, 0.999, 0.9);
    const d2 = clamp(task.delta2 ?? 0.8, 0.01, 0.999, 0.8);
    const delta = [d1, d2];

    let step = 0;
    const emit = (
        shares: [number, number],
        proposer: number,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | number[]>,
        final = false,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(shares, proposer, final),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { rounds: T, delta1: d1, delta2: d2, ...meta },
        };
        step += 1;
        return frame;
    };

    yield emit(
        [0.5, 0.5],
        0,
        `Alternating offers on a unit pie: ${T} round(s), discounts delta1 = ${d1}, delta2 = ${d2}.`,
        0,
        { phase: "setup" },
    );

    const proposerValue = new Array<number>(T).fill(0);
    for (let t = T - 1; t >= 0; t -= 1) {
        const proposer = t % 2;
        if (t === T - 1) {
            proposerValue[t] = 1;
            yield emit(
                [proposer === 0 ? 1 : 0, proposer === 1 ? 1 : 0],
                proposer,
                `Last round ${t}: the responder has no alternative, so P${proposer + 1} proposes and keeps the whole pie.`,
                1,
                { round: t, proposer, proposerValue: 1 },
            );
            continue;
        }
        const responder = 1 - proposer;
        const offered = delta[responder]! * proposerValue[t + 1]!;
        proposerValue[t] = 1 - offered;
        const shares: [number, number] =
            proposer === 0 ? [proposerValue[t]!, offered] : [offered, proposerValue[t]!];
        yield emit(
            shares,
            proposer,
            `Round ${t}: P${proposer + 1} offers P${responder + 1} the discounted continuation ${offered.toFixed(4)} = delta * ${proposerValue[t + 1]!.toFixed(4)}.`,
            2,
            { round: t, proposer, offered, proposerValue: proposerValue[t]! },
        );
    }

    const firstShares: [number, number] =
        proposerValue[0]! >= 0 ? [proposerValue[0]!, 1 - proposerValue[0]!] : [0, 1];
    yield emit(
        firstShares,
        0,
        `At round 0 the proposer keeps the remainder: P1 gets ${firstShares[0].toFixed(4)}, P2 gets ${firstShares[1].toFixed(4)}.`,
        3,
        { round: 0, shares: firstShares },
    );

    const infinite0 = (1 - d2) / (1 - d1 * d2);
    const infinite1 = (d2 * (1 - d1)) / (1 - d1 * d2);
    yield emit(
        [firstShares[0], firstShares[1]],
        0,
        `Finite first-round split (${firstShares[0].toFixed(4)}, ${firstShares[1].toFixed(4)}) approaches the Rubinstein value (${infinite0.toFixed(4)}, ${infinite1.toFixed(4)}) as the horizon grows.`,
        4,
        {
            shares: firstShares,
            infinite: [infinite0, infinite1],
            gap: Math.abs(firstShares[0] - infinite0),
        },
        true,
    );
}

const module: AlgorithmModule = {
    id: "rubinstein-bargaining",
    name: "Rubinstein Bargaining",
    category: "game",
    complexity: { time: "O(T)", space: "O(T)" },
    defaultInput: { rounds: 6, delta1: 0.9, delta2: 0.8 },
    visualType: "array",
    run,
    education: {
        intuition:
            "Work from the last round: whoever proposes there can keep everything, because the responder has nothing better to do. One round earlier, the responder will accept only an amount at least as good as what they would get by rejecting and becoming the proposer, discounted. So the current proposer offers exactly that and keeps the rest. Rolling this logic back to the first round pins down the opening offer.",
        invariants: [
            "At every round the two shares sum to one.",
            "The responder is offered exactly their discounted continuation value.",
            "The proposer's value is one minus that offer.",
        ],
        correctness:
            "Backward induction is the unique subgame-perfect equilibrium of the finite alternating-offers game: at each node the responder accepts any offer at least their continuation value and rejects less, so the proposer optimizes by offering exactly that value. As the horizon grows the recursion tends to its fixed point, giving the closed-form Rubinstein split; the parity of the horizon only changes the transient, not the limit.",
        complexityRationale:
            "One backward pass over T rounds, each doing constant arithmetic, costs O(T) time and stores O(T) values. The visualization emits one frame per round.",
        uses: [
            "Modeling wage and price negotiation",
            "Explaining why patience is a bargaining advantage",
            "Foundations of sequential equilibrium in dynamic games",
        ],
        references: [
            "Rubinstein, Perfect Equilibrium in a Bargaining Model, Econometrica, 1982",
            "Osborne and Rubinstein, Bargaining and Markets, 1990",
        ],
        workedExample:
            "With equal discounts 0.5 and a long horizon, the first proposer offers about one third to the responder and keeps two thirds, matching (1 - 0.5) / (1 - 0.25) = 2/3. A shorter horizon shifts the split because the last proposer keeps everything.",
    },
    pseudocode: [
        "set the unit pie, discounts delta1 and delta2, and a finite horizon T",
        "at the last round the responder has no alternative, so the proposer takes all",
        "going backward: offer the responder delta times their value as next proposer",
        "the proposer keeps the rest of the pie",
        "done: the first-round split approaches the Rubinstein closed form",
    ],
};

export default module;
