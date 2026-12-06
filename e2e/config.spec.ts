import { test, expect } from "@playwright/test";
import cssescape from "css.escape";

test.describe.configure({ mode: "serial" });

test("test config api", async ({ page }) => {
	await page.goto("/");
	await page.getByTestId("load-url-spec-button").click();
	await page.getByTestId("topbar-settings-link").click();
	await page.getByLabel("Base Path").fill("http://localhost:4210/api");
	await page.getByRole("button", { name: "Save" }).click();

	const selConfigPost = cssescape("?*page=operation&path=/configs&method=post");
	await page.locator(`a[href$="${selConfigPost}"]`).first().click();
	await expect(page).toHaveURL(/\/#\?\*page=operation&path=\/configs&method=post/);

	const configData = {
		openApiUrl: "http://localhost:4210/oas/restful-api-sample-config.yaml",
		serverName: "openapi-config-server",
		serverVersion: "1.0.0",
		timeout: 10000,
		maxRetries: 3,
		requestSettings: {
			headers: [],
			additionalQueryParameter: "",
		},
	};
	await page.getByRole("textbox").last().fill(JSON.stringify(configData));
	await page.getByTestId("execute-button").click();
	await expect(page.getByTestId("resource-detail-view")).toBeVisible();
	await page.getByTestId("response-tab-json").click();
	const responseJson = await page.locator("div.font-mono").last().innerText();
	const response = JSON.parse(responseJson);
	const configId = response.configurationId;
	expect(configId).toBeDefined();

	const selConfigGetAll = cssescape("*page=operation&path=/configs&method=get");
	await page.locator(`a[href$="${selConfigGetAll}"]`).first().click();
	await page.getByTestId("execute-button").click();
	await page.getByTestId("table-filter-input").fill(configId);
	await page.getByTestId("path-link-configurationId").first().click();
	await page
		.getByRole("link", { name: /\/configs\/\{configurationId\}/ })
		.first()
		.click();
	await expect(page).toHaveURL(
		new RegExp(`path=/configs/\\{configurationId\\}&method=get&configurationId=${configId}`),
	);
	await page.getByTestId("execute-button").click();
	await expect(page.getByTestId("resource-detail-view")).toBeVisible();

	// Switch to PUT via sibling method tabs
	await page
		.getByTestId("sibling-methods")
		.getByRole("link", { name: /^put$/i })
		.click();
	await page.getByTestId("load-from-get-button").click();
	await expect(page.getByRole("textbox").last()).toContainText("config");
	configData.serverVersion = "1.0.1";
	await page.getByRole("textbox").last().fill(JSON.stringify(configData));
	await page.getByTestId("execute-button").click();
	await expect(page.getByText("Error Response")).not.toBeVisible();

	// Switch to DELETE via sibling method tabs
	await page
		.getByTestId("sibling-methods")
		.getByRole("link", { name: /^delete$/i })
		.click();
	await page.getByTestId("execute-button").click();
	await expect(page.getByText("Error Response")).not.toBeVisible();

	// Deleting again produces error response
	await page.getByTestId("execute-button").click();
	await expect(page.getByText("Error Response")).toBeVisible();
});
