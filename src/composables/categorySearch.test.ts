import { expect, it } from "vitest";
import { ensureCatalog, getAllAlgorithms } from "@/core";
import { groupMatchingAlgorithms } from "./categorySearch";

it("filters the full catalog within the interactive search budget", async () => {
    await ensureCatalog();
    const manifest = getAllAlgorithms();
    expect(manifest.length).toBeGreaterThanOrEqual(3000);

    const cases = [
        { query: "a", expectMatches: true },
        { query: "sort", expectMatches: true },
        { query: "no-matching-algorithm-fixture-7f30", expectMatches: false },
    ];

    for (const { query, expectMatches } of cases) {
        // Prime the function and measure repeated filtering without catalog I/O.
        const matches = groupMatchingAlgorithms(manifest, query);
        expect(matches.size > 0).toBe(expectMatches);

        const averages = Array.from({ length: 7 }, () => {
            const start = performance.now();
            for (let run = 0; run < 20; run += 1) {
                groupMatchingAlgorithms(manifest, query);
            }
            return (performance.now() - start) / 20;
        }).sort((a, b) => a - b);
        const median = averages[3]!;
        process.stdout.write(`${manifest.length} algorithms, "${query}": ${median.toFixed(3)} ms per search\n`);
        // This leaves ample headroom for normal CI variance while catching slow filtering.
        expect(median).toBeLessThan(10);
    }
});
