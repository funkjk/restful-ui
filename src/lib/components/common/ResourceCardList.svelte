<script lang="ts">
	import type { Component, Snippet } from "svelte";
	import dayjs from "dayjs";
	import { DisplayType, type DisplayTypes } from "$lib/utils/utils";
	import {
		ObjectArray,
		ColumnDefinition,
		type SelectedRoot,
	} from "$lib/utils/object-array";
	import Short from "./Short.svelte";

	let {
		items = [],
		columnView = {},
		displayTypes = $bindable({} as DisplayTypes),
		selectedColumns = $bindable({ selected: [] } as SelectedRoot),
		tableOperation,
		paginate,
	}: {
		items?: Record<string, any>[];
		columnView?: { [key: string]: Component<any> };
		displayTypes?: DisplayTypes;
		selectedColumns?: SelectedRoot;
		tableOperation?: Snippet;
		paginate?: Snippet;
	} = $props();

	const objectArray = $derived(new ObjectArray(items));

	$effect(() => {
		if (!selectedColumns.selected || selectedColumns.selected.length === 0) {
			selectedColumns = objectArray.initialSelectedColumns;
		}
	});

	const selectedColumnDefinition = $derived(
		objectArray.getSelectedColumnDefinition(selectedColumns),
	);

	function getCellDisplayType(column: ColumnDefinition): DisplayType {
		const propertyName = column.getKey().join(".");
		return displayTypes[propertyName] ?? DisplayType.DEFAULT;
	}

	function getCellValue(value: any, column: ColumnDefinition) {
		let ret = value;
		for (const prop of column.getKey()) {
			if (ret === null || ret === undefined || !(prop in ret)) {
				return undefined;
			}
			ret = ret[prop];
		}
		if (ret !== undefined && ret !== null && getCellDisplayType(column) === DisplayType.TIMESTAMP) {
			try {
				ret = dayjs(ret).toISOString();
			} catch {
				ret = "timestamp format error " + ret;
			}
		}
		return ret;
	}
</script>

<div class="flex flex-col gap-2.5" data-testid="resource-card-list">
	{#if tableOperation}
		<div class="flex flex-wrap items-center gap-2">
			{@render tableOperation()}
		</div>
	{/if}

	<div class="grid grid-cols-1 gap-2.5">
		{#each items as item, idx (idx)}
			<div class="rounded-lg border border-border bg-card p-3.5 shadow-2xs">
				<dl class="m-0 flex flex-col divide-y divide-border/50">
					{#each selectedColumnDefinition as column (column.getKey().join("."))}
						{@const cellVal = getCellValue(item, column)}
						{@const keyLabel = column.getKey().join(".")}
						{@const isLinkColumn = Boolean(columnView[column.name])}
						{@const displayType = getCellDisplayType(column)}
						<div class="flex flex-col gap-1 py-2 first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
							<dt class="shrink-0 font-mono text-[11px] font-medium text-muted-foreground">
								{keyLabel}
							</dt>
							<dd class="m-0 min-w-0 text-sm text-foreground break-words sm:text-right">
								{#if isLinkColumn}
									{@const Component = columnView[column.name]}
									<Component value={cellVal} {item} column={column.name} />
								{:else if cellVal === undefined || cellVal === null || cellVal === ""}
									<span class="font-mono text-xs text-muted-foreground">—</span>
								{:else if displayType === DisplayType.LONG_STING}
									<Short value={cellVal} length={300} />
								{:else}
									<Short value={cellVal} length={120} />
								{/if}
							</dd>
						</div>
					{/each}
				</dl>
			</div>
		{/each}
	</div>

	{#if paginate}
		{@render paginate()}
	{/if}
</div>
