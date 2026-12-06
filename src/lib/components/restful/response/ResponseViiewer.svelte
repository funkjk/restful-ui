<script lang="ts">
	import { setContext } from "svelte";
	import { writable } from "svelte/store";
	import { Braces, FileText, Table2 } from "@lucide/svelte";
	import GeneralDataTable from "$lib/components/common/GeneralDataTable.svelte";
	import GeneralJsonCard from "$lib/components/common/GeneralJsonCard.svelte";
	import ResourceDetailView from "$lib/components/common/ResourceDetailView.svelte";
	import PathLinkColumn from "./PathLinkColumn.svelte";
	import SelectTableKey from "./SelectTableKey.svelte";
	import QuickAddLink from "../operation/QuickAddLink.svelte";
	import type { RestfulOperation } from "$lib/restful/RestfulOperation";
	import type { RestfulComponentConfig } from "$lib/restful/RestfulInterfaces";
	import type { SvelteCacheStore } from "$lib/adapters/svelte/RestfulSvelteAdapter";
	import { loadStoreValue, persistStoreValue } from "$lib/utils/ObjectStore";
	import type { SelectedRoot } from "$lib/utils/object-array";
	import { CardType, isTooBigByDepth, type DisplayTypes } from "$lib/utils/utils";
	import { findMappingsForOperation } from "$lib/restful/linkMapping";
	import { isPlainRecord } from "$lib/restful/responseDetail";

	let {
		config,
		currentOperation,
		response: responseProp,
		isErrorResponse: isErrorResponseProp,
	}: {
		config: RestfulComponentConfig;
		currentOperation: RestfulOperation;
		cacheStore?: SvelteCacheStore;
		response?: any;
		isErrorResponse?: boolean;
	} = $props();

	const response = $derived(responseProp ?? null);
	const isErrorResponse = $derived(isErrorResponseProp ?? false);

	const dataTableFilters = $derived(config.storage.dataTableFilters);
	const selectedTableKeys = $derived(config.storage.selectedTableKeys);
	const dataTableSelectedColumn = $derived(config.storage.dataTableSelectedColumn);
	const dataTableDisplayTypes = $derived(config.storage.dataTableDisplayTypes);
	const linkMappingsStore = $derived(config.storage.linkMappings);

	const columnView: Record<string, any> = $derived.by(() => {
		try {
			const pathColumnView: Record<string, any> = {};
			const op = currentOperation as any;
			const pathParameterNames = op.getPathParameterUnderTargetPath
				? op.getPathParameterUnderTargetPath()
				: [];
			for (const pathParam of pathParameterNames) {
				pathColumnView[pathParam] = PathLinkColumn;
			}
			const propertiesWithExtension =
				currentOperation.getPropertiesWithExtension("x-restfului-link");
			for (const column in propertiesWithExtension) {
				pathColumnView[column] = PathLinkColumn;
			}
			const userMappings = findMappingsForOperation(
				$linkMappingsStore,
				currentOperation.path,
				currentOperation.method ?? "get",
			);
			for (const mapping of userMappings) {
				pathColumnView[mapping.column] = PathLinkColumn;
			}
			return pathColumnView;
		} catch (error) {
			console.error("Error in columnView derived:", error);
			return {};
		}
	});

	const operationStore = writable<RestfulOperation>();
	$effect(() => {
		operationStore.set(currentOperation);
	});
	setContext("operationStore", operationStore);
	setContext("config", (() => config)());

	const key = $derived(`${currentOperation.method}:${currentOperation.path}`);
	let tableKey = $state("");
	let filter = $state("");
	let selectedColumns = $state<SelectedRoot>({ selected: [] });
	let displayTypes = $state<DisplayTypes>({});
	let hydratedKey = $state("");

	const arrayResponseItems = $derived.by(() => {
		if (!response) return null;
		let obj: any = response;
		if (tableKey) {
			tableKey
				.split(".")
				.filter((segment: string) => segment)
				.forEach((segment: string) => (obj = obj ? obj[segment] : null));
		}
		if (Array.isArray(obj) && obj.length > 0) {
			return obj;
		}
		return null;
	});

	const isSingleObject = $derived(
		!isErrorResponse && !arrayResponseItems && isPlainRecord(response),
	);

	let activeView = $state<"structured" | "json">("structured");

	$effect.pre(() => {
		tableKey = loadStoreValue(selectedTableKeys, key, "");
		filter = loadStoreValue(dataTableFilters, key, "");
		selectedColumns = loadStoreValue(dataTableSelectedColumn, key, { selected: [] });
		displayTypes = loadStoreValue(dataTableDisplayTypes, key, {});
		hydratedKey = key;
	});

	$effect(() => {
		if (hydratedKey !== key) return;
		persistStoreValue(selectedTableKeys, key, tableKey);
		persistStoreValue(dataTableFilters, key, filter);
		persistStoreValue(dataTableSelectedColumn, key, selectedColumns);
		persistStoreValue(dataTableDisplayTypes, key, displayTypes);
	});

	function selectTableKey(_key: string) {
		filter = "";
	}

	const hasStructuredView = $derived(
		Boolean(arrayResponseItems || isSingleObject),
	);
</script>

<div class="flex flex-col gap-3">
	<!-- Response Header Bar -->
	<div class="flex flex-wrap items-center justify-between gap-2">
		{#if hasStructuredView}
			<div class="inline-flex items-center rounded-md border border-border bg-muted/50 p-0.5">
				<button
					type="button"
					onclick={() => (activeView = "structured")}
					data-testid="response-tab-structured"
					class="inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors cursor-pointer {activeView === 'structured' ? 'bg-card text-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground'}"
				>
					{#if arrayResponseItems}
						<Table2 class="size-3.5" />
						<span>Resources ({arrayResponseItems.length})</span>
					{:else}
						<FileText class="size-3.5" />
						<span>Detail</span>
					{/if}
				</button>
				<button
					type="button"
					onclick={() => (activeView = "json")}
					data-testid="response-tab-json"
					class="inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors cursor-pointer {activeView === 'json' ? 'bg-card text-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground'}"
				>
					<Braces class="size-3.5" />
					<span>Raw JSON</span>
				</button>
			</div>
		{:else}
			<div class="text-xs font-semibold text-muted-foreground">Response</div>
		{/if}

		<div class="flex flex-wrap items-center gap-1.5">
			<SelectTableKey bind:tableKey {response} onselect={selectTableKey} />
			{#if !isErrorResponse}
				<QuickAddLink {config} {currentOperation} {response} />
			{/if}
		</div>
	</div>

	<!-- Response Body -->
	{#if hasStructuredView && activeView === "structured"}
		{#if arrayResponseItems}
			<GeneralDataTable
				items={arrayResponseItems}
				{columnView}
				bind:selectedColumns
				bind:displayTypes
				bind:filterValue={filter}
			/>
		{:else if isSingleObject}
			<ResourceDetailView data={response} {columnView} />
		{/if}
	{:else}
		<GeneralJsonCard
			data={response}
			title={isErrorResponse ? "Error Response" : "Response JSON"}
			open={isErrorResponse || activeView === "json" || !isTooBigByDepth(response)}
			type={isErrorResponse ? CardType.ERROR : CardType.NORMAL}
		/>
	{/if}
</div>
