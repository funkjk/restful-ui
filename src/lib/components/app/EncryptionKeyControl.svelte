<script lang="ts">
	import { KeyRound } from "@lucide/svelte";
	import {
		encryptionKey,
		openEncryptionKeyDialog,
	} from "$lib/stores/encryptionKey";
	import { Button } from "$lib/components/ui/button";
	import { cn } from "$lib/utils/cn";

	let { class: className = "" }: { class?: string } = $props();

	const hasKey = $derived(Boolean($encryptionKey));
</script>

<Button
	variant="ghost"
	size="icon"
	class={cn("relative h-9 w-9", className)}
	onclick={openEncryptionKeyDialog}
	title={hasKey
		? "Encryption Key: Saved in browser (click to manage)"
		: "Encryption Key: Not set (click to configure)"}
	aria-label={hasKey
		? "Manage saved encryption key"
		: "Configure encryption key"}
	data-testid="encryption-key-control"
>
	<KeyRound class="size-4" />
	{#if hasKey}
		<span
			class="absolute right-1.5 top-1.5 size-2 rounded-full bg-emerald-500 ring-2 ring-card"
			aria-hidden="true"
		></span>
	{/if}
</Button>
