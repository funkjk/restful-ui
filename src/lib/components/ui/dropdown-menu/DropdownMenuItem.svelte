<script lang="ts">
	import { DropdownMenu as MenuPrimitive } from "bits-ui";
	import type { Snippet } from "svelte";
	import { cn } from "$lib/utils/cn";

	let {
		disabled = false,
		onSelect,
		class: className = "",
		children,
	}: {
		disabled?: boolean;
		onSelect?: () => void;
		class?: string;
		children?: Snippet;
	} = $props();
</script>

<MenuPrimitive.Item
	{disabled}
	{onSelect}
	class={cn(
		"relative flex cursor-pointer select-none items-center gap-2 rounded-md px-2.5 py-1.5 text-sm outline-none transition-colors data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
		className,
	)}
>
	{@render children?.()}
</MenuPrimitive.Item>
