<script lang="ts">
	import { Tabs as TabsPrimitive } from "bits-ui";
	import type { Snippet } from "svelte";
	import { cn } from "$lib/utils/cn";

	let {
		class: className = "",
		children,
	}: {
		class?: string;
		children?: Snippet;
	} = $props();
</script>

<TabsPrimitive.List
	class={cn(
		"inline-flex items-center gap-1 overflow-x-auto rounded-lg border border-border bg-muted/60 p-1 text-muted-foreground max-w-full",
		className,
	)}
>
	{@render children?.()}
</TabsPrimitive.List>
