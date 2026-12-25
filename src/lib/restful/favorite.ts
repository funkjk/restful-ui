import type { LinkSupport } from "$lib/restful/RestfulInterfaces";
import type { FavoriteItem, FavoriteScope } from "$lib/types/favorite";
import { PAGE } from "$lib/utils/utils";

export const AUTO_EXECUTE_QUERY_KEY = "*auto";

export function normalizeParams(
	params?: Record<string, unknown> | null,
): Record<string, string> {
	if (!params || typeof params !== "object") {
		return {};
	}
	const result: Record<string, string> = {};
	for (const [key, value] of Object.entries(params)) {
		if (!key || key.startsWith("*")) {
			continue;
		}
		if (value === null || value === undefined || value === "") {
			continue;
		}
		result[key] = String(value);
	}
	return result;
}

export function resolvePathPreview(
	path: string,
	params?: Record<string, string>,
): string {
	const normalized = normalizeParams(params);
	let resolved = path;
	const queryEntries: [string, string][] = [];

	for (const [key, value] of Object.entries(normalized)) {
		const token = `{${key}}`;
		if (resolved.includes(token)) {
			resolved = resolved.replaceAll(token, value);
		} else {
			queryEntries.push([key, value]);
		}
	}

	if (queryEntries.length > 0) {
		const qs = queryEntries
			.map(([k, v]) => `${k}=${v}`)
			.join("&");
		resolved += `?${qs}`;
	}
	return resolved;
}

export function defaultFavoriteLabel(
	path: string,
	method: string,
	scope: FavoriteScope,
	params?: Record<string, string>,
): string {
	const upper = method.trim().toUpperCase();
	if (scope === "resource") {
		return `${upper} ${resolvePathPreview(path, params)}`;
	}
	return `${upper} ${path}`;
}

export function createFavorite(input: {
	id?: string;
	label?: string;
	path: string;
	method: string;
	scope: FavoriteScope;
	params?: Record<string, unknown>;
	autoExecute?: boolean;
	createdAt?: string;
}): FavoriteItem {
	const method = input.method.trim().toLowerCase();
	const path = input.path.trim();
	const cleanParams =
		input.scope === "resource" ? normalizeParams(input.params) : {};
	const hasParams = Object.keys(cleanParams).length > 0;
	const effectiveScope: FavoriteScope =
		input.scope === "resource" && hasParams ? "resource" : "endpoint";
	const label =
		input.label?.trim() ||
		defaultFavoriteLabel(path, method, effectiveScope, cleanParams);

	return {
		id: input.id || crypto.randomUUID(),
		label,
		path,
		method,
		scope: effectiveScope,
		params: effectiveScope === "resource" ? cleanParams : undefined,
		autoExecute: method === "get" ? Boolean(input.autoExecute) : false,
		createdAt: input.createdAt || new Date().toISOString(),
	};
}

export function migrateFavorites(raw: unknown): FavoriteItem[] {
	if (!Array.isArray(raw)) {
		return [];
	}
	const items: FavoriteItem[] = [];
	const seenIds = new Set<string>();
	for (const entry of raw) {
		if (!entry || typeof entry !== "object") {
			continue;
		}
		const obj = entry as Record<string, unknown>;
		const path = typeof obj.path === "string" ? obj.path.trim() : "";
		const method = typeof obj.method === "string" ? obj.method.trim().toLowerCase() : "";
		if (!path || !method) {
			continue;
		}
		const scope: FavoriteScope =
			obj.scope === "resource" ? "resource" : "endpoint";
		const item = createFavorite({
			id: typeof obj.id === "string" && obj.id.trim() ? obj.id.trim() : undefined,
			label: typeof obj.label === "string" ? obj.label : undefined,
			path,
			method,
			scope,
			params:
				obj.params && typeof obj.params === "object"
					? (obj.params as Record<string, unknown>)
					: undefined,
			autoExecute: Boolean(obj.autoExecute),
			createdAt:
				typeof obj.createdAt === "string" && obj.createdAt
					? obj.createdAt
					: undefined,
		});
		if (!seenIds.has(item.id)) {
			seenIds.add(item.id);
			items.push(item);
		}
	}
	return items;
}

export function buildFavoriteHref(
	linkSupport: LinkSupport,
	favorite: FavoriteItem,
): string {
	const parts: string[] = [];
	if (favorite.scope === "resource" && favorite.params) {
		for (const [key, value] of Object.entries(favorite.params)) {
			if (value !== "") {
				parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`);
			}
		}
	}
	if (favorite.method === "get" && favorite.autoExecute) {
		parts.push(`${AUTO_EXECUTE_QUERY_KEY}=1`);
	}
	return linkSupport.createLink({
		page: PAGE.OPERATION,
		restPath: favorite.path,
		restMethod: favorite.method,
		additionalSearch: parts.length > 0 ? parts.join("&") : undefined,
	});
}

function areParamsEqual(
	a?: Record<string, string>,
	b?: Record<string, string>,
): boolean {
	const normA = normalizeParams(a);
	const normB = normalizeParams(b);
	const keysA = Object.keys(normA);
	const keysB = Object.keys(normB);
	if (keysA.length !== keysB.length) {
		return false;
	}
	return keysA.every((key) => normA[key] === normB[key]);
}

export function isFavoriteMatch(
	favorite: FavoriteItem,
	path: string,
	method: string,
	params?: Record<string, unknown>,
): boolean {
	if (favorite.path !== path) {
		return false;
	}
	if (favorite.method.toLowerCase() !== method.trim().toLowerCase()) {
		return false;
	}
	if (favorite.scope === "endpoint") {
		return true;
	}
	return areParamsEqual(favorite.params, normalizeParams(params));
}

export function findMatchingFavorites(
	favorites: FavoriteItem[],
	path: string,
	method: string,
	params?: Record<string, unknown>,
): {
	resourceMatch: FavoriteItem | undefined;
	endpointMatch: FavoriteItem | undefined;
} {
	const normalizedMethod = method.trim().toLowerCase();
	const normalizedParams = normalizeParams(params);

	let resourceMatch: FavoriteItem | undefined;
	let endpointMatch: FavoriteItem | undefined;

	for (const fav of favorites) {
		if (fav.path !== path || fav.method.toLowerCase() !== normalizedMethod) {
			continue;
		}
		if (fav.scope === "resource" && areParamsEqual(fav.params, normalizedParams)) {
			resourceMatch = fav;
		} else if (fav.scope === "endpoint") {
			endpointMatch = fav;
		}
	}

	return { resourceMatch, endpointMatch };
}

export function upsertFavorite(
	favorites: FavoriteItem[],
	next: FavoriteItem,
): FavoriteItem[] {
	const existingIndex = favorites.findIndex((item) => item.id === next.id);
	if (existingIndex >= 0) {
		const copy = [...favorites];
		copy[existingIndex] = next;
		return copy;
	}
	return [next, ...favorites];
}

export function removeFavorite(
	favorites: FavoriteItem[],
	id: string,
): FavoriteItem[] {
	return favorites.filter((item) => item.id !== id);
}

export function moveFavorite(
	favorites: FavoriteItem[],
	id: string,
	direction: "up" | "down",
): FavoriteItem[] {
	const index = favorites.findIndex((item) => item.id === id);
	if (index < 0) {
		return favorites;
	}
	const targetIndex = direction === "up" ? index - 1 : index + 1;
	if (targetIndex < 0 || targetIndex >= favorites.length) {
		return favorites;
	}
	const copy = [...favorites];
	const [moved] = copy.splice(index, 1);
	copy.splice(targetIndex, 0, moved);
	return copy;
}

export function reorderFavorite(
	favorites: FavoriteItem[],
	sourceId: string,
	targetId: string,
): FavoriteItem[] {
	if (sourceId === targetId) {
		return favorites;
	}
	const sourceIndex = favorites.findIndex((item) => item.id === sourceId);
	const targetIndex = favorites.findIndex((item) => item.id === targetId);
	if (sourceIndex < 0 || targetIndex < 0) {
		return favorites;
	}
	const copy = [...favorites];
	const [moved] = copy.splice(sourceIndex, 1);
	copy.splice(targetIndex, 0, moved);
	return copy;
}
