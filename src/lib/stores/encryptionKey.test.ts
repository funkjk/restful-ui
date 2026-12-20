import { beforeEach, describe, expect, it } from "vitest";
import { get } from "svelte/store";
import {
	cancelEncryptionKeyDialog,
	clearEncryptionKey,
	ENCRYPTION_KEY_STORAGE_KEY,
	encryptionKey,
	encryptionKeyDialog,
	ensureEncryptionKey,
	getEncryptionKey,
	requestEncryptionKey,
	setEncryptionKey,
	submitEncryptionKeyDialog,
} from "./encryptionKey";

function createMemoryStorage(): Storage {
	const map = new Map<string, string>();
	return {
		get length() {
			return map.size;
		},
		clear() {
			map.clear();
		},
		getItem(key: string) {
			return map.get(key) ?? null;
		},
		key(index: number) {
			return Array.from(map.keys())[index] ?? null;
		},
		removeItem(key: string) {
			map.delete(key);
		},
		setItem(key: string, value: string) {
			map.set(key, value);
		},
	};
}

describe("encryptionKey store", () => {
	beforeEach(() => {
		const storage = createMemoryStorage();
		Object.defineProperty(globalThis, "window", {
			value: {
				localStorage: storage,
				addEventListener: () => {},
				removeEventListener: () => {},
			},
			configurable: true,
			writable: true,
		});
		clearEncryptionKey();
	});

	it("persists and clears encryption key in localStorage", () => {
		expect(getEncryptionKey()).toBe("");
		setEncryptionKey("my-secret-passphrase");
		expect(get(encryptionKey)).toBe("my-secret-passphrase");
		expect(window.localStorage.getItem(ENCRYPTION_KEY_STORAGE_KEY)).toBe(
			"my-secret-passphrase",
		);

		clearEncryptionKey();
		expect(get(encryptionKey)).toBe("");
		expect(window.localStorage.getItem(ENCRYPTION_KEY_STORAGE_KEY)).toBeNull();
	});

	it("returns existing key without opening dialog in ensureEncryptionKey", async () => {
		setEncryptionKey("already-set");
		const key = await ensureEncryptionKey();
		expect(key).toBe("already-set");
		expect(get(encryptionKeyDialog).open).toBe(false);
	});

	it("opens prompt dialog and resolves on submit or cancel", async () => {
		const promise = requestEncryptionKey({
			title: "Unlock Secrets",
			error: "Wrong key",
		});
		const state = get(encryptionKeyDialog);
		expect(state.open).toBe(true);
		expect(state.title).toBe("Unlock Secrets");
		expect(state.error).toBe("Wrong key");

		submitEncryptionKeyDialog("entered-key");
		await expect(promise).resolves.toBe("entered-key");
		expect(getEncryptionKey()).toBe("entered-key");
		expect(get(encryptionKeyDialog).open).toBe(false);

		const canceled = requestEncryptionKey();
		cancelEncryptionKeyDialog();
		await expect(canceled).resolves.toBeNull();
	});
});
