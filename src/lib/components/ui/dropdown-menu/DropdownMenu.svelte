<script lang="ts">
	import { DropdownMenu as MenuPrimitive } from "bits-ui";
	import type { Snippet } from "svelte";

	let {
		open = $bindable(false),
		onOpenChange,
		children,
	}: {
		open?: boolean;
		onOpenChange?: (open: boolean) => void;
		children?: Snippet;
	} = $props();
</script>

<MenuPrimitive.Root bind:open {onOpenChange}>
	{@render children?.()}
</MenuPrimitive.Root>
