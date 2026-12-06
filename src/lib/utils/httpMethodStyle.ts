export type HttpMethodKey =
	| "get"
	| "post"
	| "put"
	| "patch"
	| "delete"
	| "head"
	| "options"
	| "trace";

export interface HttpMethodStyle {
	badge: string;
	text: string;
	border: string;
	activeBg: string;
}

const DEFAULT_STYLE: HttpMethodStyle = {
	badge: "bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800/80 dark:text-zinc-300 dark:border-zinc-700",
	text: "text-zinc-600 dark:text-zinc-400",
	border: "border-zinc-300 dark:border-zinc-700",
	activeBg: "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900",
};

const METHOD_STYLES: Record<HttpMethodKey, HttpMethodStyle> = {
	get: {
		badge: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/80",
		text: "text-blue-600 dark:text-blue-400",
		border: "border-blue-300 dark:border-blue-800",
		activeBg: "bg-blue-600 text-white dark:bg-blue-500 dark:text-white",
	},
	post: {
		badge: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/80",
		text: "text-emerald-600 dark:text-emerald-400",
		border: "border-emerald-300 dark:border-emerald-800",
		activeBg: "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-white",
	},
	put: {
		badge: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/80",
		text: "text-amber-600 dark:text-amber-400",
		border: "border-amber-300 dark:border-amber-800",
		activeBg: "bg-amber-600 text-white dark:bg-amber-500 dark:text-white",
	},
	patch: {
		badge: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/80",
		text: "text-violet-600 dark:text-violet-400",
		border: "border-violet-300 dark:border-violet-800",
		activeBg: "bg-violet-600 text-white dark:bg-violet-500 dark:text-white",
	},
	delete: {
		badge: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/80",
		text: "text-rose-600 dark:text-rose-400",
		border: "border-rose-300 dark:border-rose-800",
		activeBg: "bg-rose-600 text-white dark:bg-rose-500 dark:text-white",
	},
	head: DEFAULT_STYLE,
	options: DEFAULT_STYLE,
	trace: DEFAULT_STYLE,
};

export function normalizeHttpMethod(method: string | undefined | null): string {
	return (method ?? "").trim().toLowerCase();
}

export function getHttpMethodStyle(method: string | undefined | null): HttpMethodStyle {
	const key = normalizeHttpMethod(method) as HttpMethodKey;
	return METHOD_STYLES[key] ?? DEFAULT_STYLE;
}
