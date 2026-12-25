import { test, expect } from "@playwright/test";

const miniSpec = JSON.stringify({
	openapi: "3.0.3",
	info: { title: "Favorites Reorder Demo API", version: "1.0.0" },
	servers: [{ url: "http://localhost:4210/api" }],
	paths: {
		"/alpha": {
			get: {
				summary: "Get alpha",
				responses: { "200": { description: "ok" } },
			},
		},
		"/beta": {
			get: {
				summary: "Get beta",
				responses: { "200": { description: "ok" } },
			},
		},
		"/gamma": {
			get: {
				summary: "Get gamma",
				responses: { "200": { description: "ok" } },
			},
		},
	},
});

test("reorders favorites via drag-and-drop in sidebar and dashboard cards", async ({
	page,
}) => {
	await page.goto("/");
	await page.getByRole("tab", { name: "Paste" }).click();
	await page.getByLabel("OpenAPI specification (JSON or YAML)").fill(miniSpec);
	await page.getByTestId("load-paste-spec-button").click();

	// Pin three endpoints in order: /alpha, /beta, /gamma
	// Newly pinned items are prepended, so initial order is gamma, beta, alpha.
	for (const path of ["/alpha", "/beta", "/gamma"]) {
		await page
			.locator(`aside a[href*="path=${path}"]`)
			.first()
			.click();
		await page.getByTestId("favorite-toggle").click();
		await page.getByRole("button", { name: "Pin" }).click();
	}

	const sidebarItems = page.locator("aside").getByTestId("sidebar-favorite-item");
	await expect(sidebarItems).toHaveCount(3);
	await expect(sidebarItems.nth(0)).toContainText("GET /gamma");
	await expect(sidebarItems.nth(1)).toContainText("GET /beta");
	await expect(sidebarItems.nth(2)).toContainText("GET /alpha");

	// Drag last item (GET /alpha) onto first item (GET /gamma) in the sidebar
	await sidebarItems.nth(2).dragTo(sidebarItems.nth(0));
	await expect(sidebarItems.nth(0)).toContainText("GET /alpha");
	await expect(sidebarItems.nth(1)).toContainText("GET /gamma");
	await expect(sidebarItems.nth(2)).toContainText("GET /beta");

	// Navigate to API Overview and verify dashboard cards match the new order
	await page.getByRole("link", { name: "API Overview" }).click();
	const cards = page.getByTestId("dashboard-favorite-card");
	await expect(cards).toHaveCount(3);
	await expect(cards.nth(0)).toContainText("GET /alpha");
	await expect(cards.nth(1)).toContainText("GET /gamma");
	await expect(cards.nth(2)).toContainText("GET /beta");

	// Drag first card (GET /alpha) onto last card (GET /beta) in the dashboard
	await cards.nth(0).dragTo(cards.nth(2));
	await expect(cards.nth(0)).toContainText("GET /gamma");
	await expect(cards.nth(1)).toContainText("GET /beta");
	await expect(cards.nth(2)).toContainText("GET /alpha");

	// Sidebar reflects dashboard drag-and-drop immediately
	await expect(sidebarItems.nth(0)).toContainText("GET /gamma");
	await expect(sidebarItems.nth(1)).toContainText("GET /beta");
	await expect(sidebarItems.nth(2)).toContainText("GET /alpha");

	// Order persists across reload
	await page.reload();
	await expect(cards.nth(0)).toContainText("GET /gamma");
	await expect(cards.nth(1)).toContainText("GET /beta");
	await expect(cards.nth(2)).toContainText("GET /alpha");
});
