/**
 * morse-code.ts - Morse code encoding through a binary tree.
 *
 * Every Morse symbol is a path from the root of a binary tree: a dot means
 * "go left" and a dash means "go right". A letter lives at the node reached by
 * its path, so encoding a letter is just climbing from its node back to the
 * root and reading each branch in reverse.
 *
 *   Time:  O(n) for n characters of the message
 *   Space: O(1) for the fixed code tree
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface MorseNode {
    letter: string;
    parent: MorseNode | null;
    side: "." | "-" | "";
    children: Map<"." | "-", MorseNode>;
}

const CODES: Record<string, string> = {
    A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....",
    I: "..", J: ".---", K: "-.-", L: ".-..", M: "--", N: "-.", O: "---", P: ".--.",
    Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-",
    Y: "-.--", Z: "--..",
    "0": "-----", "1": ".----", "2": "..---", "3": "...--", "4": "....-",
    "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----.",
};

function cell(row: number, col: number, label: string, state: EntityState = "idle", value: string = label): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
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

function buildTree(): { root: MorseNode; lookup: Map<string, MorseNode> } {
    const root: MorseNode = { letter: "", parent: null, side: "", children: new Map() };
    const lookup = new Map<string, MorseNode>();
    for (const [letter, code] of Object.entries(CODES)) {
        let node = root;
        for (const mark of code) {
            const side = mark as "." | "-";
            let child = node.children.get(side);
            if (!child) {
                child = { letter: "", parent: node, side, children: new Map() };
                node.children.set(side, child);
            }
            node = child;
        }
        node.letter = letter;
        lookup.set(letter, node);
    }
    return { root, lookup };
}

function childOf(node: MorseNode, side: "." | "-"): MorseNode | undefined {
    return node.children.get(side);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const raw = typeof task.text === "string" ? task.text : "SOS HELP";

    let step = 0;
    const { root, lookup } = buildTree();
    const letters = raw.toUpperCase().split("");
    const encoded: string[] = [];
    let currentIndex = -1;
    let currentMarks: string[] = [];
    let currentMark = -1;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        letters.forEach((letter, index) => {
            const state: EntityState = index === currentIndex ? "active" : index < currentIndex ? "sorted" : "idle";
            entities.push(cell(0, index, letter === " " ? "space" : letter, state, letter));
        });
        currentMarks.forEach((mark, index) => {
            const state: EntityState = index === currentMark ? "comparing" : index < currentMark ? "sorted" : "idle";
            entities.push(cell(1, index, mark, state));
        });
        encoded.join("").split("").forEach((symbol, index) => {
            entities.push(cell(2, index, symbol === " " ? "space" : symbol, "sorted", symbol));
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { encoded: encoded.join(""), code: currentMarks.join(""), ...meta },
        };
    };

    yield frame("Build the Morse tree: dot on the left, dash on the right.", 0, { depth: 5 });
    step += 1;

    for (let index = 0; index < letters.length; index += 1) {
        currentIndex = index;
        const letter = letters[index] ?? "";
        currentMarks = [];
        currentMark = -1;
        yield frame(`Take the next character "${letter === " " ? "space" : letter}".`, 1);
        step += 1;

        if (letter === " ") {
            encoded.push(" / ");
            yield frame("A space separates words, so append a word break.", 4);
            step += 1;
            continue;
        }

        const node = lookup.get(letter);
        if (!node) {
            yield frame(`"${letter}" has no Morse code, so skip it.`, 5);
            step += 1;
            continue;
        }
        yield frame(`Locate the node that holds "${letter}".`, 2);
        step += 1;

        const marks: string[] = [];
        let cursor: MorseNode | null = node;
        while (cursor && cursor.parent) {
            marks.push(cursor.side);
            cursor = cursor.parent;
        }
        marks.reverse();
        currentMarks = marks;

        for (let markIndex = 0; markIndex < marks.length; markIndex += 1) {
            currentMark = markIndex;
            const mark = marks[markIndex] ?? "";
            yield frame(
                `Climb branch ${markIndex + 1}: ${mark === "." ? "left is a dot" : "right is a dash"}.`,
                3,
            );
            step += 1;
        }

        encoded.push(marks.join(""), " ");
        currentMark = marks.length;
        yield frame(`Append "${marks.join("")}" and a separator.`, 4);
        step += 1;
    }

    currentIndex = letters.length;
    currentMarks = [];
    yield frame("Every character is encoded.", 5);
    step += 1;
    yield frame(`Final message: ${encoded.join("").trim() || "(empty)"}.`, 6, {
        message: encoded.join("").trim(),
        rootChildren: [childOf(root, ".")?.letter ?? "", childOf(root, "-")?.letter ?? ""],
    });
}

const module: AlgorithmModule = {
    id: "morse-code",
    name: "Morse Code",
    category: "string",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { text: "SOS HELP" },
    visualType: "grid",
    run,
    pseudocode: [
        "build a binary tree with dot on the left and dash on the right",
        "take the next character of the message",
        "locate its node in the tree",
        "climb to the root, reading a dot for a left branch and a dash for a right branch",
        "reverse the marks and append them with a separator",
        "repeat until every character is encoded",
        "join the pieces into the final message",
    ],
    education: {
        intuition:
            "Morse code is a variable-length code, so a binary tree is its natural shape: short codes such as E (one dot) sit near the root, and rarer letters sit deeper. Encoding a letter means walking from its node back up to the root and reversing the branches, while decoding walks down from the root one symbol at a time.",
        invariants: [
            "Each node is reached by exactly one sequence of dots and dashes.",
            "Climbing from a letter node to the root yields its code in reverse order.",
            "A separator is emitted after every encoded letter so codes stay unambiguous.",
        ],
        correctness:
            "The tree is built by inserting each letter along its documented path, so the unique path from the root to a letter's node equals its code. Climbing that path and reversing it therefore reproduces the code exactly, and joining the per-letter codes with separators yields the full message.",
        complexityRationale:
            "Each character is processed once and its code has bounded length, so the running time is linear in the message length. The code tree is fixed by the alphabet, so the extra space is constant aside from the output string.",
        uses: [
            "Teaching variable-length and prefix-like codes",
            "Amateur radio and emergency signaling",
            "Historical telecommunications",
        ],
        references: [
            "International Telecommunication Union, ITU-R M.1677 Morse code recommendation",
            "Cover and Thomas, Elements of Information Theory, source coding chapter",
        ],
        workedExample:
            'For "SOS" the tree paths give S = "...", O = "---", and S = "...", so the message is "... --- ...".',
    },
};

export default module;
