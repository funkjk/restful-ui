import { writable, type Readable } from "svelte/store";

export interface RecentSpecEntry {
	url: string;
	label: string;
	useProxy: boolean;
	proxyBaseUrl?: string;
	openedAt: string;
}

const STORAGE_KEY = "restful-ui.recent-specs";
const MAX_RECENT_SPECS = 8;

export function inferSpecLabelFromUrl(url: string): string {
	try {
		const parsed = new URL(url);
		const segments = parsed.pathname.split("/").filter(Boolean);
		const last = segments[segments.length - 1];
		return last ? `${parsed.host} / ${last}` : parsed.host;
	} catch {
		return url;
	}
}

export function addRecentSpecEntry(
	list: RecentSpecEntry[],
	next: Omit<RecentSpecEntry, "openedAt" | "label"> & { label?: string },
): RecentSpecEntry[] {
	const trimmedUrl = next.url.trim();
	if (!trimmedUrl) {
		return list;
	}
	const entry: RecentSpecEntry = {
		url: trimmedUrl,
		label: next.label?.trim() || inferSpecLabelFromUrl(trimmedUrl),
		useProxy: next.useProxy,
		proxyBaseUrl: next.proxyBaseUrl?.trim() || undefined,
		openedAt: new Date().toISOString(),
	};
	const deduped = list.filter((item) => item.url !== trimmedUrl);
	return [entry, ...deduped].slice(0, MAX_RECENT_SPECS);
}

function readStored(): RecentSpecEntry[] {
	if (typeof window === "undefined") {
		return [];
	}
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY);
		if (!raw) return [];
		const parsed = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		return parsed.filter(
			(item): item is RecentSpecEntry =>
				Boolean(item && typeof item === "object" && typeof item.url === "string"),
		);
	} catch {
		return [];
	}
}

function writeStored(entries: RecentSpecEntry[]): void {
	if (typeof window === "undefined") {
		return;
	}
	try {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
	} catch {
		// ignore storage errors
	}
}

const innerStore = writable<RecentSpecEntry[]>(readStored());

export const recentSpecs: Readable<RecentSpecEntry[]> & {
	record: (entry: Omit<RecentSpecEntry, "openedAt" | "label"> & { label?: string }) => void;
	remove: (url: string) => void;
	clear: () => void;
} = {
	subscribe: innerStore.subscribe,
	record(entry) {
		innerStore.update((current) => {
			const next = addRecentSpecEntry(current, entry);
			writeStored(next);
			return next;
		});
	},
	remove(url) {
		innerStore.update((current) => {
			const next = current.filter((item) => item.url !== url);
			writeStored(next);
			return next;
		});
	},
	clear() {
		innerStore.set([]);
		writeStored([]);
	},
};
