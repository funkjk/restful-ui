<script lang="ts">
	import { Popover as PopoverPrimitive } from "bits-ui";
	import type { Snippet } from "svelte";
	import { cn } from "$lib/utils/cn";

	let {
		align = "center",
		side = "bottom",
		sideOffset = 6,
		class: className = "",
		children,
	}: {
		align?: "start" | "center" | "end";
		side?: "top" | "right" | "bottom" | "left";
		sideOffset?: number;
		class?: string;
		children?: Snippet;
	} = $props();
</script>

<PopoverPrimitive.Portal>
	<PopoverPrimitive.Content
		{align}
		{side}
		{sideOffset}
		class={cn(
			"z-50 w-72 max-w-[calc(100vw-1.5rem)] rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-md outline-none",
			className,
		)}
	>
		{@render children?.()}
	</PopoverPrimitive.Content>
</PopoverPrimitive.Portal>
