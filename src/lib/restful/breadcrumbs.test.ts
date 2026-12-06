import { describe, expect, it } from "vitest";
import type { OpenAPI } from "openapi-types";
import { PathTree } from "$lib/restful/PathTree";
import { DefaultLinkSupport } from "$lib/restful/RestfulInterfaces";
import {
	buildResourceBreadcrumbs,
	extractEntryPointOperations,
	filterPathTree,
	flattenDocumentOperations,
} from "./breadcrumbs";

const sampleDoc = {
	openapi: "3.0.0",
	info: { title: "Sample API", version: "1.0.0" },
	paths: {
		"/orgs": {
			get: { summary: "List organizations", tags: ["org"] },
		},
		"/orgs/{orgId}": {
			get: { summary: "Get organization", tags: ["org"] },
			put: { summary: "Update organization", tags: ["org"] },
		},
		"/orgs/{orgId}/repos/{repoId}": {
			get: { summary: "Get repository", tags: ["repo"] },
			delete: { summary: "Delete repository", tags: ["repo"] },
		},
		"/health": {
			get: { summary: "Health check" },
		},
	},
} as unknown as OpenAPI.Document;

describe("breadcrumbs and path exploration helpers", () => {
	const linkSupport = new DefaultLinkSupport("/");

	it("builds clickable breadcrumbs with bound parameter values", () => {
		const crumbs = buildResourceBreadcrumbs(
			sampleDoc,
			linkSupport,
			"/orgs/{orgId}/repos/{repoId}",
			{ orgId: "acme", repoId: "portal" },
		);

		expect(crumbs).toHaveLength(4);
		expect(crumbs[0]).toMatchObject({ label: "orgs", fullPath: "/orgs", isCurrent: false });
		expect(crumbs[0].href).toContain("path=/orgs");

		expect(crumbs[1]).toMatchObject({
			label: "acme",
			paramName: "orgId",
			fullPath: "/orgs/{orgId}",
			isCurrent: false,
		});
		expect(crumbs[1].href).toContain("orgId=acme");

		expect(crumbs[2]).toMatchObject({ label: "repos", href: undefined, isCurrent: false });
		expect(crumbs[3]).toMatchObject({
			label: "portal",
			paramName: "repoId",
			isCurrent: true,
			href: undefined,
		});
	});

	it("extracts shallow GET entry points without path params first", () => {
		const entries = extractEntryPointOperations(sampleDoc);
		expect(entries.map((e) => e.path)).toEqual(["/health", "/orgs"]);
	});

	it("flattens document operations", () => {
		const ops = flattenDocumentOperations(sampleDoc);
		expect(ops).toHaveLength(6);
	});

	it("filters PathTree by path, method, or tag", () => {
		const tree = new PathTree(sampleDoc).pathTree;

		const deleteOnly = filterPathTree(tree, "delete");
		expect(deleteOnly).not.toBeNull();
		expect(JSON.stringify(deleteOnly)).toContain("/orgs/{orgId}/repos/{repoId}");
		expect(JSON.stringify(deleteOnly)).not.toContain("/health");

		const repoTag = filterPathTree(tree, "repo");
		expect(repoTag).not.toBeNull();
		expect(JSON.stringify(repoTag)).toContain("repos/");
		expect(JSON.stringify(repoTag)).not.toContain("health/");

		const none = filterPathTree(tree, "nonexistent-xyz");
		expect(none).toBeNull();
	});
});
