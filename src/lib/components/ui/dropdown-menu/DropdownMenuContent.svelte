<script lang="ts">
	import { DropdownMenu as MenuPrimitive } from "bits-ui";
	import type { Snippet } from "svelte";
	import { cn } from "$lib/utils/cn";

	let {
		align = "start",
		side = "bottom",
		sideOffset = 4,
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

<MenuPrimitive.Portal>
	<MenuPrimitive.Content
		{align}
		{side}
		{sideOffset}
		class={cn(
			"z-50 min-w-44 max-w-[calc(100vw-1.5rem)] max-h-80 overflow-y-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md outline-none",
			className,
		)}
	>
		{@render children?.()}
	</MenuPrimitive.Content>
</MenuPrimitive.Portal>
