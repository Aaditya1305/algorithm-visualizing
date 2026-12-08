import { describe, expect, it } from "vitest";
import { applyArrayLayout } from "@/visualization/layout/ArrayLayout";
import { applyGraphLayout } from "@/visualization/layout/GraphLayout";
import { applyGridLayout } from "@/visualization/layout/GridLayout";
import { applyPointLayout } from "@/visualization/layout/PointLayout";
import { applyTextLayout } from "@/visualization/layout/TextLayout";
import { applyTreeLayout } from "@/visualization/layout/TreeLayout";
import type { LayoutType, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const WIDTH = 800;
const HEIGHT = 600;

/** A drawable with sensible defaults, overridable per case. */
function entity(id: string, overrides: Partial<VisualEntity> = {}): VisualEntity {
    return {
        id,
        type: "node",
        label: id,
        value: 1,
        state: "idle",
        x: 0,
        y: 0,
        width: 10,
        height: 10,
        metadata: {},
        ...overrides,
    };
}

/** A frame with no algorithm attached. */
function frame(
    layout: LayoutType,
    entities: VisualEntity[],
    edges: VisualEdge[] = [],
): VisualFrame {
    return { stepNumber: 0, entities, edges, description: "", layout, meta: {} };
}

/** Every positioned entity must have finite geometry. */
function expectFiniteGeometry(target: VisualFrame): void {
    for (const item of target.entities) {
        expect(Number.isFinite(item.x), `${item.id}.x`).toBe(true);
        expect(Number.isFinite(item.y), `${item.id}.y`).toBe(true);
        expect(Number.isFinite(item.width), `${item.id}.width`).toBe(true);
        expect(Number.isFinite(item.height), `${item.id}.height`).toBe(true);
    }
}

/** Nothing should be painted far outside the container. */
function expectInsideContainer(target: VisualFrame, width = WIDTH, height = HEIGHT): void {
    for (const item of target.entities) {
        expect(item.x, `${item.id}.x`).toBeGreaterThanOrEqual(-1);
        expect(item.y, `${item.id}.y`).toBeGreaterThanOrEqual(-1);
        expect(item.x, `${item.id}.x`).toBeLessThanOrEqual(width + 1);
        expect(item.y, `${item.id}.y`).toBeLessThanOrEqual(height + 1);
    }
}

const bar = (id: string, value: number): VisualEntity =>
    entity(id, { type: "bar", value, label: String(value) });

describe("layout engines", () => {
    it("array: lays bars left to right, within bounds", () => {
        const target = frame("array", [bar("a", 3), bar("b", 1), bar("c", 4), bar("d", 2)]);
        applyArrayLayout(target, WIDTH, HEIGHT);
        expectFiniteGeometry(target);
        expectInsideContainer(target);
        const xs = target.entities.map((item) => item.x);
        expect([...xs].sort((a, b) => a - b)).toEqual(xs);
        expect(target.entities.every((item) => item.height > 0)).toBe(true);
    });

    it("grid: places cells at distinct row/column positions", () => {
        const target = frame("grid", [
            entity("0,0", { type: "cell", metadata: { row: 0, col: 0 } }),
            entity("0,1", { type: "cell", metadata: { row: 0, col: 1 } }),
            entity("1,0", { type: "cell", metadata: { row: 1, col: 0 } }),
            entity("1,1", { type: "cell", metadata: { row: 1, col: 1 } }),
        ]);
        applyGridLayout(target, WIDTH, HEIGHT);
        expectFiniteGeometry(target);
        expectInsideContainer(target);
        const positions = new Set(target.entities.map((item) => `${item.x},${item.y}`));
        expect(positions.size).toBe(4);
        const [topLeft, , bottomLeft] = target.entities;
        expect(bottomLeft!.y).toBeGreaterThan(topLeft!.y);
    });

    it("matrix: reuses the grid layout for tabular frames", () => {
        const target = frame("matrix", [
            entity("0,0", { type: "cell", metadata: { row: 0, col: 0 } }),
            entity("2,3", { type: "cell", metadata: { row: 2, col: 3 } }),
        ]);
        applyGridLayout(target, WIDTH, HEIGHT);
        expectFiniteGeometry(target);
        expectInsideContainer(target);
    });

    it("tree: positions a parent above its children", () => {
        const target = frame("tree", [
            entity("r0", { metadata: {} }),
            entity("left", { metadata: { parentId: "r0" } }),
            entity("right", { metadata: { parentId: "r0" } }),
        ]);
        applyTreeLayout(target, WIDTH, HEIGHT);
        expectFiniteGeometry(target);
        expectInsideContainer(target);
        const byId = new Map(target.entities.map((item) => [item.id, item]));
        expect(byId.get("left")!.y).toBeGreaterThan(byId.get("r0")!.y);
        expect(byId.get("right")!.y).toBeGreaterThan(byId.get("r0")!.y);
        expect(byId.get("left")!.x).not.toBe(byId.get("right")!.x);
    });

    it("graph: keeps connected nodes inside the canvas", () => {
        const target = frame(
            "graph",
            [entity("a"), entity("b"), entity("c"), entity("d")],
            [
                { id: "e1", sourceId: "a", targetId: "b", label: "", state: "idle", directed: false },
                { id: "e2", sourceId: "b", targetId: "c", label: "", state: "idle", directed: true },
                { id: "e3", sourceId: "c", targetId: "d", label: "", state: "idle", directed: false },
            ],
        );
        applyGraphLayout(target, WIDTH, HEIGHT);
        expectFiniteGeometry(target);
        expectInsideContainer(target);
        const positions = new Set(target.entities.map((item) => `${item.x},${item.y}`));
        expect(positions.size).toBeGreaterThan(1);
    });

    it("text: lays characters in a readable row", () => {
        const target = frame(
            "text",
            ["a", "b", "c", "d"].map((char, index) =>
                entity(`c${index}`, { type: "character", label: char }),
            ),
        );
        applyTextLayout(target, WIDTH, HEIGHT);
        expectFiniteGeometry(target);
        expectInsideContainer(target);
        const xs = target.entities.map((item) => item.x);
        expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    });

    it("point: scales a point cloud into the canvas", () => {
        const target = frame(
            "point",
            [
                entity("p1", { x: 0, y: 0 }),
                entity("p2", { x: 10, y: 40 }),
                entity("p3", { x: -20, y: 5 }),
                entity("p4", { x: 3, y: -8 }),
            ],
        );
        applyPointLayout(target, WIDTH, HEIGHT);
        expectFiniteGeometry(target);
        expectInsideContainer(target);
    });

    it.each([
        ["array", applyArrayLayout],
        ["grid", applyGridLayout],
        ["matrix", applyGridLayout],
        ["tree", applyTreeLayout],
        ["graph", applyGraphLayout],
        ["text", applyTextLayout],
        ["point", applyPointLayout],
    ] as const)("%s: tolerates an empty frame", (layout, apply) => {
        const target = frame(layout, []);
        expect(() => apply(target, WIDTH, HEIGHT)).not.toThrow();
        expect(target.entities).toHaveLength(0);
    });
});
