<script lang="ts">
	import { Dialog as DialogPrimitive } from "bits-ui";
	import type { Snippet } from "svelte";
	import { X } from "@lucide/svelte";
	import { cn } from "$lib/utils/cn";

	let {
		class: className = "",
		showClose = true,
		children,
	}: {
		class?: string;
		showClose?: boolean;
		children?: Snippet;
	} = $props();
</script>

<DialogPrimitive.Portal>
	<DialogPrimitive.Overlay
		class="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px]"
	/>
	<DialogPrimitive.Content
		class={cn(
			"fixed left-1/2 top-1/2 z-50 grid w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl border border-border bg-card p-5 text-card-foreground shadow-lg max-h-[85dvh] overflow-y-auto focus:outline-none",
			className,
		)}
	>
		{@render children?.()}
		{#if showClose}
			<DialogPrimitive.Close
				aria-label="Close"
				class="absolute right-3.5 top-3.5 inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
			>
				<X class="size-4" />
			</DialogPrimitive.Close>
		{/if}
	</DialogPrimitive.Content>
</DialogPrimitive.Portal>
