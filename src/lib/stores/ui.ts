import type { LogMessage } from "$lib/restful/BuiltInPlugins";
import { writable } from "svelte/store";

export const loading = writable(false);
export const logMessages = writable<LogMessage[]>([]);
export const logPanelOpen = writable(false);

export const notifyMessage = (() => {
	const { subscribe, set } = writable("");
	let timer: ReturnType<typeof setTimeout> | null = null;
	return {
		subscribe,
		notify: (message: string) => {
			set(message);
			if (timer) {
				clearTimeout(timer);
			}
			if (message) {
				timer = setTimeout(() => {
					set("");
					timer = null;
				}, 3200);
			}
		},
		clear: () => {
			if (timer) {
				clearTimeout(timer);
				timer = null;
			}
			set("");
		},
	};
})();
