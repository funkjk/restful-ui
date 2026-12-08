<script lang="ts">
	import { Tooltip as TooltipPrimitive } from "bits-ui";
	import type { Snippet } from "svelte";
	import { cn } from "$lib/utils/cn";

	let {
		side = "top",
		sideOffset = 6,
		class: className = "",
		children,
	}: {
		side?: "top" | "right" | "bottom" | "left";
		sideOffset?: number;
		class?: string;
		children?: Snippet;
	} = $props();
</script>

<TooltipPrimitive.Portal>
	<TooltipPrimitive.Content
		{side}
		{sideOffset}
		class={cn(
			"z-50 rounded-md border border-border bg-popover px-2.5 py-1 text-xs text-popover-foreground shadow-sm",
			className,
		)}
	>
		{@render children?.()}
	</TooltipPrimitive.Content>
</TooltipPrimitive.Portal>
