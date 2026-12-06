<script lang="ts">
	import { Monitor, Moon, Sun } from "@lucide/svelte";
	import {
		cycleThemePreference,
		themePreference,
		type ThemePreference,
	} from "$lib/stores/theme";
	import { Button } from "$lib/components/ui/button";
	import { cn } from "$lib/utils/cn";

	let { class: className = "" }: { class?: string } = $props();

	const labels: Record<ThemePreference, string> = {
		system: "Theme: System (click to switch)",
		light: "Theme: Light (click to switch)",
		dark: "Theme: Dark (click to switch)",
	};
</script>

<Button
	variant="ghost"
	size="icon"
	class={cn("h-9 w-9", className)}
	onclick={cycleThemePreference}
	title={labels[$themePreference]}
	aria-label={labels[$themePreference]}
	data-testid="theme-toggle"
>
	{#if $themePreference === "light"}
		<Sun class="size-4" />
	{:else if $themePreference === "dark"}
		<Moon class="size-4" />
	{:else}
		<Monitor class="size-4" />
	{/if}
</Button>
