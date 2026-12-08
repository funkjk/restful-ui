<script lang="ts" module>
	import { tv, type VariantProps } from "tailwind-variants";

	export const sheetVariants = tv({
		base: "fixed z-50 flex flex-col gap-3 bg-card text-card-foreground border-border shadow-xl focus:outline-none overflow-y-auto",
		variants: {
			side: {
				left: "inset-y-0 left-0 h-full w-[min(85vw,20rem)] border-r p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]",
				right: "inset-y-0 right-0 h-full w-[min(90vw,28rem)] border-l p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]",
				bottom: "inset-x-0 bottom-0 max-h-[85dvh] rounded-t-2xl border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]",
				top: "inset-x-0 top-0 max-h-[85dvh] rounded-b-2xl border-b p-4 pt-[max(1rem,env(safe-area-inset-top))]",
			},
		},
		defaultVariants: {
			side: "right",
		},
	});

	export type SheetSide = VariantProps<typeof sheetVariants>["side"];
</script>

<script lang="ts">
	import { Dialog as DialogPrimitive } from "bits-ui";
	import type { Snippet } from "svelte";
	import { X } from "@lucide/svelte";
	import { cn } from "$lib/utils/cn";

	let {
		side = "right",
		class: className = "",
		showClose = true,
		children,
	}: {
		side?: SheetSide;
		class?: string;
		showClose?: boolean;
		children?: Snippet;
	} = $props();
</script>

<DialogPrimitive.Portal>
	<DialogPrimitive.Overlay
		class="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px]"
	/>
	<DialogPrimitive.Content class={cn(sheetVariants({ side }), className)}>
		{#if side === "bottom"}
			<div class="mx-auto mb-1 h-1 w-10 shrink-0 rounded-full bg-border"></div>
		{/if}
		{@render children?.()}
		{#if showClose}
			<DialogPrimitive.Close
				aria-label="Close"
				class="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
			>
				<X class="size-4" />
			</DialogPrimitive.Close>
		{/if}
	</DialogPrimitive.Content>
</DialogPrimitive.Portal>
