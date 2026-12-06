import type { OpenAPI } from "openapi-types";
import type { PathTreeObject } from "$lib/restful/PathTree";
import type { LinkSupport } from "$lib/restful/RestfulInterfaces";
import { methods } from "$lib/restful/RestfulOperation";
import { PAGE } from "$lib/utils/utils";

export interface BreadcrumbSegment {
	rawSegment: string;
	label: string;
	paramName?: string;
	fullPath: string;
	href?: string;
	isCurrent: boolean;
}

export interface FlatOperationItem {
	path: string;
	method: string;
	summary?: string;
	description?: string;
	tags: string[];
	operationId?: string;
	hasPathParams: boolean;
}

export function buildResourceBreadcrumbs(
	document: OpenAPI.Document | null | undefined,
	linkSupport: LinkSupport,
	currentPath: string,
	params?: Record<string, string>,
): BreadcrumbSegment[] {
	if (!currentPath) {
		return [];
	}
	const segments = currentPath.split("/").filter(Boolean);
	const pathsObj = (document?.paths ?? {}) as Record<string, Record<string, unknown>>;
	const boundParams = params ?? {};
	const result: BreadcrumbSegment[] = [];

	let accumulated = "";
	for (let i = 0; i < segments.length; i++) {
		const rawSegment = segments[i];
		accumulated += `/${rawSegment}`;
		const isCurrent = i === segments.length - 1;

		const paramMatch = rawSegment.match(/^\{([^}]+)\}$/);
		const paramName = paramMatch?.[1];
		const boundValue = paramName ? boundParams[paramName] : undefined;
		const label = boundValue ? boundValue : rawSegment;

		let href: string | undefined;
		if (!isCurrent) {
			const candidate = pathsObj[accumulated];
			if (candidate && candidate["get"]) {
				const queryParts = Object.entries(boundParams)
					.filter(([key, val]) => val && accumulated.includes(`{${key}}`))
					.map(([key, val]) => `${encodeURIComponent(key)}=${encodeURIComponent(val)}`);
				href = linkSupport.createLink({
					page: PAGE.OPERATION,
					restPath: accumulated,
					restMethod: "get",
					additionalSearch: queryParts.length > 0 ? queryParts.join("&") : undefined,
				});
			}
		}

		result.push({
			rawSegment,
			label,
			paramName,
			fullPath: accumulated,
			href,
			isCurrent,
		});
	}

	return result;
}

export function flattenDocumentOperations(
	document: OpenAPI.Document | null | undefined,
): FlatOperationItem[] {
	const pathsObj = (document?.paths ?? {}) as Record<string, Record<string, any>>;
	const items: FlatOperationItem[] = [];

	for (const [path, pathItem] of Object.entries(pathsObj)) {
		if (!pathItem || typeof pathItem !== "object") {
			continue;
		}
		for (const method of methods) {
			const op = pathItem[method];
			if (!op || typeof op !== "object") {
				continue;
			}
			items.push({
				path,
				method,
				summary: typeof op.summary === "string" ? op.summary : undefined,
				description: typeof op.description === "string" ? op.description : undefined,
				tags: Array.isArray(op.tags) ? op.tags.map(String) : [],
				operationId: typeof op.operationId === "string" ? op.operationId : undefined,
				hasPathParams: /\{[^}]+\}/.test(path),
			});
		}
	}

	return items;
}

export function extractEntryPointOperations(
	document: OpenAPI.Document | null | undefined,
	limit = 8,
): FlatOperationItem[] {
	const all = flattenDocumentOperations(document);
	const getWithoutPathParams = all
		.filter((op) => op.method === "get" && !op.hasPathParams)
		.sort((a, b) => {
			const depthDiff = a.path.split("/").length - b.path.split("/").length;
			return depthDiff !== 0 ? depthDiff : a.path.localeCompare(b.path);
		});

	if (getWithoutPathParams.length > 0) {
		return getWithoutPathParams.slice(0, limit);
	}
	return all
		.filter((op) => op.method === "get")
		.slice(0, limit);
}

export function filterPathTree(
	node: PathTreeObject,
	rawQuery: string,
): PathTreeObject | null {
	const tokens = rawQuery
		.trim()
		.toLowerCase()
		.split(/\s+/)
		.filter(Boolean);

	if (tokens.length === 0) {
		return node;
	}

	const filteredChildren: PathTreeObject[] = [];
	for (const child of node.children) {
		const matched = filterPathTree(child, rawQuery);
		if (matched) {
			filteredChildren.push(matched);
		}
	}

	let selfMatched = false;
	if (node.targetApi) {
		const apiObj = node.targetApi.api as Record<string, any>;
		const availableMethods = methods.filter((m) => Boolean(apiObj?.[m]));
		const searchableParts: string[] = [
			node.targetApi.path.toLowerCase(),
			...availableMethods,
		];
		for (const m of availableMethods) {
			const op = apiObj[m];
			if (op?.summary) searchableParts.push(String(op.summary).toLowerCase());
			if (op?.operationId) searchableParts.push(String(op.operationId).toLowerCase());
			if (Array.isArray(op?.tags)) {
				searchableParts.push(...op.tags.map((t: unknown) => String(t).toLowerCase()));
			}
		}
		const haystack = searchableParts.join(" ");
		selfMatched = tokens.every((token) => haystack.includes(token));
	}

	if (!selfMatched && filteredChildren.length === 0) {
		return null;
	}

	return {
		...node,
		targetApi: selfMatched ? node.targetApi : undefined,
		children: filteredChildren,
	};
}
