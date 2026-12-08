/**
 * popular-matching.ts – Popular Matching (One-Sided Preferences)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In the popular matching model, applicants rank posts and the posts are
 * indifferent. A matching M is *popular* when no other matching M' beats it
 * in a head-to-head vote: the number of applicants who prefer M' to M is at
 * most the number who prefer M to M'.
 *
 * Formally, for every matching M':
 *
 *   |{ i : M' ≻_i M }| ≤ |{ i : M ≻_i M' }|
 *
 * Popularity is a global, pairwise stability criterion: it can be checked
 * without any numeric score for a matching, only by comparing matchings.
 *
 * This module solves small instances exactly by enumerating every matching
 * (each applicant is either unmatched or assigned an unused post from its
 * preference list), comparing each candidate against every other matching,
 * and keeping the best popular one. The classic polynomial algorithm of
 * Abraham, Irving, Kavitha, and Mehlhorn instead reduces the problem to
 * maximum matchings in rank-1 and rank-2 graphs, but the definition itself is
 * the clearest thing to visualize.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(μ² · A) for μ matchings and A applicants
 *   Space: O(μ · A)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The candidate matching is YELLOW (comparing).
 *   - Its strongest opponent is BLUE (active).
 *   - The best popular matching found so far is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every applicant's preference is strict, posts do not vote.
 *   - A popular matching can leave applicants unmatched.
 *   - Ties in the vote (margin 0) do not disqualify a candidate.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Matching = Map<string, string>;

/**
 * The popular matching generator.
 *
 * @param input `{ applicants, posts, preferences }` where preferences maps
 *        each applicant to a ranked list of posts.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            applicants?: string[];
            posts?: string[];
            preferences?: Record<string, string[]>;
        } | null) ?? {};
    const applicants = task.applicants ?? ["a", "b", "c", "d"];
    const posts = task.posts ?? ["1", "2", "3"];
    const preferences: Record<string, string[]> = task.preferences ?? {
        a: ["1", "2"],
        b: ["1", "2"],
        c: ["2", "3"],
        d: ["3"],
    };

    const entities: VisualEntity[] = [...applicants, ...posts].map((label) => ({
        id: `node-${label}`,
        type: "node",
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label, side: applicants.includes(label) ? "applicant" : "post" },
    }));

    const preferenceEdges: VisualEdge[] = [];
    for (const applicant of applicants) {
        (preferences[applicant] ?? []).forEach((post, index) => {
            preferenceEdges.push({
                id: `pref-${applicant}-${post}`,
                sourceId: `node-${applicant}`,
                targetId: `node-${post}`,
                label: String(index + 1),
                state: "idle",
                directed: true,
            });
        });
    }

    // Enumerate every matching: unmatched, or any unused post on the list.
    const matchings: Matching[] = [];
    const current: Matching = new Map<string, string>();
    const used = new Set<string>();
    const enumerate = (index: number): void => {
        if (index === applicants.length) {
            matchings.push(new Map(current));
            return;
        }
        const applicant = applicants[index] as string;
        enumerate(index + 1); // leave unmatched
        for (const post of preferences[applicant] ?? []) {
            if (!used.has(post)) {
                current.set(applicant, post);
                used.add(post);
                enumerate(index + 1);
                current.delete(applicant);
                used.delete(post);
            }
        }
    };
    enumerate(0);

    const rankOf = (matching: Matching, applicant: string): number => {
        const post = matching.get(applicant);
        if (post === undefined) {
            return Number.MAX_SAFE_INTEGER;
        }
        const index = (preferences[applicant] ?? []).indexOf(post);
        return index === -1 ? Number.MAX_SAFE_INTEGER : index;
    };

    // Positive margin: the opponent gets more votes than the candidate.
    const voteMargin = (opponent: Matching, candidate: Matching): number => {
        let margin = 0;
        for (const applicant of applicants) {
            const opponentRank = rankOf(opponent, applicant);
            const candidateRank = rankOf(candidate, applicant);
            if (opponentRank < candidateRank) {
                margin += 1;
            } else if (candidateRank < opponentRank) {
                margin -= 1;
            }
        }
        return margin;
    };

    let step = 0;
    let popularCount = 0;
    let best: Matching | null = null;
    let bestKey = "";
    let bestSize = -1;

    const keyOf = (matching: Matching): string =>
        applicants.map((a) => `${a}:${matching.get(a) ?? "~"}`).join("|");

    const frame = (
        description: string,
        line: number,
        candidate: Matching | null,
        opponent: Matching | null,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const bestPosts = new Set(best ? [...best.values()] : []);
        const bestApplicants = new Set(best ? [...best.keys()] : []);
        const candidatePosts = new Set(candidate ? [...candidate.values()] : []);
        const candidateApplicants = new Set(candidate ? [...candidate.keys()] : []);
        const opponentPosts = new Set(opponent ? [...opponent.values()] : []);
        const opponentApplicants = new Set(opponent ? [...opponent.keys()] : []);

        for (const entity of entities) {
            const label = String(entity.metadata.label);
            const isApplicant = applicants.includes(label);
            const inBest = isApplicant ? bestApplicants.has(label) : bestPosts.has(label);
            const inCandidate = isApplicant
                ? candidateApplicants.has(label)
                : candidatePosts.has(label);
            const inOpponent = isApplicant
                ? opponentApplicants.has(label)
                : opponentPosts.has(label);
            entity.state = inBest
                ? "sorted"
                : inCandidate
                  ? "comparing"
                  : inOpponent
                    ? "active"
                    : "unvisited";
        }

        for (const edge of preferenceEdges) {
            const applicant = edge.sourceId.replace("node-", "");
            const post = edge.targetId.replace("node-", "");
            const inBest = best?.get(applicant) === post;
            const inCandidate = candidate?.get(applicant) === post;
            const inOpponent = opponent?.get(applicant) === post;
            edge.state = inBest
                ? "path"
                : inCandidate
                  ? "comparing"
                  : inOpponent
                    ? "active"
                    : "idle";
        }

        const currentStep = step;
        step += 1;
        return {
            stepNumber: currentStep,
            entities: entities.map((e) => ({ ...e })),
            edges: preferenceEdges.map((e) => ({ ...e })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                candidates: matchings.length,
                popular: popularCount,
                bestSize,
                ...extra,
            },
        };
    };

    yield frame(
        `Popular matching with ${applicants.length} applicants and ${posts.length} posts – ${matchings.length} matchings to compare.`,
        0,
        null,
        null,
    );

    for (const candidate of matchings) {
        yield frame(`Candidate matching ${keyOf(candidate)}.`, 1, candidate, null);

        let worstMargin = -Infinity;
        let worstOpponent: Matching | null = null;
        for (const opponent of matchings) {
            const margin = voteMargin(opponent, candidate);
            if (margin > worstMargin) {
                worstMargin = margin;
                worstOpponent = opponent;
            }
        }

        yield frame(
            `Compared with all ${matchings.length} matchings – worst vote margin ${worstMargin} against ${worstOpponent ? keyOf(worstOpponent) : "none"}.`,
            2,
            candidate,
            worstOpponent,
            { worstMargin },
        );

        if (worstMargin > 0) {
            yield frame(
                "Some matching gets strictly more votes, so this candidate is not popular.",
                3,
                candidate,
                worstOpponent,
            );
            continue;
        }

        popularCount += 1;
        yield frame("No matching beats it – this candidate is popular.", 4, candidate, null);

        const key = keyOf(candidate);
        if (candidate.size > bestSize || (candidate.size === bestSize && key < bestKey)) {
            best = new Map(candidate);
            bestKey = key;
            bestSize = candidate.size;
            yield frame(
                `New best popular matching (${bestSize} matched applicant(s)): ${key}.`,
                5,
                candidate,
                null,
            );
        }
    }

    yield frame(
        best
            ? `Done: best popular matching ${keyOf(best)} matches ${bestSize} applicant(s); ${popularCount} popular matching(s) in total.`
            : `Done: no popular matching exists for this instance.`,
        6,
        best,
        null,
        { matching: best ? [...best.entries()].map(([a, p]) => `${a}-${p}`) : [] },
    );
}

/** The popular matching module, registered with the engine. */
const module: AlgorithmModule = {
    id: "popular-matching",
    name: "Popular Matching",
    category: "flow",
    complexity: { time: "O(μ² · A)", space: "O(μ · A)" },
    defaultInput: {
        applicants: ["a", "b", "c", "d"],
        posts: ["1", "2", "3"],
        preferences: {
            a: ["1", "2"],
            b: ["1", "2"],
            c: ["2", "3"],
            d: ["3"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "enumerate every matching of applicants to posts (including unmatched)",
        "for each candidate matching M",
        "  compare M against every matching M′ by vote margin",
        "  if some M′ gets more votes: M is not popular",
        "  otherwise M is popular",
        "  keep the popular matching with the most matched applicants",
        "done: return the best popular matching",
    ],
    education: {
        intuition:
            "Imagine applicants comparing two matchings by majority vote: each applicant votes for the matching where their assigned post is better, and unmatched is worst. A matching is popular when it cannot lose such a vote to any other matching. This is a global stability notion that does not need numeric utilities, and it naturally allows some applicants to be unmatched when posts are scarce.",
        invariants: [
            "Every enumerated matching assigns each applicant at most one post and each post at most one applicant.",
            "The vote margin is antisymmetric: margin(M′, M) = −margin(M, M′).",
            "A candidate with a nonpositive worst margin is popular.",
        ],
        correctness:
            "The enumeration generates every matching exactly once: for each applicant it branches on being unmatched or taking each unused post on the preference list. By definition, a candidate is popular exactly when no other matching has a strictly positive vote margin against it. Taking the maximum over all opponents therefore decides popularity exactly, and keeping the largest popular candidate returns the best popular matching.",
        complexityRationale:
            "With μ matchings and A applicants, each pairwise comparison costs O(A), so the exhaustive test is O(μ² · A). Storing all matchings costs O(μ · A). For sparse preference lists μ grows like the product of (degree + 1), which is why the polynomial rank-1/rank-2 algorithm matters on large inputs.",
        uses: [
            "Assigning limited resources when agents have strict preferences",
            "Comparing allocation rules without cardinal utility scores",
            "Teaching the difference between popular, stable, and maximum matchings",
        ],
        references: [
            "Abraham, Irving, Kavitha, and Mehlhorn, Popular matchings (2005)",
            "Gärdenfors, Match making: assignments based on unanimous preferences (1975)",
            "Manlove, Algorithmics of Matching Under Preferences, popularity chapter",
        ],
        workedExample:
            "Applicants a and b both rank post 1 first, c ranks 2 first, and d only accepts 3. Matching a-1, c-2, d-3 leaves b unmatched. Another matching b-1, c-2, d-3 leaves a unmatched, and a and b each prefer the one where they get post 1, so the two tie at margin zero. A matching that gives both 1 and 2 to a single applicant while another applicant gets nothing is beaten by the swap, so it is not popular.",
    },
};

export default module;
