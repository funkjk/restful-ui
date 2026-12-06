<script lang="ts">
	import type { Component, Snippet } from "svelte";
	import dayjs from "dayjs";
	import {
		ArrowLeft,
		ArrowRight,
		Columns3,
		EyeOff,
		MoreVertical,
		UnfoldHorizontal,
		FoldHorizontal,
	} from "@lucide/svelte";
	import {
		convertToDataTableHeaders,
		DisplayType,
		type DisplayTypes,
		type DataTableHeaderColumn,
	} from "$lib/utils/utils";
	import {
		ObjectArray,
		ColumnDefinition,
		type SelectedRoot,
		MoveDirection,
		moveSelected,
	} from "$lib/utils/object-array";
	import Short from "./Short.svelte";
	import { Button } from "$lib/components/ui/button";
	import {
		DropdownMenu,
		DropdownMenuContent,
		DropdownMenuItem,
		DropdownMenuLabel,
		DropdownMenuSeparator,
		DropdownMenuTrigger,
	} from "$lib/components/ui/dropdown-menu";

	let {
		columnView = $bindable({} as { [key: string]: Component<any> }),
		items,
		displayTypes = $bindable({} as DisplayTypes),
		selectedColumns = $bindable({ selected: [] } as SelectedRoot),
		tableOperation,
		paginate,
	}: {
		columnView?: { [key: string]: Component<any> };
		items: Record<string, any>[];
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
	const headers = $derived(convertToDataTableHeaders(objectArray, selectedColumns));
	const hiddenColumns = $derived(
		objectArray
			.getFlattenDefinitons()
			.filter((e) => !e.isShowed(selectedColumns))
			.filter((e) => !e.parentColumn || e.parentColumn?.isShowed(selectedColumns)),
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
			} catch (e) {
				console.error(e);
				ret = "timestamp format error " + ret;
			}
		}
		return ret;
	}

	function deselect(header: DataTableHeaderColumn) {
		selectedColumns = objectArray.deselect(
			selectedColumns,
			header.definition!.getKey(),
		);
	}

	function changeDataType(
		header: DataTableHeaderColumn,
		displayType: DisplayType,
	) {
		const propertyName = header.definition!.getKey().join(".");
		if (displayType !== DisplayType.DEFAULT) {
			displayTypes = { ...displayTypes, [propertyName]: displayType };
		} else {
			displayTypes = Object.entries(displayTypes)
				.filter(([prop]) => prop !== propertyName)
				.reduce((prev, [prop, val]) => ({ ...prev, [prop]: val }), {});
		}
	}

	function move(header: DataTableHeaderColumn, direction: MoveDirection) {
		const key = header.definition!.getKey();
		selectedColumns = moveSelected(selectedColumns, key, direction);
	}

	function expandShrink(header: DataTableHeaderColumn) {
		if (header.definition?.isExpanded(selectedColumns)) {
			selectedColumns = objectArray.expand(
				selectedColumns,
				header.definition!.getKey(),
			);
		} else {
			selectedColumns = objectArray.shrink(
				selectedColumns,
				header.definition!.getKey(),
			);
		}
	}

	function selectHiddenItem(column: ColumnDefinition) {
		selectedColumns = objectArray.select(selectedColumns, column.getKey());
	}

	function formatDisplayTypeLabel(dataType: DisplayType): string {
		if (dataType === DisplayType.LONG_STING) return "Long text";
		if (dataType === DisplayType.TIMESTAMP) return "Timestamp";
		return "Default";
	}
</script>

<div class="flex flex-col gap-2.5">
	{#if tableOperation || hiddenColumns.length > 0}
		<div class="flex flex-wrap items-center justify-between gap-2">
			<div class="flex flex-1 flex-wrap items-center gap-2 min-w-0">
				{#if tableOperation}
					{@render tableOperation()}
				{/if}
			</div>

			{#if hiddenColumns.length > 0}
				<DropdownMenu>
					<DropdownMenuTrigger>
						{#snippet child({ props })}
							<Button
								variant="outline"
								size="sm"
								class="h-8 gap-1.5 text-xs shrink-0"
								{...props}
							>
								<Columns3 class="size-3.5" />
								<span>Hidden ({hiddenColumns.length})</span>
							</Button>
						{/snippet}
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" class="w-56">
						<DropdownMenuLabel>Restore hidden column</DropdownMenuLabel>
						<DropdownMenuSeparator />
						{#each hiddenColumns as column (column.getKey().join("."))}
							<DropdownMenuItem onSelect={() => selectHiddenItem(column)}>
								<span class="font-mono text-xs truncate">{column.getKey().join(".")}</span>
							</DropdownMenuItem>
						{/each}
					</DropdownMenuContent>
				</DropdownMenu>
			{/if}
		</div>
	{/if}

	<div class="w-full overflow-x-auto rounded-lg border border-border bg-card">
		<table class="w-full border-collapse text-left text-xs">
			<thead class="border-b border-border bg-muted/50 text-muted-foreground">
				{#each headers as headerRow, rowIdx (rowIdx)}
					<tr class="border-b border-border/60 last:border-b-0">
						{#each headerRow as header, colIdx (colIdx)}
							<th class="px-3 py-2 font-medium whitespace-nowrap align-middle">
								{#if header.dummyFlag === false && header.definition}
									<div class="inline-flex items-center gap-1">
										<span class="font-mono text-[11px] font-semibold text-foreground">
											{header.definition.name}
										</span>

										{#if header.definition.isExpandable()}
											{@const isExpanded = header.definition.isExpanded(selectedColumns)}
											<button
												type="button"
												onclick={() => expandShrink(header)}
												title={isExpanded ? "Expand nested object" : "Collapse nested object"}
												aria-label={isExpanded ? "Expand nested object" : "Collapse nested object"}
												class="inline-flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
											>
												{#if isExpanded}
													<UnfoldHorizontal class="size-3.5" />
												{:else}
													<FoldHorizontal class="size-3.5" />
												{/if}
											</button>
										{/if}

										{#if selectedColumns.selected.length > 1}
											<DropdownMenu>
												<DropdownMenuTrigger>
													{#snippet child({ props })}
														<button
															type="button"
															{...props}
															aria-label={`Column options for ${header.definition?.name}`}
															class="inline-flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
														>
															<MoreVertical class="size-3.5" />
														</button>
													{/snippet}
												</DropdownMenuTrigger>
												<DropdownMenuContent align="start" class="w-44">
													<DropdownMenuLabel>Reorder</DropdownMenuLabel>
													{#each Object.values(MoveDirection) as direction (direction)}
														<DropdownMenuItem onSelect={() => move(header, direction)}>
															{#if direction === MoveDirection.LEFT}
																<ArrowLeft class="size-3.5 text-muted-foreground" />
																<span>Move left</span>
															{:else}
																<ArrowRight class="size-3.5 text-muted-foreground" />
																<span>Move right</span>
															{/if}
														</DropdownMenuItem>
													{/each}
													<DropdownMenuSeparator />
													<DropdownMenuItem onSelect={() => deselect(header)}>
														<EyeOff class="size-3.5 text-muted-foreground" />
														<span>Hide column</span>
													</DropdownMenuItem>
													{#if header.parentFlag === false}
														<DropdownMenuSeparator />
														<DropdownMenuLabel>Display format</DropdownMenuLabel>
														{#each Object.values(DisplayType) as dataType (dataType)}
															<DropdownMenuItem
																onSelect={() => changeDataType(header, dataType)}
															>
																<span>{formatDisplayTypeLabel(dataType)}</span>
															</DropdownMenuItem>
														{/each}
													{/if}
												</DropdownMenuContent>
											</DropdownMenu>
										{/if}
									</div>
								{/if}
							</th>
						{/each}
					</tr>
				{/each}
			</thead>
			<tbody class="divide-y divide-border/70">
				{#each items as item, itemIdx (itemIdx)}
					<tr class="transition-colors hover:bg-muted/40">
						{#each selectedColumnDefinition as column, colIdx (colIdx)}
							{@const displayType = getCellDisplayType(column)}
							{@const cellVal = getCellValue(item, column)}
							<td
								class="px-3 py-2 align-top text-foreground {displayType === DisplayType.LONG_STING ? 'min-w-60 max-w-md whitespace-normal break-words' : 'max-w-xs whitespace-nowrap'}"
							>
								{#if columnView[column.name]}
									{@const Component = columnView[column.name]}
									<Component value={cellVal} {item} column={column.name} />
								{:else if displayType === DisplayType.LONG_STING}
									<Short value={cellVal} length={400} />
								{:else}
									<Short value={cellVal} />
								{/if}
							</td>
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>

	{#if paginate}
		{@render paginate()}
	{/if}
</div>
