<script lang="ts">
	import { CardType } from "$lib/utils/utils";
	import VirtualList from "@sveltejs/svelte-virtual-list";
	import { Check, ChevronDown, Copy, WrapText } from "@lucide/svelte";
	import { notifyMessage } from "$lib/stores/ui";

	let {
		data = null,
		title = "JSON",
		open = false,
		type = CardType.NORMAL,
	}: {
		data?: any;
		title?: string;
		open?: boolean;
		type?: CardType;
	} = $props();

	let openState = $state(false);
	let wrapLines = $state(true);
	let copied = $state(false);

	$effect(() => {
		openState = open;
	});

	const lines = $derived.by(() => {
		if (!data || !openState) {
			return [];
		}
		return JSON.stringify(data, null, 2).split("\n");
	});

	async function copy(event: MouseEvent) {
		event.stopPropagation();
		const text = JSON.stringify(data, null, 2);
		await navigator.clipboard.writeText(text);
		copied = true;
		notifyMessage.notify("Copied JSON");
		setTimeout(() => {
			copied = false;
		}, 1500);
	}

	const borderClass = $derived(
		type === CardType.ERROR
			? "border-destructive/50"
			: type === CardType.WARNING
				? "border-amber-500/50"
				: "border-border",
	);
	const headerAccent = $derived(
		type === CardType.ERROR
			? "bg-destructive/10 text-destructive"
			: type === CardType.WARNING
				? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
				: "bg-muted/40 text-foreground",
	);
</script>

{#if data !== null && data !== undefined}
	<div class="rounded-lg border {borderClass} bg-card overflow-hidden">
		<div class="flex items-center justify-between gap-2 px-3 py-2 {headerAccent}">
			<button
				type="button"
				onclick={() => (openState = !openState)}
				aria-expanded={openState}
				class="flex flex-1 min-w-0 items-center gap-2 text-left text-xs font-semibold cursor-pointer"
			>
				<ChevronDown
					class="size-4 shrink-0 text-muted-foreground transition-transform duration-150 {openState ? '' : '-rotate-90'}"
				/>
				<span class="truncate">{title}</span>
				{#if openState}
					<span class="font-mono text-[11px] font-normal text-muted-foreground">
						({lines.length} lines)
					</span>
				{/if}
			</button>

			<div class="flex items-center gap-1 shrink-0">
				{#if openState}
					<button
						type="button"
						onclick={() => (wrapLines = !wrapLines)}
						title={wrapLines ? "Disable line wrap" : "Enable line wrap"}
						aria-label={wrapLines ? "Disable line wrap" : "Enable line wrap"}
						class="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground cursor-pointer {wrapLines ? 'bg-accent/70 text-foreground' : ''}"
					>
						<WrapText class="size-3.5" />
					</button>
				{/if}
				<button
					type="button"
					onclick={copy}
					title="Copy JSON"
					aria-label="Copy JSON"
					class="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground cursor-pointer"
				>
					{#if copied}
						<Check class="size-3.5 text-emerald-600" />
					{:else}
						<Copy class="size-3.5" />
					{/if}
				</button>
			</div>
		</div>

		{#if openState}
			<div class="border-t border-border bg-background/70 p-2 font-mono text-xs leading-5 text-foreground {wrapLines ? 'whitespace-pre-wrap break-all' : 'whitespace-pre overflow-x-auto'}">
				<VirtualList let:item height="420px" items={lines}>
					<div class="px-1">{item}</div>
				</VirtualList>
			</div>
		{/if}
	</div>
{/if}
