/**
 * check-bundle-budget.ts - Guard the initial download against regressions.
 *
 * Reads the entry HTML emitted by Vite, follows every module script and
 * modulepreload link, gzips those assets, and fails when the bytes a visitor
 * must download before the app is usable exceed the budget.
 *
 * Run with: bun scripts/check-bundle-budget.ts
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";

/** Raw and gzipped ceilings for the initial payload. */
const BUDGET_RAW = 950_000;
const BUDGET_GZIP = 240_000;

const root = path.resolve(import.meta.dir, "..");
const distDir = path.join(root, "dist");

const html = await readFile(path.join(distDir, "index.html"), "utf8");

/** Asset paths referenced by the entry document, normalized to dist-relative. */
const assets = new Set<string>();
for (const match of html.matchAll(/(?:src|href)="([^"]+\.js)"/g)) {
    const url = match[1]!;
    const marker = "assets/";
    const index = url.indexOf(marker);
    if (index !== -1) {
        assets.add(url.slice(index));
    }
}

if (assets.size === 0) {
    console.error("No JavaScript assets found in dist/index.html. Run the build first.");
    process.exit(1);
}

let totalRaw = 0;
let totalGzip = 0;
const rows: string[] = [];
for (const asset of [...assets].sort()) {
    const bytes = await readFile(path.join(distDir, asset));
    const gzip = gzipSync(bytes).length;
    totalRaw += bytes.length;
    totalGzip += gzip;
    rows.push(`  ${asset.padEnd(42)} ${(bytes.length / 1024).toFixed(1).padStart(8)} KB  ${(gzip / 1024).toFixed(1).padStart(7)} KB gz`);
}

console.log("Initial payload (entry + preloaded chunks):");
console.log(rows.join("\n"));
console.log(
    `  ${"TOTAL".padEnd(42)} ${(totalRaw / 1024).toFixed(1).padStart(8)} KB  ${(totalGzip / 1024).toFixed(1).padStart(7)} KB gz`,
);

const problems: string[] = [];
if (totalRaw > BUDGET_RAW) {
    problems.push(`raw payload ${totalRaw} B exceeds ${BUDGET_RAW} B`);
}
if (totalGzip > BUDGET_GZIP) {
    problems.push(`gzipped payload ${totalGzip} B exceeds ${BUDGET_GZIP} B`);
}

if (problems.length > 0) {
    for (const problem of problems) {
        console.error(`Bundle budget exceeded: ${problem}`);
    }
    process.exit(1);
}
console.log("Bundle budget: OK.");
