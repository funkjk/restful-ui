<script lang="ts">
	import { Collapsible as CollapsiblePrimitive } from "bits-ui";
	import type { Snippet } from "svelte";
	import { cn } from "$lib/utils/cn";

	let {
		open = $bindable(false),
		onOpenChange,
		disabled = false,
		class: className = "",
		children,
	}: {
		open?: boolean;
		onOpenChange?: (open: boolean) => void;
		disabled?: boolean;
		class?: string;
		children?: Snippet;
	} = $props();
</script>

<CollapsiblePrimitive.Root
	bind:open
	{onOpenChange}
	{disabled}
	class={cn("w-full", className)}
>
	{@render children?.()}
</CollapsiblePrimitive.Root>
