<script lang="ts">
	import { Tabs as TabsPrimitive } from "bits-ui";
	import type { Snippet } from "svelte";
	import { cn } from "$lib/utils/cn";

	let {
		value = $bindable(""),
		onValueChange,
		class: className = "",
		children,
	}: {
		value?: string;
		onValueChange?: (value: string) => void;
		class?: string;
		children?: Snippet;
	} = $props();
</script>

<TabsPrimitive.Root
	bind:value
	{onValueChange}
	class={cn("flex flex-col gap-3", className)}
>
	{@render children?.()}
</TabsPrimitive.Root>
