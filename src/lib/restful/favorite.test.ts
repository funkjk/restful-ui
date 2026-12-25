import { describe, expect, it } from "vitest";
import { DefaultLinkSupport } from "$lib/restful/RestfulInterfaces";
import {
	AUTO_EXECUTE_QUERY_KEY,
	buildFavoriteHref,
	createFavorite,
	findMatchingFavorites,
	migrateFavorites,
	moveFavorite,
	removeFavorite,
	reorderFavorite,
	resolvePathPreview,
	upsertFavorite,
} from "./favorite";

describe("favorite helpers", () => {
	const linkSupport = new DefaultLinkSupport("/");

	it("creates an endpoint favorite with default label", () => {
		const fav = createFavorite({
			id: "fav-1",
			path: "/configs",
			method: "GET",
			scope: "endpoint",
		});

		expect(fav.id).toBe("fav-1");
		expect(fav.method).toBe("get");
		expect(fav.scope).toBe("endpoint");
		expect(fav.label).toBe("GET /configs");
		expect(fav.params).toBeUndefined();
		expect(fav.autoExecute).toBe(false);
	});

	it("creates a resource favorite with resolved path preview label", () => {
		const fav = createFavorite({
			id: "fav-2",
			path: "/configs/{configurationId}",
			method: "get",
			scope: "resource",
			params: { configurationId: "prod-01", filter: "active", "*page": "operation" },
			autoExecute: true,
		});

		expect(fav.scope).toBe("resource");
		expect(fav.params).toEqual({ configurationId: "prod-01", filter: "active" });
		expect(fav.label).toBe("GET /configs/prod-01?filter=active");
		expect(fav.autoExecute).toBe(true);
	});

	it("never enables autoExecute for non-GET methods", () => {
		const fav = createFavorite({
			path: "/configs/{id}",
			method: "DELETE",
			scope: "resource",
			params: { id: "123" },
			autoExecute: true,
		});

		expect(fav.autoExecute).toBe(false);
	});

	it("builds href with params and autoExecute marker for GET", () => {
		const fav = createFavorite({
			id: "fav-3",
			path: "/configs/{id}",
			method: "get",
			scope: "resource",
			params: { id: "abc 1" },
			autoExecute: true,
		});

		const href = buildFavoriteHref(linkSupport, fav);
		expect(href).toContain("path=/configs/{id}");
		expect(href).toContain("method=get");
		expect(href).toContain("id=abc%201");
		expect(href).toContain(`${AUTO_EXECUTE_QUERY_KEY}=1`);
	});

	it("migrates and sanitizes persisted favorite entries", () => {
		const result = migrateFavorites([
			{ id: "a", path: "/pets", method: "GET", scope: "endpoint" },
			{ id: "a", path: "/pets", method: "GET", scope: "endpoint" },
			{ invalid: true },
			null,
			{ id: "b", path: "/pets/{id}", method: "put", scope: "resource", params: { id: "7" }, autoExecute: true },
		]);

		expect(result).toHaveLength(2);
		expect(result[0].id).toBe("a");
		expect(result[1].autoExecute).toBe(false);
	});

	it("matches endpoint and resource favorites accurately", () => {
		const endpointFav = createFavorite({
			id: "e1",
			path: "/configs/{id}",
			method: "get",
			scope: "endpoint",
		});
		const resourceFav = createFavorite({
			id: "r1",
			path: "/configs/{id}",
			method: "get",
			scope: "resource",
			params: { id: "prod" },
		});

		const matchProd = findMatchingFavorites(
			[endpointFav, resourceFav],
			"/configs/{id}",
			"get",
			{ id: "prod" },
		);
		expect(matchProd.endpointMatch?.id).toBe("e1");
		expect(matchProd.resourceMatch?.id).toBe("r1");

		const matchStaging = findMatchingFavorites(
			[endpointFav, resourceFav],
			"/configs/{id}",
			"get",
			{ id: "staging" },
		);
		expect(matchStaging.endpointMatch?.id).toBe("e1");
		expect(matchStaging.resourceMatch).toBeUndefined();
	});

	it("supports upsert, reorder, and remove operations", () => {
		const a = createFavorite({ id: "a", path: "/a", method: "get", scope: "endpoint" });
		const b = createFavorite({ id: "b", path: "/b", method: "get", scope: "endpoint" });

		let list = upsertFavorite([a], b);
		expect(list.map((i) => i.id)).toEqual(["b", "a"]);

		list = moveFavorite(list, "b", "down");
		expect(list.map((i) => i.id)).toEqual(["a", "b"]);

		list = upsertFavorite(list, { ...b, label: "Custom B" });
		expect(list.find((i) => i.id === "b")?.label).toBe("Custom B");

		list = removeFavorite(list, "a");
		expect(list.map((i) => i.id)).toEqual(["b"]);
	});

	it("reorders favorites by source and target id", () => {
		const a = createFavorite({ id: "a", path: "/a", method: "get", scope: "endpoint" });
		const b = createFavorite({ id: "b", path: "/b", method: "get", scope: "endpoint" });
		const c = createFavorite({ id: "c", path: "/c", method: "get", scope: "endpoint" });
		const original = [a, b, c];

		// Move first item to last
		const movedDown = reorderFavorite(original, "a", "c");
		expect(movedDown.map((i) => i.id)).toEqual(["b", "c", "a"]);
		// Does not mutate original array
		expect(original.map((i) => i.id)).toEqual(["a", "b", "c"]);

		// Move last item to first
		const movedUp = reorderFavorite(original, "c", "a");
		expect(movedUp.map((i) => i.id)).toEqual(["c", "a", "b"]);

		// Move middle item up
		const movedMiddle = reorderFavorite(original, "b", "a");
		expect(movedMiddle.map((i) => i.id)).toEqual(["b", "a", "c"]);

		// No-op when source === target or id is missing
		expect(reorderFavorite(original, "a", "a")).toBe(original);
		expect(reorderFavorite(original, "missing", "a")).toBe(original);
		expect(reorderFavorite(original, "a", "missing")).toBe(original);
	});

	it("formats path preview cleanly", () => {
		expect(resolvePathPreview("/orgs/{org}/repos/{repo}", { org: "acme", repo: "ui" })).toBe(
			"/orgs/acme/repos/ui",
		);
	});
});
