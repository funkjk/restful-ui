import { derived, get, writable, type Readable, type Writable } from "svelte/store";

export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "restful-ui.theme";

export function parseThemePreference(value: string | null | undefined): ThemePreference {
	if (value === "light" || value === "dark" || value === "system") {
		return value;
	}
	return "system";
}

export function resolveTheme(
	preference: ThemePreference,
	systemPrefersDark: boolean,
): ResolvedTheme {
	if (preference === "light" || preference === "dark") {
		return preference;
	}
	return systemPrefersDark ? "dark" : "light";
}

export function nextThemePreference(current: ThemePreference): ThemePreference {
	if (current === "system") return "light";
	if (current === "light") return "dark";
	return "system";
}

function readStoredPreference(): ThemePreference {
	if (typeof window === "undefined") {
		return "system";
	}
	try {
		return parseThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
	} catch {
		return "system";
	}
}

function readSystemPrefersDark(): boolean {
	if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
		return false;
	}
	return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function applyThemeToDocument(resolved: ResolvedTheme): void {
	if (typeof document === "undefined") {
		return;
	}
	document.documentElement.classList.toggle("dark", resolved === "dark");
	document.documentElement.style.colorScheme = resolved;
}

const preferenceStore: Writable<ThemePreference> = writable<ThemePreference>("system");
const systemDarkStore: Writable<boolean> = writable<boolean>(false);

export const themePreference: Readable<ThemePreference> = {
	subscribe: preferenceStore.subscribe,
};

export const resolvedTheme: Readable<ResolvedTheme> = derived(
	[preferenceStore, systemDarkStore],
	([$pref, $sysDark]) => resolveTheme($pref, $sysDark),
);

export function setThemePreference(next: ThemePreference): void {
	const parsed = parseThemePreference(next);
	preferenceStore.set(parsed);
	if (typeof window !== "undefined") {
		try {
			window.localStorage.setItem(THEME_STORAGE_KEY, parsed);
		} catch {
			// ignore storage write failures
		}
	}
	applyThemeToDocument(resolveTheme(parsed, get(systemDarkStore)));
}

export function cycleThemePreference(): void {
	setThemePreference(nextThemePreference(get(preferenceStore)));
}

export function initTheme(): () => void {
	if (typeof window === "undefined") {
		return () => {};
	}
	const stored = readStoredPreference();
	const prefersDark = readSystemPrefersDark();
	preferenceStore.set(stored);
	systemDarkStore.set(prefersDark);
	applyThemeToDocument(resolveTheme(stored, prefersDark));

	const media =
		typeof window.matchMedia === "function"
			? window.matchMedia("(prefers-color-scheme: dark)")
			: null;

	const handleMediaChange = (event: MediaQueryListEvent) => {
		systemDarkStore.set(event.matches);
		applyThemeToDocument(resolveTheme(get(preferenceStore), event.matches));
	};

	media?.addEventListener?.("change", handleMediaChange);
	return () => {
		media?.removeEventListener?.("change", handleMediaChange);
	};
}
