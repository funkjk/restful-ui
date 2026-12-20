import { get, writable } from "svelte/store";

export const ENCRYPTION_KEY_STORAGE_KEY = "restful-ui:encryption-key";

export interface EncryptionKeyDialogState {
	open: boolean;
	mode: "manage" | "prompt";
	title: string;
	description: string;
	error: string;
}

const DEFAULT_DIALOG_STATE: EncryptionKeyDialogState = {
	open: false,
	mode: "manage",
	title: "Encryption Key",
	description:
		"Your encryption key is stored only in this browser's localStorage and is never sent to the server.",
	error: "",
};

function readStoredKey(): string {
	if (typeof window === "undefined") {
		return "";
	}
	try {
		return window.localStorage.getItem(ENCRYPTION_KEY_STORAGE_KEY) ?? "";
	} catch {
		return "";
	}
}

function writeStoredKey(value: string): void {
	if (typeof window === "undefined") {
		return;
	}
	try {
		if (value) {
			window.localStorage.setItem(ENCRYPTION_KEY_STORAGE_KEY, value);
		} else {
			window.localStorage.removeItem(ENCRYPTION_KEY_STORAGE_KEY);
		}
	} catch {
		// Ignore storage write failures (e.g. private browsing quota)
	}
}

const keyStore = writable<string>(readStoredKey());
const dialogStore = writable<EncryptionKeyDialogState>({
	...DEFAULT_DIALOG_STATE,
});

let pendingResolver: ((key: string | null) => void) | null = null;

export const encryptionKey = {
	subscribe: keyStore.subscribe,
};

export const encryptionKeyDialog = {
	subscribe: dialogStore.subscribe,
};

/** Sync the store from localStorage on client mount. */
export function initEncryptionKey(): () => void {
	keyStore.set(readStoredKey());
	if (typeof window === "undefined") {
		return () => {};
	}
	const onStorage = (event: StorageEvent) => {
		if (event.key === ENCRYPTION_KEY_STORAGE_KEY) {
			keyStore.set(event.newValue ?? "");
		}
	};
	window.addEventListener("storage", onStorage);
	return () => {
		window.removeEventListener("storage", onStorage);
	};
}

export function getEncryptionKey(): string {
	const current = get(keyStore);
	if (current) {
		return current;
	}
	const stored = readStoredKey();
	if (stored) {
		keyStore.set(stored);
	}
	return stored;
}

export function setEncryptionKey(passphrase: string): void {
	writeStoredKey(passphrase);
	keyStore.set(passphrase);
}

export function clearEncryptionKey(): void {
	writeStoredKey("");
	keyStore.set("");
}

export function openEncryptionKeyDialog(): void {
	if (pendingResolver) {
		pendingResolver(null);
		pendingResolver = null;
	}
	dialogStore.set({
		...DEFAULT_DIALOG_STATE,
		open: true,
		mode: "manage",
	});
}

export function requestEncryptionKey(options?: {
	title?: string;
	description?: string;
	error?: string;
}): Promise<string | null> {
	if (pendingResolver) {
		pendingResolver(null);
		pendingResolver = null;
	}
	return new Promise<string | null>((resolve) => {
		pendingResolver = resolve;
		dialogStore.set({
			open: true,
			mode: "prompt",
			title: options?.title ?? "Enter Encryption Key",
			description:
				options?.description ??
				"Enter your encryption key to encrypt or decrypt saved secrets. It is kept in this browser's localStorage and never sent to the server.",
			error: options?.error ?? "",
		});
	});
}

/** Return the stored encryption key, or prompt the user if none is saved yet. */
export async function ensureEncryptionKey(options?: {
	title?: string;
	description?: string;
}): Promise<string | null> {
	const existing = getEncryptionKey();
	if (existing) {
		return existing;
	}
	return requestEncryptionKey(options);
}

export function submitEncryptionKeyDialog(passphrase: string): void {
	setEncryptionKey(passphrase);
	const resolve = pendingResolver;
	pendingResolver = null;
	dialogStore.set({ ...DEFAULT_DIALOG_STATE, open: false });
	resolve?.(passphrase);
}

export function cancelEncryptionKeyDialog(): void {
	const resolve = pendingResolver;
	pendingResolver = null;
	dialogStore.set({ ...DEFAULT_DIALOG_STATE, open: false });
	resolve?.(null);
}
