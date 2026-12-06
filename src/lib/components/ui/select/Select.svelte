<script lang="ts">
	import type { Snippet } from "svelte";
	import type { HTMLSelectAttributes } from "svelte/elements";
	import { ChevronDown } from "@lucide/svelte";
	import { cn } from "$lib/utils/cn";

	type Props = Omit<HTMLSelectAttributes, "class" | "value"> & {
		value?: string | number | null;
		class?: string;
		children?: Snippet;
	};

	let {
		value = $bindable(""),
		class: className = "",
		children,
		...rest
	}: Props = $props();
</script>

<div class="relative inline-flex w-full items-center">
	<select
		bind:value
		class={cn(
			"flex h-9 w-full appearance-none rounded-md border border-input bg-card pl-3 pr-8 py-1.5 text-base md:text-sm text-foreground shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
			className,
		)}
		{...rest}
	>
		{@render children?.()}
	</select>
	<ChevronDown
		class="pointer-events-none absolute right-2.5 size-4 text-muted-foreground"
	/>
</div>
