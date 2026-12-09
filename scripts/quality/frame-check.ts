/**
 * frame-check.ts - Catalog-wide determinism and frame integrity checks.
 *
 * Per-module tests verify each algorithm in isolation. This harness enforces
 * the shared contract across the whole catalog at once:
 *
 *   1. Determinism - running a module twice with the same input yields the
 *      same number of frames with identical content.
 *   2. Frame shape - a known layout, unique entity ids, valid entity types and
 *      states, finite geometry, and an object-valued meta record.
 *   3. Referential integrity - every edge points at an entity in the same
 *      frame.
 *   4. Termination - a frame cap stops a generator that never ends.
 *
 * Run with: bun scripts/quality/frame-check.ts
 * Optionally scope it: bun scripts/quality/frame-check.ts --category sorting
 */

import { LOADERS, MANIFEST } from "../../src/core/manifest.ts";

/** Hard cap so a non-terminating generator fails instead of hanging. */
const FRAME_CAP = 20_000;

/** Optional category filter from --category. */
const categoryArg = process.argv.indexOf("--category");
const categoryFilter = categoryArg === -1 ? null : process.argv[categoryArg + 1] ?? null;
const targets = categoryFilter
    ? MANIFEST.filter((meta) => meta.category === categoryFilter)
    : MANIFEST;

const LAYOUTS = new Set(["array", "grid", "tree", "graph", "text", "matrix", "point"]);
const ENTITY_TYPES = new Set(["node", "edge", "cell", "bar", "character"]);
const STATES = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

interface Frame {
    stepNumber: number;
    entities: Array<{
        id: string;
        type: string;
        state: string;
        x: number;
        y: number;
        width: number;
        height: number;
    }>;
    edges: Array<{ sourceId: string; targetId: string }>;
    description: string;
    layout: string;
    meta: unknown;
}

interface Finding {
    rule: string;
    moduleId: string;
    detail: string;
}

const findings: Finding[] = [];

function report(rule: string, moduleId: string, detail: string): void {
    findings.push({ rule, moduleId, detail });
}

/** Stable JSON for comparison: object keys sorted at every level. */
function stable(value: unknown): string {
    if (Array.isArray(value)) {
        return `[${value.map(stable).join(",")}]`;
    }
    if (value && typeof value === "object") {
        const entries = Object.entries(value as Record<string, unknown>)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([key, item]) => `${JSON.stringify(key)}:${stable(item)}`);
        return `{${entries.join(",")}}`;
    }
    return JSON.stringify(value) ?? "null";
}

/** Drain a generator with a cap, returning frames and whether it hit the cap. */
function collect(module: { run: (input: unknown) => Generator<Frame, void, unknown> }, input: unknown): {
    frames: Frame[];
    truncated: boolean;
} {
    const frames: Frame[] = [];
    for (const frame of module.run(input)) {
        if (frames.length >= FRAME_CAP) {
            return { frames, truncated: true };
        }
        frames.push(frame);
    }
    return { frames, truncated: false };
}

function checkFrame(frames: Frame[], index: number, moduleId: string): void {
    const frame = frames[index]!;
    const where = `frame ${index}`;
    if (!LAYOUTS.has(frame.layout)) {
        report("invalid-layout", moduleId, `${where}: ${String(frame.layout)}`);
    }
    if (!frame.meta || typeof frame.meta !== "object" || Array.isArray(frame.meta)) {
        report("invalid-meta", moduleId, `${where}: meta must be an object`);
    }
    if (typeof frame.description !== "string" || frame.description.length === 0) {
        report("empty-description", moduleId, where);
    }
    const ids = new Set<string>();
    for (const entity of frame.entities) {
        if (ids.has(entity.id)) {
            report("duplicate-entity", moduleId, `${where}: ${entity.id}`);
        }
        ids.add(entity.id);
        if (!ENTITY_TYPES.has(entity.type)) {
            report("invalid-entity-type", moduleId, `${where}: ${entity.id} ${entity.type}`);
        }
        if (!STATES.has(entity.state)) {
            report("invalid-state", moduleId, `${where}: ${entity.id} ${entity.state}`);
        }
        for (const key of ["x", "y", "width", "height"] as const) {
            if (!Number.isFinite(entity[key])) {
                report("non-finite-geometry", moduleId, `${where}: ${entity.id}.${key}`);
            }
        }
    }
    for (const edge of frame.edges) {
        if (!ids.has(edge.sourceId) || !ids.has(edge.targetId)) {
            report(
                "dangling-edge",
                moduleId,
                `${where}: ${edge.sourceId} -> ${edge.targetId}`,
            );
        }
    }
}

for (const meta of targets) {
    const loader = LOADERS[meta.id];
    if (!loader) {
        report("missing-loader", meta.id, "no loader registered");
        continue;
    }
    try {
        const module = (await loader()).default;
        const first = collect(module, module.defaultInput);
        const second = collect(module, module.defaultInput);

        if (first.truncated) {
            report("non-terminating", meta.id, `exceeded ${FRAME_CAP} frames`);
            continue;
        }
        if (first.frames.length !== second.frames.length) {
            report(
                "non-deterministic",
                meta.id,
                `${first.frames.length} vs ${second.frames.length} frames`,
            );
        } else {
            for (let i = 0; i < first.frames.length; i += 1) {
                if (stable(first.frames[i]) !== stable(second.frames[i])) {
                    report("non-deterministic", meta.id, `frame ${i} differs between runs`);
                    break;
                }
            }
        }
        for (let i = 0; i < first.frames.length; i += 1) {
            checkFrame(first.frames, i, meta.id);
        }
    } catch (error) {
        report("threw", meta.id, error instanceof Error ? error.message : String(error));
    }
}

const byRule = new Map<string, number>();
for (const finding of findings) {
    byRule.set(finding.rule, (byRule.get(finding.rule) ?? 0) + 1);
}

console.log(`Modules checked: ${targets.length}`);
console.log(`Findings: ${findings.length}`);
for (const [rule, count] of [...byRule].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${rule}: ${count}`);
}
for (const finding of findings.slice(0, 50)) {
    console.log(`  ${finding.rule}: ${finding.moduleId}: ${finding.detail}`);
}
if (findings.length > 50) {
    console.log(`  ... ${findings.length - 50} more findings not shown`);
}
if (findings.length > 0) {
    process.exitCode = 1;
}
