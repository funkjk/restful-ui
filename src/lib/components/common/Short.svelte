<script lang="ts">
	let {
		value,
		length = 80,
	}: {
		value: any;
		length?: number;
	} = $props();

	let expanded = $state(false);

	const kind = $derived.by(() => {
		if (Array.isArray(value)) return "array";
		if (typeof value === "object" && value !== null) return "object";
		return "string";
	});

	const text = $derived.by(() => {
		if (kind === "array" || kind === "object") {
			return JSON.stringify(value);
		}
		return String(value ?? "");
	});

	const isTruncated = $derived(
		kind === "object" || kind === "array" || text.length > length,
	);
</script>

{#if isTruncated}
	<button
		type="button"
		onclick={() => (expanded = !expanded)}
		title={text}
		class="inline text-left font-inherit text-inherit hover:underline cursor-pointer break-all"
	>
		{#if expanded}
			<span class="font-mono text-xs whitespace-pre-wrap break-all">{text}</span>
		{:else if kind === "array"}
			<span class="inline-flex items-center rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
				[{Array.isArray(value) ? `${value.length} items` : "array"}]
			</span>
		{:else if kind === "object"}
			<span class="inline-flex items-center rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
				{"{object}"}
			</span>
		{:else}
			{text.substring(0, length)}…
		{/if}
	</button>
{:else}
	<span class="break-words">{text}</span>
{/if}
