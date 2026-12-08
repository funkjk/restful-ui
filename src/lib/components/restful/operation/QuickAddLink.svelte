<script lang="ts">
	import { Link2 } from "@lucide/svelte";
	import { get } from "svelte/store";
	import type { RestfulOperation } from "$lib/restful/RestfulOperation";
	import type { RestfulComponentConfig } from "$lib/restful/RestfulInterfaces";
	import { notifyMessage } from "$lib/stores/ui";
	import { createLinkMapping } from "$lib/types/link-mapping";
	import {
		extractPathPrefixCandidates,
		getAvailableTargetParams,
		getBoundParams,
		migrateLinkMappings,
	} from "$lib/restful/linkMapping";
	import { isPlainRecord } from "$lib/restful/responseDetail";
	import { Button } from "$lib/components/ui/button";
	import { Select } from "$lib/components/ui/select";
	import {
		Dialog,
		DialogContent,
		DialogDescription,
		DialogFooter,
		DialogHeader,
		DialogTitle,
	} from "$lib/components/ui/dialog";

	let {
		config,
		currentOperation,
		response,
	}: {
		config: RestfulComponentConfig;
		currentOperation: RestfulOperation;
		response: unknown;
	} = $props();

	let open = $state(false);
	let selectedColumn = $state("");
	let selectedTargetPath = $state("");
	let selectedTargetParam = $state("");

	const columnOptions = $derived.by(() => {
		const keys = new Set<string>();
		if (Array.isArray(response) && response.length > 0) {
			for (const item of response) {
				if (isPlainRecord(item)) {
					for (const key of Object.keys(item)) {
						keys.add(key);
					}
				}
			}
		} else if (isPlainRecord(response)) {
			for (const key of Object.keys(response)) {
				keys.add(key);
			}
		}
		return Array.from(keys).sort();
	});

	const targetPathOptions = $derived.by(() => {
		const paths = Object.keys(currentOperation.document.paths ?? {});
		return extractPathPrefixCandidates(paths);
	});

	const boundParams = $derived(getBoundParams(currentOperation.parameters));

	const availableTargetParams = $derived.by(() => {
		if (!selectedTargetPath) return [];
		return getAvailableTargetParams(selectedTargetPath, boundParams);
	});

	$effect(() => {
		if (columnOptions.length > 0 && !columnOptions.includes(selectedColumn)) {
			selectedColumn = columnOptions[0];
		}
	});

	$effect(() => {
		if (targetPathOptions.length > 0 && !targetPathOptions.includes(selectedTargetPath)) {
			selectedTargetPath = targetPathOptions[0];
		}
	});

	$effect(() => {
		if (availableTargetParams.length > 0) {
			if (!availableTargetParams.includes(selectedTargetParam)) {
				selectedTargetParam = availableTargetParams[0];
			}
		} else {
			selectedTargetParam = "";
		}
	});

	function addLink() {
		if (!selectedColumn || !selectedTargetPath || !selectedTargetParam) {
			notifyMessage.notify("Select column, target path prefix, and target param");
			return;
		}
		const mapping = createLinkMapping({
			sourcePath: currentOperation.path,
			sourceMethod: currentOperation.method ?? "get",
			column: selectedColumn,
			targetPath: selectedTargetPath,
			targetParam: selectedTargetParam,
		});
		const existing = migrateLinkMappings(get(config.storage.linkMappings));
		config.storage.linkMappings.set([...existing, mapping]);
		notifyMessage.notify("Link added");
		open = false;
	}
</script>

{#if columnOptions.length > 0 && targetPathOptions.length > 0}
	<Button
		variant="outline"
		size="sm"
		class="h-8 gap-1.5 text-xs shrink-0"
		onclick={() => (open = true)}
		data-testid="quick-add-link-trigger"
	>
		<Link2 class="size-3.5" />
		<span>Add link</span>
	</Button>

	<Dialog bind:open>
		<DialogContent>
			<DialogHeader>
				<DialogTitle>Quick Add Link</DialogTitle>
				<DialogDescription>
					Connect a response field to another path prefix without editing the OpenAPI document.
				</DialogDescription>
			</DialogHeader>

			<div class="flex flex-col gap-3">
				<div class="flex flex-col gap-1">
					<label for="qal-column" class="text-xs font-medium text-muted-foreground">
						Column / Field
					</label>
					<Select id="qal-column" bind:value={selectedColumn}>
						{#each columnOptions as col (col)}
							<option value={col}>{col}</option>
						{/each}
					</Select>
				</div>

				<div class="flex flex-col gap-1">
					<label for="qal-target-path" class="text-xs font-medium text-muted-foreground">
						Target path prefix
					</label>
					<Select id="qal-target-path" bind:value={selectedTargetPath}>
						{#each targetPathOptions as prefix (prefix)}
							<option value={prefix}>{prefix}</option>
						{/each}
					</Select>
				</div>

				{#if availableTargetParams.length > 0}
					<div class="flex flex-col gap-1">
						<label for="qal-target-param" class="text-xs font-medium text-muted-foreground">
							Target param
						</label>
						<Select id="qal-target-param" bind:value={selectedTargetParam}>
							{#each availableTargetParams as param (param)}
								<option value={param}>{param}</option>
							{/each}
						</Select>
					</div>
				{:else}
					<p class="text-xs text-muted-foreground">
						No linkable placeholder for the current operation context.
					</p>
				{/if}
			</div>

			<DialogFooter>
				<Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
				<Button onclick={addLink} disabled={!selectedTargetParam}>Add link</Button>
			</DialogFooter>
		</DialogContent>
	</Dialog>
{/if}
