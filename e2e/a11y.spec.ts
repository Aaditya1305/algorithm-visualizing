import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/** Anything axe rates serious or critical must be fixed, not waived. */
async function seriousViolations(page: import("@playwright/test").Page) {
    const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
    return results.violations
        .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
        .map(
            (violation) =>
                `${violation.id}: ${violation.help} (${violation.nodes.length}) -> ${violation.nodes
                    .map((node) => node.target.join(" "))
                    .join(", ")}`,
        );
}

test("the gallery has no serious accessibility violations", async ({ page }) => {
    await page.goto("/");
    expect(await seriousViolations(page)).toEqual([]);
});

test("the visualizer has no serious accessibility violations", async ({ page }) => {
    await page.goto("/?algo=bubble-sort");
    expect(await seriousViolations(page)).toEqual([]);
});

test("the command palette has no serious accessibility violations", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Control+k");
    expect(await seriousViolations(page)).toEqual([]);
});

test("the high-contrast theme has no serious accessibility violations", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => localStorage.setItem("algoviz-theme", "contrast"));
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "contrast");
    expect(await seriousViolations(page)).toEqual([]);
});

test("the high-contrast visualizer has no serious accessibility violations", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("algoviz-theme", "contrast"));
    await page.goto("./?algo=bubble-sort");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "contrast");
    await expect(page.locator(".step-counter")).toHaveText(/^1 \/ [1-9]\d*$/);
    expect(await seriousViolations(page)).toEqual([]);
});

test("compare mode with two loaded algorithms has no serious accessibility violations", async ({
    page,
}) => {
    await page.goto("./?algo=bubble-sort");
    await expect(page.locator(".step-counter")).toHaveText(/^1 \/ [1-9]\d*$/);
    await page.getByRole("button", { name: "Compare", exact: true }).click();
    await page.getByLabel("Second algorithm").selectOption({ label: "Insertion Sort" });
    await expect(page.getByRole("heading", { name: "B: Insertion Sort" })).toBeVisible();
    await expect(page.locator(".visual-canvas")).toHaveCount(2);

    expect(await seriousViolations(page)).toEqual([]);
});
