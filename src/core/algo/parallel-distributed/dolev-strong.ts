/**
 * dolev-strong.ts - Dolev-Strong Authenticated Byzantine Broadcast
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A sender wants every correct process to agree on one value even if some
 * processes are Byzantine. Messages carry unforgeable signatures. In round one
 * the sender signs its value and sends it out. In each later round a process
 * forwards a message it received last round, appending its own signature, but
 * only if it has not signed that message before. After f+1 rounds any message
 * with f+1 signatures is certified, and every correct process decides the same
 * value. With signatures the protocol tolerates any number of faults.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(f * n^2) message forwards across f+1 rounds
 *   Space: O(n^2) signatures stored per process
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Processes sit on a circle; the sender is P0.
 *   - Directed edges are the messages sent in the current round, labeled by value.
 *   - The final frames report certification and the shared decision.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Msg {
    value: number;
    signers: number[];
}

function clampInt(value: unknown, lo: number, hi: number, fallback: number): number {
    const n = Math.floor(Number(value));
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, n));
}

const keyOf = (m: Msg): string => `${m.value}:${[...m.signers].sort((a, b) => a - b).join(",")}`;

function makeNodes(n: number, states: EntityState[]): VisualEntity[] {
    return Array.from({ length: n }, (_, i) => {
        const angle = (2 * Math.PI * i) / n - Math.PI / 2;
        return {
            id: `node-${i}`,
            type: "node" as const,
            label: `P${i}`,
            value: i,
            state: states[i] ?? "idle",
            x: 300 + 180 * Math.cos(angle),
            y: 300 + 180 * Math.sin(angle),
            width: 0,
            height: 0,
            metadata: { index: i },
        };
    });
}

function makeEdges(round: number, sent: Array<{ from: number; to: number; value: number }>): VisualEdge[] {
    return sent.map((e, k) => ({
        id: `edge-r${round}-${e.from}-${e.to}-${k}`,
        sourceId: `node-${e.from}`,
        targetId: `node-${e.to}`,
        label: String(e.value),
        state: "active",
        directed: true,
    }));
}

function decide(messages: Msg[], f: number): number {
    const best = new Map<number, number>();
    for (const m of messages) {
        if (m.signers.length >= f + 1) {
            best.set(m.value, Math.max(best.get(m.value) ?? 0, m.signers.length));
        }
    }
    if (best.size === 0) return -1;
    return [...best.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]![0];
}

/** Dolev-Strong broadcast with an optionally equivocating sender. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; f?: number; senderFaulty?: boolean; value?: number } | null) ?? {};
    const n = clampInt(task.n ?? 5, 4, 8, 5);
    const f = clampInt(task.f ?? 1, 1, n - 1, 1);
    const senderFaulty = task.senderFaulty === true;
    const senderValue = task.value === 0 ? 0 : 1;
    const correct = Array.from({ length: n - 1 }, (_, i) => i + 1);

    let step = 0;
    const emit = (
        round: number,
        states: EntityState[],
        sent: Array<{ from: number; to: number; value: number }>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeNodes(n, states),
            edges: makeEdges(round, sent),
            description,
            codeLineNumber,
            layout: "graph",
            meta: { n, f, rounds: f + 1, senderFaulty, round, ...meta },
        };
        step += 1;
        return frame;
    };

    const idle = Array.from({ length: n }, (_, i): EntityState => (i === 0 ? "active" : "idle"));
    yield emit(0, idle, [], `Sender P0 broadcasts value ${senderValue} to ${n - 1} processes, tolerating f = ${f}.`, 0, {
        phase: "setup",
    });

    const inbox = new Map<number, Msg[]>();
    const seen = new Map<number, Map<string, Msg>>();
    for (let p = 0; p < n; p += 1) {
        inbox.set(p, []);
        seen.set(p, new Map());
    }

    const sentRound1: Array<{ from: number; to: number; value: number }> = [];
    for (let to = 1; to < n; to += 1) {
        const value = senderFaulty ? to % 2 : senderValue;
        const msg: Msg = { value, signers: [0] };
        inbox.get(to)!.push(msg);
        seen.get(to)!.set(keyOf(msg), msg);
        sentRound1.push({ from: 0, to, value });
    }
    const round1States = Array.from({ length: n }, (_, i): EntityState => (i === 0 ? (senderFaulty ? "error" : "active") : "comparing"));
    yield emit(1, round1States, sentRound1, `Round 1: the ${senderFaulty ? "faulty" : "honest"} sender ${senderFaulty ? "sends different values to different processes" : `signs ${senderValue} and sends it to all`}.`, 0, {
        signed: [0],
    });

    let currentInbox = inbox;
    for (let r = 2; r <= f + 1; r += 1) {
        const nextInbox = new Map<number, Msg[]>();
        for (let p = 0; p < n; p += 1) nextInbox.set(p, []);
        const sent: Array<{ from: number; to: number; value: number }> = [];
        for (const p of correct) {
            const forwarded = new Set<string>();
            for (const msg of currentInbox.get(p)!) {
                if (msg.signers.length !== r - 1 || msg.signers.includes(p)) continue;
                const k = keyOf(msg);
                if (forwarded.has(k)) continue;
                forwarded.add(k);
                const nm: Msg = { value: msg.value, signers: [...msg.signers, p] };
                for (let q = 0; q < n; q += 1) {
                    if (q === p) continue;
                    nextInbox.get(q)!.push(nm);
                    sent.push({ from: p, to: q, value: nm.value });
                }
            }
        }
        for (let q = 0; q < n; q += 1) {
            const unique = new Map<string, Msg>();
            for (const m of nextInbox.get(q)!) unique.set(keyOf(m), m);
            nextInbox.set(q, [...unique.values()]);
            for (const m of nextInbox.get(q)!) seen.get(q)!.set(keyOf(m), m);
        }
        currentInbox = nextInbox;
        const forwardStates = Array.from({ length: n }, (_, i): EntityState => (i === 0 ? (senderFaulty ? "error" : "visited") : "active"));
        yield emit(r, forwardStates, sent, `Round ${r}: processes forward new ${r - 1}-signature messages with their own signature appended.`, 1, {
            forwarded: sent.length,
        });
    }

    const certification = new Map<number, number>();
    for (const p of correct) {
        for (const m of seen.get(p)!.values()) {
            if (m.signers.length >= f + 1) certification.set(m.value, Math.max(certification.get(m.value) ?? 0, m.signers.length));
        }
    }
    const certStates = Array.from({ length: n }, (_, i): EntityState => (i === 0 ? (senderFaulty ? "error" : "sorted") : "visited"));
    yield emit(f + 1, certStates, [], `After ${f + 1} round(s), messages with ${f + 1} signatures certify: ${[...certification.entries()].map(([v, s]) => `${v} (${s} sigs)`).join(", ") || "none"}.`, 2, {
        certification: [...certification.entries()].flat(),
    });

    const decisions = Array.from({ length: n }, () => -2);
    for (const p of correct) decisions[p] = decide([...seen.get(p)!.values()], f);
    const correctDecisions = correct.map((p) => decisions[p]);
    const agreed = new Set(correctDecisions).size === 1;
    const decided = correctDecisions[0] ?? -1;
    const decisionStates = Array.from({ length: n }, (_, i): EntityState => (i === 0 ? (senderFaulty ? "error" : "sorted") : "sorted"));
    yield emit(f + 1, decisionStates, [], `Every correct process decides ${decided === -1 ? "the default" : decided}; agreement holds: ${agreed}.`, 3, {
        decisions,
        agreed,
        decided,
    });

    yield emit(f + 1, decisionStates, [], `Done: ${agreed ? "all correct processes agree" : "disagreement"} after ${f + 1} round(s), validity ${senderFaulty ? "not promised for a faulty sender" : `holds (sender value ${senderValue})`}.`, 4, {
        decisions,
        agreed,
        decided,
    });
}

const module: AlgorithmModule = {
    id: "dolev-strong",
    name: "Dolev-Strong Broadcast",
    category: "parallel-distributed",
    complexity: { time: "O(f·n²)", space: "O(n²)" },
    defaultInput: { n: 5, f: 1, senderFaulty: false, value: 1 },
    visualType: "graph",
    run,
    education: {
        intuition:
            "Signatures make gossip unforgeable: a message is a value plus the list of processes that endorsed it. Each round everyone passes along newly seen messages and stamps their own name on them. A value that collects more than f signatures must have been endorsed by at least one correct process, and that process keeps spreading it, so nobody can end with a different value. After f+1 rounds every correct process has the same picture.",
        invariants: [
            "A signature on a message can only be added by the named process.",
            "Any message with f+1 signatures was signed by at least one correct process.",
            "All correct processes see the same certified value set after f+1 rounds.",
        ],
        correctness:
            "Agreement: if a correct process decides v, v has f+1 signatures including one correct signer, which forwards v to everyone, so all decide it. Validity: if the sender is correct, only its value is ever signed. Termination: message chains grow by one signature per round, so after f+1 rounds no new message can appear.",
        complexityRationale:
            "Each round every correct process may forward O(n) distinct messages to n-1 peers, so a round costs O(n^2) sends and f+1 rounds cost O(f·n^2). Storing the distinct signed messages per process is O(n^2) in the worst case.",
        uses: [
            "Byzantine reliable broadcast building block",
            "Authenticated agreement in permissioned blockchains",
            "Foundations for Byzantine fault-tolerant consensus",
        ],
        references: [
            "Dolev and Strong, Authenticated Algorithms for Byzantine Agreement, 1983",
            "Cachin, Kursawe, and Shoup, Random Oracles in Constant Round, 2000",
        ],
        workedExample:
            "With n = 5, f = 1 and a faulty sender that tells two processes 0 and two processes 1, round 2 spreads both signed values to everyone. Each value now has 2 signatures, and the deterministic tie-break makes every correct process pick the same one.",
    },
    pseudocode: [
        "the sender signs its value and sends it to every process",
        "in each later round, forward new messages with one more signature",
        "stop after f+1 rounds; a message with f+1 signatures certifies its value",
        "each correct process decides the certified value or the default",
        "done: agreement, validity, and termination",
    ],
};

export default module;
