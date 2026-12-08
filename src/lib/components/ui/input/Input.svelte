<script lang="ts">
	import type { HTMLInputAttributes } from "svelte/elements";
	import { cn } from "$lib/utils/cn";

	type Props = Omit<HTMLInputAttributes, "class" | "value"> & {
		value?: string | number | null;
		class?: string;
	};

	let {
		value = $bindable(""),
		class: className = "",
		type = "text",
		...rest
	}: Props = $props();
</script>

<input
	{type}
	bind:value
	class={cn(
		"flex h-9 w-full rounded-md border border-input bg-card px-3 py-1.5 text-base md:text-sm text-foreground shadow-xs transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
		className,
	)}
	{...rest}
/>
