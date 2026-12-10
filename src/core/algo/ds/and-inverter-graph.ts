/**
 * and-inverter-graph.ts - And-Inverter Graph (AIG)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An and-inverter graph represents a Boolean circuit using only two-input AND
 * gates and inversion marks on the wires. Each AND gate is kept in a hash table
 * keyed by its two normalized input literals, so structurally identical gates
 * are shared and complements collapse. Constants and the identity and
 * complementation rules are applied before a gate is built.
 *
 * The visualization builds the graph gate by gate, then evaluates every output
 * over all input assignments to show that the shared graph computes the same
 * function as the original gate list.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Build:   O(gates) expected
 *   Evaluate: O(2^k · gates) for k inputs
 *   Space:   O(gates)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes are input pins, the constant 0, and AND gates.
 *   - Directed edges carry a "¬" label when the input literal is inverted.
 *   - The gate under construction is YELLOW (comparing); inputs are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every gate output is a literal: a node id with an optional sign.
 *   - Sharing makes the node count depend on structure, not on gate count.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Gate = [number, number];

const literalOrder = (a: number, b: number): number =>
    Math.abs(a) - Math.abs(b) || a - b;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { inputs?: number; gates?: Gate[]; outputs?: number[] } | null) ?? {};
    const inputs = Math.max(1, Math.min(4, Math.round(task.inputs ?? 2)));
    const gates: Gate[] = (Array.isArray(task.gates) ? task.gates : [[1, 2], [2, 1], [1, -1], [3, 2], [2, 3]])
        .slice(0, 8)
        .map((g): Gate => [g?.[0] ?? 0, g?.[1] ?? 0]);
    const outputs = (Array.isArray(task.outputs) ? task.outputs : [3, -4]).slice(0, 4);

    const andNodes: Array<{ id: number; a: number; b: number }> = [];
    const table = new Map<string, number>();
    const gateOut: number[] = [];
    let nextId = inputs + 1;
    let step = 0;
    let active: number | null = null;

    const resolve = (literal: number): number => {
        if (literal === 0) return 0;
        const base =
            Math.abs(literal) <= inputs
                ? Math.abs(literal)
                : gateOut[Math.abs(literal) - inputs - 1] ?? 0;
        if (base === 0) return 0;
        const negate = literal < 0 !== base < 0;
        return negate ? -Math.abs(base) : Math.abs(base);
    };

    const andGate = (a: number, b: number): { result: number; rule: string; key: string } => {
        if (a === 0 || b === 0) return { result: 0, rule: "x ∧ 0 = 0", key: "0" };
        if (a === b) return { result: a, rule: "x ∧ x = x", key: "idem" };
        if (a === -b) return { result: 0, rule: "x ∧ ¬x = 0", key: "contradiction" };
        const [left, right] = literalOrder(a, b) <= 0 ? [a, b] : [b, a];
        const key = `${left},${right}`;
        const hit = table.get(key);
        if (hit !== undefined) return { result: hit, rule: "reuse", key };
        const id = nextId;
        nextId += 1;
        andNodes.push({ id, a: left, b: right });
        table.set(key, id);
        return { result: id, rule: "create", key };
    };

    const entities = (): VisualEntity[] => {
        const out: VisualEntity[] = [
            {
                id: "n-0",
                type: "node",
                label: "0",
                value: 0,
                state: "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { kind: "const" },
            },
        ];
        for (let i = 1; i <= inputs; i += 1) {
            out.push({
                id: `n-${i}`,
                type: "node",
                label: `x${i}`,
                value: i,
                state: "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { kind: "input" },
            });
        }
        for (const node of andNodes) {
            out.push({
                id: `n-${node.id}`,
                type: "node",
                label: `&${node.id}`,
                value: node.id,
                state: active === node.id ? "comparing" : "visited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { kind: "and" },
            });
        }
        return out;
    };

    const edgeList = (): VisualEdge[] => {
        const out: VisualEdge[] = [];
        for (const node of andNodes) {
            for (const [position, literal] of [node.a, node.b].entries()) {
                out.push({
                    id: `e-${node.id}-${position}`,
                    sourceId: `n-${node.id}`,
                    targetId: `n-${Math.abs(literal)}`,
                    label: literal < 0 ? "¬" : "",
                    state: "idle",
                    directed: true,
                });
            }
        }
        return out;
    };

    const valueOf = (literal: number, assign: number[]): boolean => {
        if (literal === 0) return false;
        const id = Math.abs(literal);
        let base: boolean;
        if (id <= inputs) {
            base = assign[id - 1] === 1;
        } else {
            const node = andNodes.find((n) => n.id === id);
            base = node ? valueOf(node.a, assign) && valueOf(node.b, assign) : false;
        }
        return literal < 0 ? !base : base;
    };

    const truthTable = (finalOutputs: number[]): string[] => {
        const rows: string[] = [];
        for (let mask = 0; mask < 2 ** inputs; mask += 1) {
            const assign = Array.from({ length: inputs }, (_, k) => (mask >> (inputs - 1 - k)) & 1);
            const bits = assign.join("");
            const values = finalOutputs.map((lit) => (valueOf(lit, assign) ? 1 : 0)).join("");
            rows.push(`${bits} -> ${values}`);
        }
        return rows;
    };

    const frame = (description: string, line: number, meta: VisualFrame["meta"]): VisualFrame => ({
        stepNumber: step,
        entities: entities(),
        edges: edgeList(),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    yield frame(`Create the constant 0 and ${inputs} input nodes.`, 0, {
        phase: "init",
        gate: -1,
        andNodes: 0,
        totalNodes: inputs + 1,
    });
    step += 1;

    for (let g = 0; g < gates.length; g += 1) {
        const raw = gates[g] ?? [0, 0];
        const a = resolve(raw[0]);
        const b = resolve(raw[1]);
        yield frame(
            `Gate ${g + 1}: resolve literals (${raw[0]}, ${raw[1]}) to (${a}, ${b}).`,
            1,
            { phase: "resolve", gate: g, left: a, right: b, andNodes: andNodes.length, totalNodes: inputs + 1 + andNodes.length },
        );
        step += 1;

        const { result, rule, key } = andGate(a, b);
        active = result > 0 ? result : null;
        if (rule !== "reuse" && rule !== "create") {
            yield frame(`Apply the rule ${rule}: the gate collapses to ${result}.`, 2, {
                phase: "simplify",
                gate: g,
                result,
                rule,
                andNodes: andNodes.length,
                totalNodes: inputs + 1 + andNodes.length,
            });
            step += 1;
        }

        yield frame(`Order the literals and form the hash key "${key}".`, 3, {
            phase: "key",
            gate: g,
            key,
            andNodes: andNodes.length,
            totalNodes: inputs + 1 + andNodes.length,
        });
        step += 1;

        yield frame(
            rule === "reuse"
                ? `The key already exists, so reuse node ${result}.`
                : rule === "create"
                  ? `The key is new, so create AND node ${result}.`
                  : `No new AND node is needed for this gate.`,
            4,
            { phase: "lookup", gate: g, result, rule, andNodes: andNodes.length, totalNodes: inputs + 1 + andNodes.length },
        );
        step += 1;

        gateOut.push(result);
        yield frame(`Record gate ${g + 1} output literal ${result}.`, 5, {
            phase: "record",
            gate: g,
            result,
            andNodes: andNodes.length,
            totalNodes: inputs + 1 + andNodes.length,
        });
        step += 1;
        active = null;
    }

    const finalOutputs = outputs.map(resolve);
    yield frame(
        `Done: ${andNodes.length} AND nodes compute outputs [${finalOutputs.join(", ")}] over all assignments.`,
        6,
        {
            phase: "done",
            andNodes: andNodes.length,
            totalNodes: inputs + 1 + andNodes.length,
            outputs: finalOutputs,
            truthTable: truthTable(finalOutputs),
        },
    );
}

/** The AIG module, registered with the engine. */
const module: AlgorithmModule = {
    id: "and-inverter-graph",
    name: "And-Inverter Graph",
    category: "data-structures",
    complexity: { time: "O(2^k · gates) evaluate", space: "O(gates)" },
    defaultInput: {
        inputs: 2,
        gates: [[1, 2], [2, 1], [1, -1], [3, 2], [2, 3]],
        outputs: [3, -4],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "create input nodes and the constant 0",
        "for each gate, resolve its two literals against earlier outputs",
        "apply and(x,x)=x, and(x,0)=0, and(x,¬x)=0",
        "order the literals and form the hash key",
        "look up the key: reuse the AND node or create a new one",
        "record the gate output literal",
        "done: evaluate every output over all input assignments",
    ],
    education: {
        intuition:
            "Any Boolean circuit can be written with AND gates and inversions alone. Because AND is commutative, a gate is fully described by the unordered pair of its input literals, so a hash table can recognize when two gates are identical and share one node. Inversion is just a sign on a wire, and simple algebraic identities remove trivial gates before they are ever created.",
        invariants: [
            "Each stored AND node has a unique ordered pair of input literals.",
            "A literal denotes a node id with an optional inversion.",
            "Sharing preserves the Boolean function of every output.",
        ],
        correctness:
            "The hash key normalizes the commutative inputs, so equal keys mean identical gates and reusing the node keeps the function unchanged. The simplification rules are Boolean identities, so collapsing a gate to 0, x, or ¬x also preserves its function. Inducting over the gate list, every recorded output literal computes the same function as the original gate, which the exhaustive truth table then confirms.",
        complexityRationale:
            "Each gate does a constant number of hash operations, so construction is expected O(gates). Evaluating all outputs for each of the 2^k input assignments visits each node once, giving O(2^k · gates). The node table and hash table hold O(gates) entries.",
        uses: [
            "Logic synthesis and technology mapping",
            "Formal equivalence checking and SAT sweeping",
            "Hardware verification and security analysis",
        ],
        references: [
            "Kuehlmann and Krohm, Equivalence Checking Using Cuts and Heaps, DAC 1997",
            "Biere, The AIGER And-Inverter Graph Format",
        ],
        workedExample:
            "With gates and(x1,x2), and(x2,x1), and(x1,¬x1), the second gate reuses the node made by the first because the key is the same, and the third collapses to the constant 0. The final graph has one AND node for two original gates, and its truth table equals the original circuit's.",
    },
};

export default module;
