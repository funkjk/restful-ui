<script lang="ts">
	import { Tabs as TabsPrimitive } from "bits-ui";
	import type { Snippet } from "svelte";
	import { cn } from "$lib/utils/cn";

	let {
		value,
		class: className = "",
		children,
	}: {
		value: string;
		class?: string;
		children?: Snippet;
	} = $props();
</script>

<TabsPrimitive.Content
	{value}
	class={cn(
		"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
		className,
	)}
>
	{@render children?.()}
</TabsPrimitive.Content>
