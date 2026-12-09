/**
 * onion-routing.ts - Layered Onion Routing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A sender wants to reach a destination without telling any single relay both
 * who sent the message and where it goes. It chooses a path of relays, then
 * wraps the payload from the innermost relay outward. Each relay sees only one
 * layer: after decrypting with its own key it learns the next hop and a shorter
 * onion to forward. The destination peels the final layer and reads the
 * message. The toy stream here XORs each byte with a key-dependent keystream,
 * so encryption and decryption are the same operation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(r * m) for r relays and an onion of m bytes
 *   Space: O(r * m) for the stored layers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each grid row is one onion layer, outermost first.
 *   - The layer being built or peeled is highlighted.
 *   - meta records the path, the raw layers, and the delivered message.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface OnionInput {
    relays?: number[];
    destination?: number;
    message?: number[];
    keys?: number[];
}

const DEFAULT_RELAYS = [1, 2, 3];
const DEFAULT_MESSAGE = [72, 105, 33];

/** One byte of the position-dependent keystream for a relay key. */
function keystream(key: number, index: number): number {
    return (key * 31 + index * 17 + ((key * index) & 0xff)) & 0xff;
}

/** XOR the bytes with the keystream. It is its own inverse. */
function crypt(bytes: number[], key: number): number[] {
    return bytes.map((byte, index) => (byte ^ keystream(key, index)) & 0xff);
}

/** Turn rows of bytes into a padded grid of cells. */
function makeCells(rows: number[][], focus: number, done: boolean): VisualEntity[] {
    const cols = Math.max(1, ...rows.map((row) => row.length));
    const entities: VisualEntity[] = [];
    for (let r = 0; r < rows.length; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const value = rows[r]?.[c];
            const has = value !== undefined;
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label: has ? (value as number).toString(16).toUpperCase().padStart(2, "0") : "-",
                value: has ? (value as number) : -1,
                state: done ? "sorted" : r === focus ? "active" : has ? "idle" : "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, filled: has },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as OnionInput | null) ?? {};
    const relays = Array.isArray(task.relays) && task.relays.length > 0
        ? task.relays.map((r) => Math.floor(Number(r) || 0))
        : DEFAULT_RELAYS;
    const destination = Number.isFinite(task.destination) ? Math.floor(Number(task.destination)) : 0;
    const message = Array.isArray(task.message) && task.message.length > 0
        ? task.message.map((b) => b & 0xff)
        : DEFAULT_MESSAGE;
    const keys = Array.isArray(task.keys) && task.keys.length >= relays.length
        ? task.keys.map((k) => k & 0xff)
        : relays.map((relay) => (relay * 37 + 11) & 0xff);
    const path = [...relays, destination];

    const layers: number[][] = [];
    let step = 0;
    const frame = (rows: number[][], focus: number, description: string, codeLineNumber: number, extra: Record<string, number | string | boolean | number[]> = {}): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(rows, focus, false),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows: rows.length,
            cols: Math.max(1, ...rows.map((row) => row.length)),
            path: path.join(">"),
            layers: layers.map((layer) => layer.join(",")),
            delivered: "",
            ...extra,
        },
    });

    yield frame([], -1, `Choose the relay path ${path.join(" -> ")} so no relay knows both ends.`, 0);

    let body = [...message];
    let next = destination;
    yield frame([[next, ...body]], 0, `Start with the destination ${destination} and the message [${message.join(", ")}].`, 1);

    for (let i = relays.length - 1; i >= 0; i -= 1) {
        yield frame(layers.length > 0 ? layers : [[next, ...body]], -1, `Wrap a layer for relay ${relays[i]}, working from the last relay to the first.`, 2);
        const plain = [next, ...body];
        yield frame([plain, ...layers], 0, `Prepend the next hop ${next} to the payload before encrypting.`, 3);
        next = relays[i]!;
        body = crypt(plain, keys[i] ?? 0);
        layers.unshift(body);
        yield frame(layers, 0, `Encrypt the payload with the key of relay ${next}; the layer grows by one byte.`, 4);
    }

    yield frame(layers, -1, `Send the completed onion to the first relay ${relays[0]}.`, 5);

    let delivered = message;
    for (let idx = 0; idx < relays.length; idx += 1) {
        const decrypted = crypt(layers[idx] ?? [], keys[idx] ?? 0);
        const nextHop = decrypted[0] ?? destination;
        const rest = decrypted.slice(1);
        yield frame([decrypted, ...layers.slice(idx + 1)], 0, `Relay ${relays[idx]} decrypts its layer and sees next hop ${nextHop}.`, 6);
        if (nextHop === destination) {
            delivered = rest;
            yield frame([rest], 0, `The next hop is the destination, which reads the message [${rest.join(", ")}].`, 8);
            break;
        }
        yield frame([rest, ...layers.slice(idx + 1)], 0, `Forward the remaining onion to relay ${nextHop}; the sender stays hidden.`, 7);
    }

    yield frame([delivered], -1, `Delivered [${delivered.join(", ")}] after ${relays.length} relay(s) without revealing the sender.`, 9, { delivered: delivered.join(","), complete: delivered.join(",") === message.join(",") });
}

const module: AlgorithmModule = {
    id: "onion-routing",
    name: "Onion Routing",
    category: "cryptography-security",
    complexity: { time: "O(r * m)", space: "O(r * m)" },
    defaultInput: { relays: DEFAULT_RELAYS, destination: 0, message: DEFAULT_MESSAGE },
    visualType: "grid",
    run,
    pseudocode: [
        "choose a path of relays from source to destination",
        "start with the message and the destination address",
        "for each relay from the last one back to the first",
        "prepend the next hop address to the payload",
        "encrypt the payload with that relay's key",
        "send the completed onion to the first relay",
        "each relay decrypts one layer with its key",
        "read the next hop and forward the remaining onion",
        "the destination decrypts the final layer into the message",
        "done: report the delivered message",
    ],
    education: {
        intuition:
            "Wrap a letter in one envelope per relay, innermost first. Each relay can open only its own envelope; inside it finds the next address and a smaller parcel to pass along. No relay sees the whole route, and the destination sees only the message.",
        invariants: [
            "Each layer is one relay's encryption of the next address plus the inner onion.",
            "A relay learns only the previous hop it cannot see and the next hop it must forward to.",
            "The onion shrinks by exactly one layer at every relay.",
        ],
        correctness:
            "Because the XOR keystream depends only on the key and the byte position, applying it twice restores the input. Building from the innermost relay outward means the outer layer of relay i decrypts to the address of relay i+1 followed by relay i+1's layer. Induction over the relays shows each hop recovers the correct next address, and the last hop recovers the destination followed by the untouched message.",
        complexityRationale:
            "Building r layers touches at most m plus r bytes each, and peeling does the same, so the time is O(r * m). All layers are retained for display, which is O(r * m) space.",
        uses: [
            "Anonymous communication networks such as Tor",
            "Metadata-hiding message delivery",
            "Teaching layered encryption and least-privilege routing",
        ],
        references: [
            "Goldschlag, Reed, and Syverson, Onion Routing, 1999",
            "Dingledine, Mathewson, and Syverson, Tor: The Second-Generation Onion Router, 2004",
        ],
        workedExample:
            "With relays 1, 2, 3 and destination 0, the payload for 3 is [0, 72, 105, 33]. Relay 2 wraps it as [3, ...] and relay 1 wraps that as [2, ...]. Relay 1 peels to [2, ...], relay 2 to [3, ...], and relay 3 to [0, 72, 105, 33], so the destination reads the original message.",
    },
};

export default module;
