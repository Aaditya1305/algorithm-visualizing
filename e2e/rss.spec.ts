import { expect, test } from "@playwright/test";
import { renderRssFeed } from "../scripts/content/rss.ts";

test("parses RSS and round-trips the article and learning-path text", async ({ page }) => {
    const base = "https://example.test/docs/";
    const items = [
        {
            title: `Graphs & trees: "A" < "B"`,
            link: `${base}blog/graphs/?a=1&b=2`,
            description: "Compare x > 1 and the student's answer.",
            date: "2026-12-08",
        },
        {
            title: "Sorts & searches",
            link: `${base}learn/sorting/`,
            description: "<first> and <last> are text.",
            date: "2026-12-08",
        },
    ];
    const feed = renderRssFeed("Algorithms & more", base, items);
    const parsed = await page.evaluate((xml) => {
        const document = new DOMParser().parseFromString(xml, "application/xml");
        return {
            errors: document.querySelectorAll("parsererror").length,
            channelTitle: document.querySelector("rss channel > title")?.textContent,
            items: [...document.querySelectorAll("rss channel > item")].map((item) => ({
                title: item.querySelector("title")?.textContent,
                link: item.querySelector("link")?.textContent,
                description: item.querySelector("description")?.textContent,
            })),
        };
    }, feed);

    expect(parsed.errors).toBe(0);
    expect(parsed.channelTitle).toBe("Algorithms & more");
    expect(parsed.items).toEqual(items.map(({ title, link, description }) => ({ title, link, description })));
});
