import { expect, test } from "@playwright/test";

test("prints the visualization and caption without the app controls", async ({ page }) => {
    await page.goto("./?algo=bubble-sort");
    await expect(page.locator(".step-counter")).toHaveText(/^1 \/ [1-9]\d*$/);
    const chrome = [".app-header", ".sidebar-wrap", ".info-area", ".controls-bar"];
    for (const selector of chrome) {
        await expect(page.locator(selector)).toBeVisible();
    }

    await page.emulateMedia({ media: "print" });

    for (const selector of chrome) {
        await expect(page.locator(selector)).toBeHidden();
    }
    await expect(page.locator(".visual-canvas")).toBeVisible();
    const caption = page.locator(".description-bar");
    await expect(caption).toBeVisible();
    await expect(caption).toContainText("Initial array");
});
