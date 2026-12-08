<script lang="ts">
	import { History } from "@lucide/svelte";
	import type { CacheBodyParameter } from "$lib/restful/BuiltInPlugins";
	import type { RestfulOperation } from "$lib/restful/RestfulOperation";
	import { Button } from "$lib/components/ui/button";
	import { Checkbox } from "$lib/components/ui/checkbox";
	import {
		Dialog,
		DialogContent,
		DialogFooter,
		DialogHeader,
		DialogTitle,
	} from "$lib/components/ui/dialog";

	let {
		histories = [],
		currentOperation,
		value,
		onselect,
	}: {
		histories?: CacheBodyParameter[];
		currentOperation: RestfulOperation;
		value: any;
		onselect?: (bodyParameter: any) => void;
	} = $props();

	let open = $state(false);
	let onlySamePathFilter = $state(false);

	const pathParameters = $derived(currentOperation.getPathParameters());
	const filteredHistories = $derived(
		histories.filter((history) => {
			return (
				!onlySamePathFilter ||
				pathParameters.every(
					(param) =>
						history.additionalParameter &&
						history.additionalParameter[param] == value[param],
				)
			);
		}),
	);
	const pathParameterValues = $derived(
		pathParameters.map((param) => value?.[param]).filter(Boolean),
	);

	function select(bodyParameter: any) {
		onselect?.(bodyParameter);
		open = false;
	}
</script>

<Button
	variant="outline"
	size="sm"
	class="h-8 gap-1.5 text-xs"
	onclick={() => (open = true)}
	disabled={histories.length === 0}
	data-testid="histories-button"
>
	<History class="size-3.5" />
	<span>History ({histories.length})</span>
</Button>

<Dialog bind:open>
	<DialogContent class="max-w-2xl">
		<DialogHeader>
			<DialogTitle>Body History</DialogTitle>
		</DialogHeader>

		{#if pathParameterValues.length > 0}
			<Checkbox
				bind:checked={onlySamePathFilter}
				label={`Only same path (${pathParameterValues.join(", ")})`}
				class="text-xs"
			/>
		{/if}

		{#if filteredHistories.length === 0}
			<div class="py-6 text-center text-xs text-muted-foreground">
				No matching body histories found.
			</div>
		{:else}
			<div class="flex max-h-[55dvh] flex-col gap-2 overflow-y-auto">
				{#each filteredHistories as history, idx (idx)}
					<button
						type="button"
						onclick={() => select(history.bodyParameter)}
						class="flex flex-col gap-1.5 rounded-lg border border-border bg-background/60 p-3 text-left transition-colors hover:border-foreground/30 hover:bg-accent/50 cursor-pointer"
					>
						{#if pathParameters.length > 0}
							<div class="flex flex-wrap gap-1.5">
								{#each pathParameters as param (param)}
									{#if history.additionalParameter?.[param]}
										<span class="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
											{param}={history.additionalParameter[param]}
										</span>
									{/if}
								{/each}
							</div>
						{/if}
						<pre class="m-0 max-h-28 overflow-hidden font-mono text-xs text-foreground whitespace-pre-wrap break-all">{history.bodyParameter}</pre>
					</button>
				{/each}
			</div>
		{/if}

		<DialogFooter>
			<Button variant="outline" onclick={() => (open = false)}>Close</Button>
		</DialogFooter>
	</DialogContent>
</Dialog>
