/**
 * gen-og-images.ts - Generate one social card per algorithm category.
 *
 * Each card is a 1200x630 SVG (category name, algorithm count, a deterministic
 * bar motif, and the project URL) rasterized to PNG with resvg. The docs
 * generator picks them up for the per-category og:image tags.
 *
 * Run with: bun scripts/gen-og-images.ts
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { Resvg } from "@resvg/resvg-js";

import { MANIFEST } from "../src/core/manifest.ts";
import { CATEGORY_LABELS } from "../src/composables/categories.ts";
import type { AlgorithmCategory } from "../src/types/algo.ts";

const root = path.resolve(import.meta.dir, "..");
const outputDir = path.join(root, "public/media/og-categories");

/** Dark surface and accent per category, cycling a curated palette. */
const PALETTE = [
    { bg: "#0f172a", accent: "#60a5fa" },
    { bg: "#111827", accent: "#34d399" },
    { bg: "#1f1b2e", accent: "#a78bfa" },
    { bg: "#0f2027", accent: "#22d3ee" },
    { bg: "#2a160f", accent: "#fb923c" },
    { bg: "#1c1917", accent: "#f472b6" },
    { bg: "#101828", accent: "#facc15" },
    { bg: "#132a1d", accent: "#4ade80" },
    { bg: "#241026", accent: "#e879f9" },
    { bg: "#0d1b2a", accent: "#38bdf8" },
];

/** Escape the characters that are significant inside SVG text. */
function escapeXml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

/** Stable small hash so each category gets a consistent motif. */
function hash(text: string): number {
    let value = 0;
    for (let i = 0; i < text.length; i += 1) {
        value = (value * 31 + text.charCodeAt(i)) >>> 0;
    }
    return value;
}

/** @returns The full SVG source for one category card. */
function cardSvg(id: string, label: string, count: number, index: number): string {
    const { bg, accent } = PALETTE[index % PALETTE.length]!;
    const seed = hash(id);
    const bars = Array.from({ length: 9 }, (_, bar) => {
        const height = 40 + ((seed >> (bar * 3)) % 140);
        const x = 760 + bar * 42;
        return `<rect x="${x}" y="${500 - height}" width="26" height="${height}" rx="4" fill="${accent}" opacity="${0.35 + (bar % 5) * 0.12}" />`;
    }).join("");
    const title = escapeXml(label.length > 26 ? `${label.slice(0, 25)}…` : label);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <rect width="1200" height="630" fill="${bg}" />
    <rect x="0" y="0" width="10" height="630" fill="${accent}" />
    <text x="90" y="170" font-family="sans-serif" font-size="30" font-weight="600" fill="${accent}" letter-spacing="3">ALGORITHM VISUALIZATION ENGINE</text>
    <text x="90" y="330" font-family="sans-serif" font-size="86" font-weight="700" fill="#f9fafb">${title}</text>
    <text x="90" y="410" font-family="sans-serif" font-size="36" fill="#9ca3af">${count} interactive algorithms</text>
    <text x="90" y="540" font-family="sans-serif" font-size="26" fill="#6b7280">richie-rich90454.github.io/algorithm-visualizing</text>
    ${bars}
</svg>`;
}

const counts = new Map<string, number>();
for (const meta of MANIFEST) {
    counts.set(meta.category, (counts.get(meta.category) ?? 0) + 1);
}

await mkdir(outputDir, { recursive: true });
const ids = [...counts.keys()].sort();
let index = 0;
for (const id of ids) {
    const label = CATEGORY_LABELS[id as AlgorithmCategory] ?? id;
    const svg = cardSvg(id, label, counts.get(id) ?? 0, index);
    const png = new Resvg(svg, { fitTo: { mode: "width", value: 1200 } }).render().asPng();
    await writeFile(path.join(outputDir, `${id}.png`), png);
    index += 1;
}

console.log(`Generated ${ids.length} category social cards in public/media/og-categories.`);
