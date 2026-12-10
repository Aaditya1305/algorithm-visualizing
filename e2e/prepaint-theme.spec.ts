import { expect, test } from "@playwright/test";

test("applies the saved theme before the app module can run", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.addInitScript(() => localStorage.setItem("algoviz-theme", "dark"));

    let releaseModule!: () => void;
    const blocked = new Promise<void>((resolve) => {
        releaseModule = resolve;
    });
    let moduleRequested = false;
    await page.route(/\/assets\/index-[^/]+\.js$/, async (route) => {
        moduleRequested = true;
        await blocked;
        await route.continue();
    });

    try {
        await page.goto("./", { waitUntil: "commit" });
        await expect.poll(() => moduleRequested).toBe(true);
        await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
        await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#0f172a");
        await expect(page.locator(".app-header")).toHaveCount(0);
    } finally {
        releaseModule();
    }

    await expect(page.locator(".app-header")).toBeVisible();
});
