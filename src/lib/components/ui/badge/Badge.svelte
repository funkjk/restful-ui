<script lang="ts" module>
	import { tv, type VariantProps } from "tailwind-variants";

	export const badgeVariants = tv({
		base: "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium transition-colors whitespace-nowrap",
		variants: {
			variant: {
				default: "border-transparent bg-primary text-primary-foreground",
				secondary: "border-transparent bg-secondary text-secondary-foreground",
				outline: "border-border bg-transparent text-foreground",
				destructive: "border-transparent bg-destructive text-destructive-foreground",
			},
		},
		defaultVariants: {
			variant: "secondary",
		},
	});

	export type BadgeVariant = VariantProps<typeof badgeVariants>["variant"];
</script>

<script lang="ts">
	import type { Snippet } from "svelte";
	import type { HTMLAttributes } from "svelte/elements";
	import { cn } from "$lib/utils/cn";

	type Props = Omit<HTMLAttributes<HTMLSpanElement>, "class"> & {
		variant?: BadgeVariant;
		class?: string;
		children?: Snippet;
	};

	let {
		variant = "secondary",
		class: className = "",
		children,
		...rest
	}: Props = $props();
</script>

<span class={cn(badgeVariants({ variant }), className)} {...rest}>
	{@render children?.()}
</span>
