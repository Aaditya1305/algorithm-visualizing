/**
 * text-justification.ts - Fully justify words into fixed-width lines.
 *
 * Words are packed greedily into a line until the next one would overflow.
 * A full line is then stretched to the target width by spreading its spaces as
 * evenly as possible, with any leftover spaces going to the leftmost gaps. The
 * final line is left-justified instead.
 *
 *   Time:  O(total characters)
 *   Space: O(total characters) for the output lines
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(row: number, col: number, label: string, value: string, state: EntityState = "idle"): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function packedLength(words: string[]): number {
    if (words.length === 0) return 0;
    return words.reduce((total, word) => total + word.length, 0) + (words.length - 1);
}

function justify(words: string[], width: number): string {
    if (words.length === 1) return (words[0] ?? "").padEnd(width);
    const characters = words.reduce((total, word) => total + word.length, 0);
    const gaps = words.length - 1;
    const spaces = width - characters;
    // If there is not even one space per gap, keep single spaces rather than merging words.
    if (spaces < gaps) return words.join(" ");
    const base = Math.floor(spaces / gaps);
    const extra = spaces % gaps;
    let line = "";
    words.forEach((word, index) => {
        line += word;
        if (index < gaps) line += " ".repeat(Math.max(0, base + (index < extra ? 1 : 0)));
    });
    return line;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; width?: number } | null) ?? {};
    const text = task.text ?? "the quick brown fox jumps over the lazy dog";
    const width = typeof task.width === "number" && Number.isFinite(task.width)
        ? Math.max(4, Math.min(60, Math.trunc(task.width)))
        : 16;
    const words = text.split(/\s+/).filter((word) => word.length > 0);

    const lines: string[] = [];
    let current: string[] = [];
    let active = -1;
    let step = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        lines.forEach((line, row) => {
            line.split("").forEach((ch, col) => {
                entities.push(cell(row, col, ch === " " ? "·" : ch, ch, "sorted"));
            });
        });
        current.forEach((word, index) => {
            entities.push(cell(lines.length, index, word, word, index === active ? "active" : "idle"));
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { lines: lines.slice(), current: current.slice(), width, ...meta },
        };
    };

    yield frame(`Justify the text to width ${width}.`, 0);
    step += 1;

    let index = 0;
    while (index < words.length) {
        current = [words[index] ?? ""];
        active = 0;
        index += 1;
        yield frame(`Start a new line with "${current[0]}".`, 1);
        step += 1;

        while (index < words.length && packedLength(current) + 1 + (words[index]?.length ?? 0) <= width) {
            const word = words[index] ?? "";
            current.push(word);
            active = current.length - 1;
            index += 1;
            yield frame(`"${word}" still fits, so add it to the line.`, 2);
            step += 1;
        }

        active = -1;
        if (index < words.length) {
            yield frame(`The next word does not fit, so justify this line.`, 3);
            step += 1;
            const line = justify(current, width);
            lines.push(line);
            yield frame(`Append the justified line: "${line}".`, 4);
            step += 1;
        } else {
            const line = current.join(" ").padEnd(width);
            lines.push(line);
            yield frame(`The last line is left-justified and padded: "${line}".`, 5);
            step += 1;
        }
        current = [];
    }

    yield frame(`Done: produced ${lines.length} line(s).`, 6, { lineCount: lines.length });
}

const module: AlgorithmModule = {
    id: "text-justification",
    name: "Text Justification",
    category: "string",
    complexity: { time: "O(total characters)", space: "O(total characters)" },
    defaultInput: { text: "the quick brown fox jumps over the lazy dog", width: 16 },
    visualType: "grid",
    run,
    pseudocode: [
        "split the text into words and set the line width",
        "start a new line and add the first word",
        "while the next word fits within the width, add it",
        "if it does not fit, justify the current line by distributing spaces",
        "append the justified line and start a new line",
        "left-justify the final line and pad it to the width",
        "done: return all justified lines",
    ],
    education: {
        intuition:
            "Full justification keeps both edges of a paragraph straight. Greedy packing decides where each line ends, and the leftover width is shared among the gaps so the line stretches exactly to the margin.",
        invariants: [
            "Words appear in the output in their original order and are never split.",
            "Each completed non-final line is exactly the target width whenever more than one word fits.",
            "Within a stretched line, any two gaps differ in length by at most one space.",
        ],
        correctness:
            "The inner loop stops at the first word that would overflow, so the line is maximal for a greedy choice. Distributing the leftover spaces by quotient and remainder fills the width exactly and keeps gaps balanced. Concatenating the lines preserves every input word once, and the final line is padded instead of stretched.",
        complexityRationale:
            "Each word is read once and each character is written once into a line, so the total work is proportional to the input size. The output lines together hold the same characters plus padding.",
        uses: [
            "Typesetting and word processors",
            "Rendering fixed-width terminal output",
            "Formatting report columns and code comments",
        ],
        references: [
            "Knuth and Plass, Breaking Paragraphs into Lines, Software: Practice and Experience, 1981",
            "CLRS-style greedy interval packing exercises",
        ],
        workedExample:
            "With width 16, the words \"the quick brown\" measure 15 characters, so \"fox\" would overflow. The line has 13 characters and two gaps, leaving three spaces: one gap gets two spaces and the other one, giving \"the  quick brown\" at exactly 16 columns.",
    },
};

export default module;
