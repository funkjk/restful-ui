<script lang="ts">
	import { cn } from "$lib/utils/cn";
	import { getHttpMethodStyle } from "$lib/utils/httpMethodStyle";

	let {
		method,
		active = false,
		size = "sm",
		class: className = "",
	}: {
		method: string;
		active?: boolean;
		size?: "xs" | "sm";
		class?: string;
	} = $props();

	const style = $derived(getHttpMethodStyle(method));
</script>

<span
	class={cn(
		"inline-flex items-center justify-center rounded border font-mono font-semibold uppercase tracking-wide whitespace-nowrap",
		size === "xs" ? "px-1.5 py-0.5 text-[10px] leading-none" : "px-2 py-0.5 text-xs leading-tight",
		active ? style.activeBg : style.badge,
		className,
	)}
>
	{method}
</span>
