import { test, expect } from "@playwright/test";

test.describe.configure({ mode: "serial" });

test("test config routing", async ({ page }) => {
	await page.goto("/");
	await page.getByTestId("load-url-spec-button").click();
	await page.getByTestId("topbar-settings-link").click();
	await page.getByRole("tab", { name: "Persist" }).click();
	await page.getByLabel("Server Name").fill("my-server");
	await page.getByRole("button", { name: "Save" }).click();
	await expect(page).toHaveURL(/\/cid\/[\w-]+\//);

	await page.getByRole("tab", { name: "Persist" }).click();
	const configurationId = (
		await page.locator(".configuration-id").textContent()
	)?.trim();
	await page.getByLabel("Server Name").fill("my-server-upd");
	await page.getByRole("button", { name: "Update" }).click();
	await page.waitForTimeout(1000);

	await page.reload();
	await page.getByRole("tab", { name: "Persist" }).click();
	await expect(page.getByLabel("Server Name")).toHaveValue("my-server-upd");

	await page.getByRole("button", { name: "Duplicate" }).click();
	await page.waitForTimeout(1000);
	await page.getByRole("tab", { name: "Persist" }).click();
	const configurationIdCopy = (
		await page.locator(".configuration-id").textContent()
	)?.trim();
	expect(configurationIdCopy).not.toBe(configurationId);

	await page.goto(`/cid/${configurationId}/#?*page=setting`);
	await page.getByRole("tab", { name: "Persist" }).click();
	await expect(page.getByLabel("Server Name")).toHaveValue("my-server-upd");

	const downloadPromise = page.waitForEvent("download");
	await page.getByRole("button", { name: "Download JSON" }).click();
	const download = await downloadPromise;
	const readable = await download.createReadStream();
	const text = await readableToString(readable);
	const json = JSON.parse(text);
	expect(json.serverName).toBe("my-server-upd");

	await page.getByRole("button", { name: "Delete" }).click();
	await expect(page).toHaveURL(/\/#\?\*page=top/);
});

async function readableToString(readableStream: NodeJS.ReadableStream | null) {
	if (!readableStream) return "";
	let data = "";
	for await (const chunk of readableStream) {
		data += chunk.toString();
	}
	return data;
}
