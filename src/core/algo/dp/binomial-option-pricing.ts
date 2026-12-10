/**
 * binomial-option-pricing.ts - European Call by the Cox-Ross-Rubinstein Tree.
 *
 * A stock price moves up or down each of N trading periods in a recombining
 * lattice. The risk-neutral probability makes every traded asset earn the
 * risk-free rate in expectation, so a derivative is priced by working backward
 * from its payoff at maturity and discounting the expected continuation value.
 *
 * Time O(N^2), space O(N^2) for the full lattice shown here.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    spot?: number;
    strike?: number;
    rate?: number;
    volatility?: number;
    maturity?: number;
    steps?: number;
}

interface Lattice {
    stock: number[][];
    option: number[][];
    filled: boolean[][];
    valued: boolean[][];
}

function buildCells(lattice: Lattice, active: [number, number] | null): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < lattice.stock.length; row += 1) {
        for (let col = 0; col < lattice.stock.length; col += 1) {
            const valid = col <= row;
            const stock = lattice.stock[row]?.[col];
            const option = lattice.option[row]?.[col];
            const filled = lattice.filled[row]?.[col] ?? false;
            const valued = lattice.valued[row]?.[col] ?? false;
            const isActive = active !== null && active[0] === row && active[1] === col;
            const state: EntityState = !valid
                ? "unvisited"
                : isActive
                  ? "comparing"
                  : valued
                    ? "sorted"
                    : filled
                      ? "visited"
                      : "idle";
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: valid && filled ? `${stock?.toFixed(1)}|${valued ? option?.toFixed(2) : "-"}` : "-",
                value: valid && valued ? (option ?? 0) : valid && filled ? (stock ?? 0) : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, valid },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const spot = Number.isFinite(task.spot) ? Math.max(1, Number(task.spot)) : 100;
    const strike = Number.isFinite(task.strike) ? Math.max(1, Number(task.strike)) : 100;
    const rate = Number.isFinite(task.rate) ? Number(task.rate) : 0.05;
    const volatility = Number.isFinite(task.volatility) ? Math.max(0.01, Number(task.volatility)) : 0.2;
    const maturity = Number.isFinite(task.maturity) ? Math.max(0.1, Number(task.maturity)) : 1;
    const steps = Number.isFinite(task.steps)
        ? Math.max(1, Math.min(8, Math.floor(Number(task.steps))))
        : 4;

    const dt = maturity / steps;
    const up = Math.exp(volatility * Math.sqrt(dt));
    const down = 1 / up;
    const growth = Math.exp(rate * dt);
    const riskNeutral = (growth - down) / (up - down);
    const discount = Math.exp(-rate * dt);

    const lattice: Lattice = {
        stock: Array.from({ length: steps + 1 }, () => new Array<number>(steps + 1).fill(0)),
        option: Array.from({ length: steps + 1 }, () => new Array<number>(steps + 1).fill(0)),
        filled: Array.from({ length: steps + 1 }, () => new Array<boolean>(steps + 1).fill(false)),
        valued: Array.from({ length: steps + 1 }, () => new Array<boolean>(steps + 1).fill(false)),
    };

    let step = 0;
    const snap = (
        description: string,
        line: number,
        active: [number, number] | null,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const terminal: number[] = [];
        for (let j = 0; j <= steps; j += 1) {
            if (lattice.valued[steps]?.[j]) terminal.push(lattice.option[steps]?.[j] ?? 0);
        }
        return {
            stepNumber: step,
            entities: buildCells(lattice, active),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                steps,
                spot,
                strike,
                up,
                down,
                riskNeutral,
                rows: steps + 1,
                cols: steps + 1,
                terminal,
                optionValue: lattice.option[0]?.[0] ?? 0,
                ...extra,
            },
        };
    };

    yield snap(`Binomial lattice with ${steps} steps: spot ${spot}, strike ${strike}.`, 0, null);
    step += 1;
    yield snap(
        `Up factor ${up.toFixed(3)}, down factor ${down.toFixed(3)}, risk-neutral probability ${riskNeutral.toFixed(3)}.`,
        1,
        null,
    );
    step += 1;

    for (let level = 0; level <= steps; level += 1) {
        for (let j = 0; j <= level; j += 1) {
            const price = spot * up ** j * down ** (level - j);
            (lattice.stock[level] as number[])[j] = price;
            (lattice.filled[level] as boolean[])[j] = true;
            yield snap(
                `Stock at level ${level}, up-moves ${j}: ${spot} x ${up.toFixed(2)}^${j} x ${down.toFixed(2)}^${level - j} = ${price.toFixed(2)}.`,
                2,
                [level, j],
            );
            step += 1;
        }
    }

    for (let j = 0; j <= steps; j += 1) {
        const payoff = Math.max((lattice.stock[steps]?.[j] ?? 0) - strike, 0);
        (lattice.option[steps] as number[])[j] = payoff;
        (lattice.valued[steps] as boolean[])[j] = true;
        yield snap(
            `Maturity payoff at up-moves ${j}: max(${(lattice.stock[steps]?.[j] ?? 0).toFixed(2)} - ${strike}, 0) = ${payoff.toFixed(2)}.`,
            3,
            [steps, j],
        );
        step += 1;
    }

    for (let level = steps - 1; level >= 0; level -= 1) {
        yield snap(`Working backward through level ${level}.`, 4, null);
        step += 1;
        for (let j = 0; j <= level; j += 1) {
            const upValue = lattice.option[level + 1]?.[j + 1] ?? 0;
            const downValue = lattice.option[level + 1]?.[j] ?? 0;
            const value = discount * (riskNeutral * upValue + (1 - riskNeutral) * downValue);
            (lattice.option[level] as number[])[j] = value;
            (lattice.valued[level] as boolean[])[j] = true;
            yield snap(
                `Option at level ${level}, up-moves ${j}: discount x (${riskNeutral.toFixed(3)} x ${upValue.toFixed(2)} + ${(1 - riskNeutral).toFixed(3)} x ${downValue.toFixed(2)}) = ${value.toFixed(2)}.`,
                5,
                [level, j],
            );
            step += 1;
        }
    }

    yield snap(
        `The time-zero call value is ${(lattice.option[0]?.[0] ?? 0).toFixed(2)}.`,
        6,
        [0, 0],
        { finalValue: lattice.option[0]?.[0] ?? 0 },
    );
}

const module: AlgorithmModule = {
    id: "binomial-option-pricing",
    name: "Binomial Option Pricing (Cox-Ross-Rubinstein)",
    category: "dynamic-programming",
    complexity: { time: "O(N^2)", space: "O(N^2)" },
    defaultInput: { spot: 100, strike: 100, rate: 0.05, volatility: 0.2, maturity: 1, steps: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "allocate the N+1 by N+1 stock, option, and status lattices",
        "set up = exp(sigma sqrt(dt)), down = 1/up, and p = (exp(r dt) - down)/(up - down)",
        "for each level and each up-move count, fill stock[level][j] = spot up^j down^(level-j)",
        "at maturity set option[N][j] = max(stock[N][j] - strike, 0)",
        "for each earlier level from N-1 down to 0",
        "set option[i][j] = exp(-r dt) (p option[i+1][j+1] + (1-p) option[i+1][j])",
        "done: option[0][0] is the arbitrage-free call price",
    ],
    education: {
        intuition:
            "A stock that can move only up or down at each date creates a recombining lattice of possible prices. Choosing the risk-neutral probability makes the discounted stock a martingale, so every derivative can be priced by averaging its two future values and discounting. Working backward from the known payoff therefore propagates the price to the root.",
        invariants: [
            "Every node at level i has exactly i+1 reachable up-move counts.",
            "The risk-neutral probability p lies strictly between 0 and 1 whenever down < exp(r dt) < up.",
            "After a node is valued, option[i][j] equals the discounted risk-neutral expectation of the payoff over the subtree below it.",
        ],
        correctness:
            "Condition on the first step from a node. With probability p the price rises to the upper child and with probability 1-p it falls to the lower child. If both children already hold the discounted expected payoff of their subtrees, the parent's expectation is the weighted average discounted once more. Induction from the maturity level, where the value equals the payoff, proves every node holds the correct price; in particular the root is the time-zero value.",
        complexityRationale:
            "The lattice has 1+2+...+(N+1) = O(N^2) nodes, each requiring constant work to fill and to value, so the total is O(N^2) time. Storing both full triangular tables costs O(N^2) space, though only two rows are needed for the values.",
        uses: [
            "Pricing European and American vanilla options on a tree",
            "Teaching risk-neutral valuation before continuous-time models",
            "Valuing employee stock options and other early-exercise contracts with small modifications",
        ],
        references: [
            "Cox, Ross, and Rubinstein, Option Pricing: A Simplified Approach, Journal of Financial Economics, 1979",
            "Hull, Options, Futures, and Other Derivatives, binomial trees chapter",
        ],
        workedExample:
            "With spot 100, strike 100, rate 5 percent, volatility 20 percent, and four steps, the up factor is about 1.105 and the down factor about 0.905. The risk-neutral probability is about 0.53. At maturity the four payoffs are positive in three of the five nodes, and discounting their probability-weighted values back to the root gives a call price near 10.5.",
    },
};

export default module;
