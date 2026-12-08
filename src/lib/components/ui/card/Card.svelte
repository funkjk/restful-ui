<script lang="ts">
	import type { Snippet } from "svelte";
	import type { HTMLAttributes } from "svelte/elements";
	import { cn } from "$lib/utils/cn";

	type Props = Omit<HTMLAttributes<HTMLDivElement>, "class"> & {
		class?: string;
		children?: Snippet;
	};

	let { class: className = "", children, ...rest }: Props = $props();
</script>

<div
	class={cn(
		"rounded-lg border border-border bg-card text-card-foreground shadow-2xs",
		className,
	)}
	{...rest}
>
	{@render children?.()}
</div>
