import { test, expect } from "@playwright/test";

test("user link mapping from findByStatus to pet by id", async ({ page }) => {
	await page.route("**/pet/findByStatus**", async (route) => {
		await route.fulfill({
			status: 200,
			contentType: "application/json",
			body: JSON.stringify([
				{
					id: 123,
					name: "doggie",
					photoUrls: ["https://example.com/photo.jpg"],
					status: "available",
				},
			]),
		});
	});

	await page.goto("/");
	await page
		.getByLabel("OpenAPI URL")
		.fill("https://petstore.swagger.io/v2/swagger.json");
	await page.getByTestId("load-url-spec-button").click();
	await page.getByTestId("topbar-settings-link").click();
	await page.getByRole("tab", { name: "Links" }).click();
	await page.getByLabel("Source path").fill("/pet/findByStatus");
	await page.getByLabel("Column / Field").fill("id");
	await page.getByLabel("Target path prefix").fill("/pet/{petId}");
	await page.getByRole("button", { name: "Add to list" }).click();
	await page.getByRole("button", { name: "Save" }).click();

	await page.goto(
		"/#?*page=operation&path=/pet/findByStatus&method=get&status=available",
	);
	await expect(page.getByTestId("execute-button")).toBeVisible({
		timeout: 30000,
	});
	await page.getByTestId("execute-button").click();
	await expect(page.getByTestId("path-link-id").first()).toBeVisible({
		timeout: 30000,
	});

	await page.getByTestId("path-link-id").first().click();
	await expect(page.getByText("User Links")).toBeVisible();
	const userLink = page
		.getByRole("link", { name: /get\s+\/pet\/\{petId\}/i })
		.first();
	await expect(userLink).toBeVisible();
	await userLink.click();

	await expect(page).toHaveURL(
		/path=\/pet\/(\{petId\}|%7BpetId%7D)&method=get&petId=123/,
	);
});
