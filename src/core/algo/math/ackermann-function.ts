import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function C(
    r: number,
    c: number,
    label: string,
    value: number,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id: `cell-${r}-${c}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: r, col: c },
    };
}

type Task = { kind: "call"; m: number; n: number } | { kind: "outer"; m: number } | { kind: "nZero"; m: number };

/**
 * ackermann-function – the Ackermann-Peter function A(m, n) with memoization.
 * A(0,n)=n+1, A(m,0)=A(m-1,1), A(m,n)=A(m-1,A(m,n-1)). Time is not elementary.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { m?: number; n?: number } | null) ?? {};
    const m0 = Math.max(0, Math.min(3, typeof t.m === "number" ? Math.trunc(t.m) : 2));
    const n0 = Math.max(0, Math.min(4, typeof t.n === "number" ? Math.trunc(t.n) : 3));

    const memo = new Map<string, number>();
    const values: number[] = [];
    const tasks: Task[] = [{ kind: "call", m: m0, n: n0 }];
    let step = 0;
    let calls = 0;

    const snapshot = (
        line: number,
        description: string,
        current: { m: number; n: number },
        state: EntityState,
        value: number,
    ): VisualFrame => {
        const entries = [...memo.entries()].sort((a, b) => a[0].localeCompare(b[0]));
        const entities: VisualEntity[] = [
            C(0, 0, `A(${current.m}, ${current.n})`, value, state),
            ...entries.map(([key, entry], index) => C(1, index, `${key} = ${entry}`, entry)),
        ];
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { value, calls, memoSize: memo.size },
        };
    };

    while (tasks.length > 0) {
        const task = tasks.pop() as Task;

        if (task.kind === "nZero") {
            const value = values.pop() ?? 0;
            memo.set(`${task.m},0`, value);
            values.push(value);
            continue;
        }
        if (task.kind === "outer") {
            const inner = values.pop() ?? 0;
            tasks.push({ kind: "call", m: task.m - 1, n: inner });
            continue;
        }

        const { m, n } = task;
        calls += 1;
        const key = `${m},${n}`;

        if (memo.has(key)) {
            const value = memo.get(key) as number;
            values.push(value);
            yield snapshot(3, `A(${m}, ${n}) is already memoized as ${value}.`, { m, n }, "sorted", value);
            step += 1;
            continue;
        }

        if (m === 0) {
            const value = n + 1;
            memo.set(key, value);
            values.push(value);
            yield snapshot(0, `Base case A(0, ${n}) = ${value}.`, { m, n }, "comparing", value);
            step += 1;
        } else if (n === 0) {
            tasks.push({ kind: "nZero", m });
            tasks.push({ kind: "call", m: m - 1, n: 1 });
            yield snapshot(1, `A(${m}, 0) reduces to A(${m - 1}, 1).`, { m, n }, "comparing", -1);
            step += 1;
        } else {
            tasks.push({ kind: "outer", m });
            tasks.push({ kind: "call", m, n: n - 1 });
            yield snapshot(2, `A(${m}, ${n}) needs A(${m}, ${n - 1}) before A(${m - 1}, ...).`, { m, n }, "comparing", -1);
            step += 1;
        }
    }

    const result = values.pop() ?? 0;
    const final = snapshot(4, `Done: A(${m0}, ${n0}) = ${result}.`, { m: m0, n: n0 }, "sorted", result);
    final.meta.value = result;
    yield final;
}

const module: AlgorithmModule = {

    education: {
        "intuition": "The Ackermann function is a tiny recursive definition that grows faster than any primitive recursive function. A(0, n) is just n + 1, a zero second argument rewrites to A(m - 1, 1), and otherwise the first argument drops while the second becomes a recursive call. The visualization evaluates the calls with an explicit stack and caches every completed pair.",
        "invariants": [
            "The value stack holds exactly the results of the completed tasks still needed by pending tasks.",
            "Every memo entry is the exact value of a fully evaluated A(m, n) pair.",
            "Tasks are popped in the order a recursive evaluator would return from them."
        ],
        "correctness": "The explicit stack mirrors the recursive definition: a call task either hits a base case, is replaced by the tasks its equation requires, or is served from the memo. Because the memo only stores values after their calls finish, a memo hit returns the same value the recursive call would. When the initial task finishes, the single remaining value is exactly A(m0, n0).",
        "complexityRationale": "The number of calls is not bounded by any elementary function of m and n because the value grows as a tower of powers. Memoization removes repeated pairs but not the inherent growth, so only small arguments finish quickly.",
        "uses": [
            "Benchmarking the cost of deep recursion and call overhead",
            "Demonstrating non-primitive-recursive total functions",
            "Teaching memoization and explicit-stack evaluation"
        ],
        "references": [
            "Ackermann, Zum Hilbertschen Aufbau der reellen Zahlen, 1928",
            "Peter, Recursive Functions, 1967"
        ],
        "workedExample": "A(2, 3) = A(1, A(2, 2)) = ... = 9. The call A(1, 1) appears more than once during the evaluation, so the memo returns 3 without recomputing it."
    },
    id: "ackermann-function",
    name: "Ackermann Function",
    category: "math",
    complexity: { time: "non-elementary", space: "O(calls)" },
    defaultInput: { m: 2, n: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "if m is 0, return n + 1",
        "if n is 0, return A(m - 1, 1)",
        "otherwise return A(m - 1, A(m, n - 1))",
        "reuse a memoized value when the pair was seen",
        "done: return the computed value",
    ],
};
export default module;
