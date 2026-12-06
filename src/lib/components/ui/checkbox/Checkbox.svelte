<script lang="ts">
	import { Checkbox as CheckboxPrimitive } from "bits-ui";
	import { Check } from "@lucide/svelte";
	import { cn } from "$lib/utils/cn";

	let {
		checked = $bindable(false),
		disabled = false,
		id = undefined,
		name = undefined,
		onCheckedChange,
		class: className = "",
		label = "",
	}: {
		checked?: boolean;
		disabled?: boolean;
		id?: string;
		name?: string;
		onCheckedChange?: (checked: boolean) => void;
		class?: string;
		label?: string;
	} = $props();
</script>

<label
	class={cn(
		"inline-flex items-center gap-2 text-sm text-foreground select-none",
		disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
		className,
	)}
>
	<CheckboxPrimitive.Root
		bind:checked
		{disabled}
		{id}
		{name}
		{onCheckedChange}
		class="peer inline-flex size-4 shrink-0 items-center justify-center rounded border border-input bg-card text-primary-foreground shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=checked]:border-primary data-[state=checked]:bg-primary"
	>
		{#snippet children({ checked: isChecked })}
			{#if isChecked}
				<Check class="size-3 stroke-[3]" />
			{/if}
		{/snippet}
	</CheckboxPrimitive.Root>
	{#if label}
		<span>{label}</span>
	{/if}
</label>
