<script lang="ts" module>
	import { tv, type VariantProps } from "tailwind-variants";

	export const buttonVariants = tv({
		base: "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer",
		variants: {
			variant: {
				default: "bg-primary text-primary-foreground hover:bg-primary/90",
				secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
				outline: "border border-border bg-card text-foreground hover:bg-accent hover:text-accent-foreground",
				ghost: "text-foreground hover:bg-accent hover:text-accent-foreground",
				destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
				link: "text-foreground underline-offset-4 hover:underline",
			},
			size: {
				default: "h-9 px-3.5 py-2",
				sm: "h-8 rounded-md px-2.5 text-xs",
				lg: "h-10 rounded-md px-5",
				icon: "h-9 w-9",
				"icon-sm": "h-8 w-8",
			},
		},
		defaultVariants: {
			variant: "default",
			size: "default",
		},
	});

	export type ButtonVariant = VariantProps<typeof buttonVariants>["variant"];
	export type ButtonSize = VariantProps<typeof buttonVariants>["size"];
</script>

<script lang="ts">
	import type { Snippet } from "svelte";
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from "svelte/elements";
	import { cn } from "$lib/utils/cn";

	type Props = {
		variant?: ButtonVariant;
		size?: ButtonSize;
		class?: string;
		href?: string;
		children?: Snippet;
	} & Omit<HTMLButtonAttributes, "class"> &
		Omit<HTMLAnchorAttributes, "class">;

	let {
		variant = "default",
		size = "default",
		class: className = "",
		href = undefined,
		type = "button",
		children,
		...rest
	}: Props = $props();
</script>

{#if href}
	<a
		{href}
		class={cn(buttonVariants({ variant, size }), className)}
		{...rest}
	>
		{@render children?.()}
	</a>
{:else}
	<button
		{type}
		class={cn(buttonVariants({ variant, size }), className)}
		{...rest}
	>
		{@render children?.()}
	</button>
{/if}
