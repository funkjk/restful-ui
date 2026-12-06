<script lang="ts">
	import type { Component } from "svelte";
	import { Check, ChevronRight, Copy } from "@lucide/svelte";
	import { extractDetailEntries, isPlainRecord } from "$lib/restful/responseDetail";
	import ResourceDetailView from "./ResourceDetailView.svelte";
	import { notifyMessage } from "$lib/stores/ui";

	let {
		data,
		columnView = {},
		depth = 0,
	}: {
		data: Record<string, unknown>;
		columnView?: { [key: string]: Component<any> };
		depth?: number;
	} = $props();

	const entries = $derived(extractDetailEntries(data));
	let expandedKeys = $state<Record<string, boolean>>({});
	let copiedKey = $state<string | null>(null);

	function toggleExpand(key: string) {
		expandedKeys = {
			...expandedKeys,
			[key]: !expandedKeys[key],
		};
	}

	async function copyValue(key: string, value: unknown) {
		const text =
			typeof value === "object" && value !== null
				? JSON.stringify(value, null, 2)
				: String(value ?? "");
		await navigator.clipboard.writeText(text);
		copiedKey = key;
		notifyMessage.notify(`Copied ${key}`);
		setTimeout(() => {
			if (copiedKey === key) {
				copiedKey = null;
			}
		}, 1400);
	}
</script>

<div
	class="{depth === 0 ? 'rounded-lg border border-border bg-card overflow-hidden' : 'rounded-md border border-border/70 bg-background/60 overflow-hidden mt-1.5'}"
	data-testid={depth === 0 ? "resource-detail-view" : undefined}
>
	{#if entries.length === 0}
		<div class="px-4 py-6 text-center text-xs text-muted-foreground">
			Empty object
		</div>
	{:else}
		<dl class="m-0 divide-y divide-border/70">
			{#each entries as entry (entry.key)}
				{@const isLinkField = depth === 0 && Boolean(columnView[entry.key])}
				{@const isNestedExpanded = Boolean(expandedKeys[entry.key])}
				<div class="group flex flex-col gap-1 px-3.5 py-2.5 sm:grid sm:grid-cols-[minmax(9rem,14rem)_1fr] sm:items-start sm:gap-4">
					<dt class="flex items-center justify-between gap-2 font-mono text-xs font-medium text-muted-foreground break-all">
						<span>{entry.key}</span>
					</dt>
					<dd class="m-0 flex min-w-0 items-start justify-between gap-2 text-sm text-foreground">
						<div class="min-w-0 flex-1">
							{#if isLinkField}
								{@const Component = columnView[entry.key]}
								<Component value={entry.value} item={data} column={entry.key} />
							{:else if entry.kind === "null"}
								<span class="font-mono text-xs text-muted-foreground">null</span>
							{:else if entry.kind === "object" && isPlainRecord(entry.value)}
								<button
									type="button"
									onclick={() => toggleExpand(entry.key)}
									aria-expanded={isNestedExpanded}
									class="inline-flex items-center gap-1 rounded-md border border-border bg-muted/50 px-2 py-0.5 font-mono text-xs text-foreground hover:bg-accent cursor-pointer"
								>
									<ChevronRight
										class="size-3.5 text-muted-foreground transition-transform {isNestedExpanded ? 'rotate-90' : ''}"
									/>
									<span>{entry.preview}</span>
								</button>
								{#if isNestedExpanded}
									<ResourceDetailView data={entry.value} depth={depth + 1} />
								{/if}
							{:else if entry.kind === "array" && Array.isArray(entry.value)}
								<button
									type="button"
									onclick={() => toggleExpand(entry.key)}
									aria-expanded={isNestedExpanded}
									class="inline-flex items-center gap-1 rounded-md border border-border bg-muted/50 px-2 py-0.5 font-mono text-xs text-foreground hover:bg-accent cursor-pointer"
								>
									<ChevronRight
										class="size-3.5 text-muted-foreground transition-transform {isNestedExpanded ? 'rotate-90' : ''}"
									/>
									<span>{entry.preview}</span>
								</button>
								{#if isNestedExpanded}
									{#if entry.value.length === 0}
										<div class="mt-1.5 text-xs text-muted-foreground font-mono">[]</div>
									{:else}
										<ul class="m-0 mt-1.5 flex list-none flex-col gap-1.5 p-0">
											{#each entry.value as itemVal, idx (idx)}
												<li class="rounded-md border border-border/60 bg-background/60 px-2.5 py-1.5 text-xs">
													{#if isPlainRecord(itemVal)}
														<div class="mb-1 font-mono text-[10px] text-muted-foreground">
															[{idx}]
														</div>
														<ResourceDetailView data={itemVal} depth={depth + 1} />
													{:else}
														<span class="font-mono break-all">{String(itemVal ?? "null")}</span>
													{/if}
												</li>
											{/each}
										</ul>
									{/if}
								{/if}
							{:else}
								<span class="break-words whitespace-pre-wrap">{entry.preview}</span>
							{/if}
						</div>

						{#if entry.kind !== "null"}
							<button
								type="button"
								onclick={() => copyValue(entry.key, entry.value)}
								title={`Copy ${entry.key}`}
								aria-label={`Copy ${entry.key}`}
								class="inline-flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground opacity-70 transition-opacity hover:bg-accent hover:text-foreground sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100 cursor-pointer"
							>
								{#if copiedKey === entry.key}
									<Check class="size-3.5 text-emerald-600" />
								{:else}
									<Copy class="size-3.5" />
								{/if}
							</button>
						{/if}
					</dd>
				</div>
			{/each}
		</dl>
	{/if}
</div>
