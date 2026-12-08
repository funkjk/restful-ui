export type FavoriteScope = "endpoint" | "resource";

export interface FavoriteItem {
	id: string;
	label: string;
	path: string;
	method: string;
	scope: FavoriteScope;
	/** Bound path and query parameters when scope === "resource". */
	params?: Record<string, string>;
	/** If true and method === "get", execute automatically when no cached response exists. */
	autoExecute?: boolean;
	createdAt: string;
}
