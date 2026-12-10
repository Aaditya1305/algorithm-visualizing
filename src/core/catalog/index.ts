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
        count: 150,
        load: () => import("./sorting"),
    },
    {
        id: "searching" as const,
        count: 115,
        load: () => import("./searching"),
    },
    {
        id: "graph" as const,
        count: 199,
        load: () => import("./graph"),
    },
    {
        id: "shortest-path" as const,
        count: 83,
        load: () => import("./shortest-path"),
    },
    {
        id: "mst" as const,
        count: 49,
        load: () => import("./mst"),
    },
    {
        id: "flow" as const,
        count: 77,
        load: () => import("./flow"),
    },
    {
        id: "tree" as const,
        count: 84,
        load: () => import("./tree"),
    },
    {
        id: "string" as const,
        count: 162,
        load: () => import("./string"),
    },
    {
        id: "math" as const,
        count: 251,
        load: () => import("./math"),
    },
    {
        id: "dynamic-programming" as const,
        count: 146,
        load: () => import("./dynamic-programming"),
    },
    {
        id: "game" as const,
        count: 116,
        load: () => import("./game"),
    },
    {
        id: "geometry" as const,
        count: 165,
        load: () => import("./geometry"),
    },
    {
        id: "data-structures" as const,
        count: 284,
        load: () => import("./data-structures"),
    },
    {
        id: "ml-ai" as const,
        count: 406,
        load: () => import("./ml-ai"),
    },
    {
        id: "cryptography-security" as const,
        count: 250,
        load: () => import("./cryptography-security"),
    },
    {
        id: "parallel-distributed" as const,
        count: 187,
        load: () => import("./parallel-distributed"),
    },
    {
        id: "numerical-optimization" as const,
        count: 181,
        load: () => import("./numerical-optimization"),
    },
    {
        id: "quantum" as const,
        count: 152,
        load: () => import("./quantum"),
    },
    {
        id: "statistics-probability" as const,
        count: 284,
        load: () => import("./statistics-probability"),
    },
    {
        id: "production-systems" as const,
        count: 197,
        load: () => import("./production-systems"),
    },
];
