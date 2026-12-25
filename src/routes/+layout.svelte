<script lang="ts">
	import "../app.css";
	import type { Snippet } from "svelte";
	import { loading, logMessages, logPanelOpen, notifyMessage } from "$lib/stores/ui";
	import LogPanel from "$lib/components/restful/base/LogPanel.svelte";
	import EncryptionKeyDialog from "$lib/components/app/EncryptionKeyDialog.svelte";
	import { onMount } from "svelte";
	import { initServiceWorker } from "$lib/services/service-worker-init";
	import { initTheme } from "$lib/stores/theme";
	import { initEncryptionKey } from "$lib/stores/encryptionKey";
	import { initAuth } from "$lib/stores/auth";
	import { Loader2, X } from "@lucide/svelte";

	let { children }: { children?: Snippet } = $props();

	onMount(() => {
		const stopTheme = initTheme();
		const stopEncryptionKey = initEncryptionKey();
		void initAuth();
		initServiceWorker().catch(console.error);

		const currentUrl = new URL(window.location.href);
		const authError = currentUrl.searchParams.get("auth_error");
		if (authError) {
			notifyMessage.notify(`Authentication failed: ${authError}`);
			currentUrl.searchParams.delete("auth_error");
			window.history.replaceState(window.history.state, "", currentUrl.toString());
		}

		return () => {
			stopTheme();
			stopEncryptionKey();
		};
	});
</script>

<div class="flex min-h-dvh flex-col bg-background text-foreground">
	<div class="flex flex-1 flex-col min-w-0">
		{@render children?.()}
	</div>

	<LogPanel logs={logMessages} bind:open={$logPanelOpen} />
	<EncryptionKeyDialog />
</div>

{#if $notifyMessage}
	<div
		role="status"
		aria-live="polite"
		class="fixed bottom-4 left-1/2 z-[60] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2.5 rounded-lg border border-border bg-primary px-4 py-2.5 text-sm text-primary-foreground shadow-lg"
		style="bottom: max(1rem, env(safe-area-inset-bottom));"
	>
		<span class="truncate">{$notifyMessage}</span>
		<button
			type="button"
			onclick={() => notifyMessage.clear()}
			aria-label="Dismiss notification"
			class="inline-flex size-5 items-center justify-center rounded opacity-70 hover:opacity-100 cursor-pointer"
		>
			<X class="size-3.5" />
		</button>
	</div>
{/if}

{#if $loading}
	<div
		id="loading"
		aria-busy="true"
		aria-label="Loading"
		class="fixed inset-0 z-[70] flex items-center justify-center bg-background/50 backdrop-blur-[1px]"
	>
		<div class="flex items-center gap-2.5 rounded-lg border border-border bg-card px-4 py-3 text-sm text-foreground shadow-md">
			<Loader2 class="size-4 animate-spin text-muted-foreground" />
			<span>Loading...</span>
		</div>
	</div>
{/if}
