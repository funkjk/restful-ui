<script lang="ts">
	import type { Snippet } from "svelte";
	import type { HTMLAttributes } from "svelte/elements";
	import { cn } from "$lib/utils/cn";

	type Props = Omit<HTMLAttributes<HTMLParagraphElement>, "class"> & {
		class?: string;
		children?: Snippet;
	};

	let { class: className = "", children, ...rest }: Props = $props();
</script>

<p class={cn("text-xs text-muted-foreground", className)} {...rest}>
	{@render children?.()}
</p>
