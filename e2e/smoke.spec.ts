import { expect, test } from "@playwright/test";

test("loads the gallery and opens an algorithm", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".app-title")).toContainText("Algorithmic Visualization Engine");
    await page.getByRole("button", { name: "Bubble Sort", exact: true }).click();
    await expect(page.locator(".step-counter")).not.toHaveText("0 / 0");
});

test("marks the canvas busy while loading an algorithm chunk", async ({ page }) => {
    await page.goto("/");
    let resume = () => {};
    const delayed = new Promise<void>((resolve) => { resume = resolve; });
    await page.route("**/bubble-sort-*.js", async (route) => {
        await delayed;
        await route.continue();
    });
    const canvas = page.locator(".visual-container");
    const status = page.locator(".loading-status");
    try {
        await expect(canvas).toHaveAttribute("aria-busy", "false");
        await page.getByRole("button", { name: "Bubble Sort", exact: true }).click();
        await expect(canvas).toHaveAttribute("aria-busy", "true");
        await expect(status).toHaveText("Loading algorithm…");
    } finally {
        resume();
    }
    await expect(canvas).toHaveAttribute("aria-busy", "false");
    await expect(status).toBeEmpty();
    await page.keyboard.press("ArrowRight");
    await expect(status).toBeEmpty();
});

test("steps forward and backward with the keyboard", async ({ page }) => {
    await page.goto("/?algo=bubble-sort");
    const counter = page.locator(".step-counter");
    await expect(counter).toContainText("/");
    const first = await counter.textContent();
    await page.keyboard.press("ArrowRight");
    await expect(counter).not.toHaveText(first ?? "");
    await page.keyboard.press("ArrowLeft");
    await expect(counter).toHaveText(first ?? "");
});

test("restores a deep link to a specific step", async ({ page }) => {
    await page.goto("/?algo=bubble-sort&step=3");
    await expect(page.locator(".step-counter")).toHaveText(/^4 \//);
});

test("offers an X share link for the active algorithm step", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Share", exact: true }).click();
    await expect(page.getByRole("link", { name: "Share on X" })).toHaveCount(0);
    await page.getByRole("button", { name: "Bubble Sort", exact: true }).click();
    const link = page.getByRole("link", { name: "Share on X" });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    const intent = new URL((await link.getAttribute("href"))!);
    expect(intent.origin + intent.pathname).toBe("https://twitter.com/intent/tweet");
    expect(intent.searchParams.get("text")).toContain("Bubble Sort");
    const deepLink = new URL(intent.searchParams.get("url")!);
    expect(deepLink.searchParams.get("algo")).toBe("bubble-sort");
    expect(deepLink.searchParams.get("step")).toBe("0");
});

test("jumps to an algorithm from the command palette", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Control+k");
    const input = page.getByRole("combobox");
    await expect(input).toBeFocused();
    await input.fill("dijkstra");
    await page.getByRole("option", { name: /Dijkstra \(Heap\)/ }).click();
    await expect(page.locator(".info-table")).toContainText("Dijkstra (Heap)");
});

test("moves through the command palette in ten-result jumps and keeps the active row visible", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Control+k");
    const input = page.getByRole("combobox");
    const active = page.getByRole("option", { selected: true });
    await expect(input).toBeFocused();
    await input.press("PageDown");
    await expect(active).toHaveAttribute("data-index", "10");
    await input.press("End");
    await expect(active).toHaveAttribute("data-index", "49");
    await expect(active).toBeInViewport();
    await input.press("PageUp");
    await expect(active).toHaveAttribute("data-index", "39");
    await input.press("Home");
    await expect(active).toHaveAttribute("data-index", "0");
    await expect(active).toBeInViewport();
});

test("cycles through the available themes", async ({ page }) => {
    await page.goto("/");
    const html = page.locator("html");
    const before = await html.getAttribute("data-theme");
    await page.getByRole("button", { name: /Switch to .* theme/ }).click();
    await expect(html).not.toHaveAttribute("data-theme", before ?? "");
});

test("embed mode drops the app chrome", async ({ page }) => {
    await page.goto("/?algo=bubble-sort&embed=1");
    await expect(page.locator(".embed-header")).toBeVisible();
    await expect(page.locator(".app-header")).toHaveCount(0);
    await expect(page.locator(".info-area")).toHaveCount(0);
    await expect(page.locator(".visual-canvas")).toBeVisible();
});

test("opens the palette in an input without triggering playback", async ({ page }) => {
    await page.goto("/?algo=bubble-sort");
    await page.getByRole("button", { name: "Input" }).click();
    const textarea = page.locator(".input-form textarea").first();
    if (await textarea.count()) {
        await textarea.focus();
    }
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("dialog", { name: "Search algorithms" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Search algorithms" })).toHaveCount(0);
});

// Each layout engine should actually paint something: more than one distinct
// sampled color means the canvas is not just the background.
for (const id of ["bubble-sort", "bfs", "dsu", "knapsack-01"]) {
    test(`paints the canvas for ${id}`, async ({ page }) => {
        await page.goto(`/?algo=${id}`);
        await expect(page.locator(".visual-canvas")).toBeVisible();
        const colors = await page.evaluate(() => {
            const canvas = document.querySelector<HTMLCanvasElement>(".visual-canvas");
            const ctx = canvas?.getContext("2d");
            if (!canvas || !ctx) {
                return 0;
            }
            const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
            const seen = new Set<string>();
            for (let i = 0; i < data.length; i += 4 * 13) {
                seen.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
            }
            return seen.size;
        });
        expect(colors).toBeGreaterThan(1);
    });
}

test("the sidebar Docs link points at the documentation site", async ({ page }) => {
    await page.goto("/");
    const docs = page.locator(".sidebar-footer").getByRole("link", { name: "Docs", exact: true });
    await expect(docs).toHaveAttribute(
        "href",
        "https://richie-rich90454.github.io/algorithm-visualizing/docs/",
    );
});
