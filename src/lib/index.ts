/**
 * index.ts – The public library surface of the engine.
 *
 * This entry is deliberately catalog-free: it exports the step engine, the
 * frame contract, the layout engines, the canvas renderers, hit testing, and
 * the HiDPI helpers, but none of the 3,000 algorithm modules or their
 * generated manifest. A consumer supplies its own `AlgorithmModule`s, so the
 * package stays small and the catalog remains an application concern.
 *
 * Built separately from the app with `bun run build:lib`.
 */

export { StepEngine } from "@/core/engine";

export type {
    AlgorithmCategory,
    AlgorithmComplexity,
    AlgorithmEducation,
    AlgorithmModule,
    EntityState,
    LayoutType,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualEntityType,
    VisualFrame,
} from "@/types";

export { applyArrayLayout } from "@/visualization/layout/ArrayLayout";
export { applyGraphLayout } from "@/visualization/layout/GraphLayout";
export { applyGridLayout } from "@/visualization/layout/GridLayout";
export { applyPointLayout } from "@/visualization/layout/PointLayout";
export { applyTextLayout } from "@/visualization/layout/TextLayout";
export { applyTreeLayout } from "@/visualization/layout/TreeLayout";

export { renderEdges } from "@/visualization/renderers/EdgeRenderer";
export { renderEntities } from "@/visualization/renderers/EntityRenderer";
export { renderLabels } from "@/visualization/renderers/LabelRenderer";
export { renderOverlay } from "@/visualization/renderers/OverlayRenderer";

export { hitTest } from "@/visualization/interaction/HitTester";
export { DPR, getLogicalCoords, scaleContext } from "@/visualization/HiDPI";

export { CATEGORY_LABELS, categoryLabel } from "@/composables/categories";
