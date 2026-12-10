import type { AlgorithmMeta } from "@/core/manifest";
import type { AlgorithmCategory } from "@/types";

export function groupMatchingAlgorithms(
    algorithms: readonly AlgorithmMeta[],
    query: string,
): Map<AlgorithmCategory, AlgorithmMeta[]> {
    const normalized = query.trim().toLowerCase();
    const buckets = new Map<AlgorithmCategory, AlgorithmMeta[]>();
    for (const meta of algorithms) {
        if (normalized && !meta.name.toLowerCase().includes(normalized) &&
            !meta.id.toLowerCase().includes(normalized)) {
            continue;
        }
        const bucket = buckets.get(meta.category) ?? [];
        bucket.push(meta);
        buckets.set(meta.category, bucket);
    }
    return buckets;
}
