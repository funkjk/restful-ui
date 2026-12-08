import { test, expect } from "@playwright/test";
import cssescape from "css.escape";

test("github api", async ({ page }) => {
	await page.goto("/");
	await page
		.getByLabel("OpenAPI URL")
		.fill(
			"https://raw.githubusercontent.com/github/rest-api-description/refs/heads/main/descriptions/ghes-3.9/ghes-3.9.2022-11-28.json",
		);
	await page.getByTestId("load-url-spec-button").click();
	await page.getByTestId("topbar-settings-link").click();
	await page.getByLabel("Base Path").fill("https://api.github.com");
	await page.getByRole("button", { name: "Save" }).click();

	const selEmojiGet = cssescape("*page=operation&path=/emojis&method=get");
	await page.locator(`a[href$="${selEmojiGet}"]`).first().click();
	await page.getByTestId("execute-button").click();
	await expect(page.getByTestId("resource-detail-view")).toBeVisible();
	await expect(page.getByText("Error Response")).not.toBeVisible();
});
