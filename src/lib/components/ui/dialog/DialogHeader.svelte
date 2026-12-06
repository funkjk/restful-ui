<script lang="ts">
	import type { Snippet } from "svelte";
	import { cn } from "$lib/utils/cn";

	let { class: className = "", children }: { class?: string; children?: Snippet } = $props();
</script>

<div class={cn("flex flex-col gap-1.5 pr-7 text-left", className)}>
	{@render children?.()}
</div>
