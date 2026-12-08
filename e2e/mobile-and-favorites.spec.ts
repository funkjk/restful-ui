import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

test("mobile browsing, card list, bottom sheet drill-down, detail view, and favorites", async ({
	page,
}) => {
	await page.route("**/api/items", (route) =>
		route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify([
				{ itemId: "item-1", name: "Alpha", status: "active" },
				{ itemId: "item-2", name: "Beta", status: "paused" },
			]),
		}),
	);
	await page.route("**/api/items/item-1", (route) =>
		route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify({
				itemId: "item-1",
				name: "Alpha",
				status: "active",
				meta: { owner: "ops" },
			}),
		}),
	);

	const miniSpec = JSON.stringify({
		openapi: "3.0.3",
		info: { title: "Mobile Demo API", version: "1.0.0" },
		servers: [{ url: "http://localhost:4210/api" }],
		paths: {
			"/items": {
				get: {
					summary: "List items",
					responses: { "200": { description: "ok" } },
				},
			},
			"/items/{itemId}": {
				get: {
					summary: "Get item",
					parameters: [
						{ name: "itemId", in: "path", required: true, schema: { type: "string" } },
					],
					responses: { "200": { description: "ok" } },
				},
				put: {
					summary: "Update item",
					parameters: [
						{ name: "itemId", in: "path", required: true, schema: { type: "string" } },
					],
					requestBody: {
						content: { "application/json": { schema: { type: "object" } } },
					},
					responses: { "200": { description: "ok" } },
				},
			},
		},
	});

	await page.goto("/");
	await page.getByRole("tab", { name: "Paste" }).click();
	await page.getByLabel("OpenAPI specification (JSON or YAML)").fill(miniSpec);
	await page.getByTestId("load-paste-spec-button").click();

	// Mobile drawer opens and navigates to /items
	await expect(page.getByTestId("mobile-menu-button")).toBeVisible();
	await page.getByTestId("mobile-menu-button").click();
	await page.getByRole("link", { name: /^GET$/i }).first().click();

	// Execute GET /items -> defaults to Card List on mobile
	await page.getByTestId("execute-button").click();
	await expect(page.getByTestId("resource-card-list")).toBeVisible();

	// Tap PathLink -> opens Bottom Sheet -> drill down to GET /items/{itemId}
	await page.getByTestId("path-link-itemId").first().click();
	await page.getByRole("link", { name: /\/items\/\{itemId\}/ }).first().click();

	// Execute GET /items/item-1 -> renders Key-Value Detail View
	await page.getByTestId("execute-button").click();
	await expect(page.getByTestId("resource-detail-view")).toBeVisible();
	await expect(page.getByText("Alpha")).toBeVisible();

	// Pin this resource to Favorites
	await page.getByTestId("favorite-toggle").click();
	await page.getByRole("button", { name: "Pin" }).click();

	// Navigate to API Overview and verify Favorite card appears
	await page.getByRole("link", { name: "API" }).click();
	await expect(page.getByTestId("dashboard-favorites")).toBeVisible();
	await expect(page.getByText("GET /items/item-1")).toBeVisible();
});
