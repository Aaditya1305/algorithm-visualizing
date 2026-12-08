import { describe, expect, it } from "vitest";
import { CATEGORY_INDEX } from "@/core/catalog";
import { useCatalog } from "./useCatalog";

describe("useCatalog", () => {
    it("loads every category and exposes the registry reactively", async () => {
        const catalog = useCatalog();
        expect(catalog.categories).toBe(CATEGORY_INDEX);

        await catalog.ensureAll();
        // Loading an already loaded category is a no-op.
        await catalog.openCategory("sorting");

        expect(catalog.loadedCategories.value).toHaveLength(CATEGORY_INDEX.length);
        expect(catalog.algorithms.value.length).toBeGreaterThan(0);

        const first = catalog.algorithms.value[0]!;
        expect(catalog.byId.value.get(first.id)?.name).toBe(first.name);
        expect(catalog.byId.value.get("definitely-not-an-algorithm")).toBeUndefined();
        expect(catalog.version.value).toBeGreaterThan(0);
    });
});
