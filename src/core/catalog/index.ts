/**
 * catalog/index.ts - GENERATED. Do not edit by hand.
 *
 * The app-facing view of the catalog, split by category. Importing this
 * file costs one entry per category, not one per algorithm: a category's
 * metadata and code loaders arrive only when that category is opened.
 * Regenerate with: bun scripts/gen-manifest.ts
 */

import type { AlgorithmCategory, AlgorithmModule } from "@/types";
import type { AlgorithmMeta } from "../manifest";

/** One algorithm as the app sees it: metadata plus a lazy code loader. */
export interface CatalogEntry extends AlgorithmMeta {
    load: () => Promise<{ default: AlgorithmModule }>;
}

/** A lazily loaded slice of the catalog. */
export interface CategoryShard {
    id: AlgorithmCategory;
    count: number;
    load: () => Promise<{ ENTRIES: CatalogEntry[] }>;
}

/** Every category, in sidebar order, with its size and loader. */
export const CATEGORY_INDEX: CategoryShard[] = [
    {
        id: "sorting" as const,
        count: 144,
        load: () => import("./sorting"),
    },
    {
        id: "searching" as const,
        count: 107,
        load: () => import("./searching"),
    },
    {
        id: "graph" as const,
        count: 191,
        load: () => import("./graph"),
    },
    {
        id: "shortest-path" as const,
        count: 80,
        load: () => import("./shortest-path"),
    },
    {
        id: "mst" as const,
        count: 46,
        load: () => import("./mst"),
    },
    {
        id: "flow" as const,
        count: 74,
        load: () => import("./flow"),
    },
    {
        id: "tree" as const,
        count: 76,
        load: () => import("./tree"),
    },
    {
        id: "string" as const,
        count: 154,
        load: () => import("./string"),
    },
    {
        id: "math" as const,
        count: 243,
        load: () => import("./math"),
    },
    {
        id: "dynamic-programming" as const,
        count: 138,
        load: () => import("./dynamic-programming"),
    },
    {
        id: "game" as const,
        count: 115,
        load: () => import("./game"),
    },
    {
        id: "geometry" as const,
        count: 157,
        load: () => import("./geometry"),
    },
    {
        id: "data-structures" as const,
        count: 277,
        load: () => import("./data-structures"),
    },
    {
        id: "ml-ai" as const,
        count: 402,
        load: () => import("./ml-ai"),
    },
    {
        id: "cryptography-security" as const,
        count: 248,
        load: () => import("./cryptography-security"),
    },
    {
        id: "parallel-distributed" as const,
        count: 185,
        load: () => import("./parallel-distributed"),
    },
    {
        id: "numerical-optimization" as const,
        count: 179,
        load: () => import("./numerical-optimization"),
    },
    {
        id: "quantum" as const,
        count: 151,
        load: () => import("./quantum"),
    },
    {
        id: "statistics-probability" as const,
        count: 280,
        load: () => import("./statistics-probability"),
    },
    {
        id: "production-systems" as const,
        count: 195,
        load: () => import("./production-systems"),
    },
];
