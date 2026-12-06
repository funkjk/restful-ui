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

<div class={cn("flex flex-col gap-1.5 p-4", className)} {...rest}>
	{@render children?.()}
</div>
