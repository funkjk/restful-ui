<script lang="ts">
	import { onMount, type Component, type Snippet } from "svelte";
	import {
		ChevronLeft,
		ChevronRight,
		ChevronsLeft,
		ChevronsRight,
		LayoutGrid,
		Search,
		Table2,
		X,
	} from "@lucide/svelte";
	import type { DisplayTypes } from "$lib/utils/utils";
	import {
		someKeywordInObject,
		type SelectedRoot,
	} from "$lib/utils/object-array";
	import ObjectNestableDataTable from "$lib/components/common/ObjectNestableDataTable.svelte";
	import ResourceCardList from "$lib/components/common/ResourceCardList.svelte";
	import { Button } from "$lib/components/ui/button";

	let {
		items = [],
		filterValue = $bindable(""),
		columnView = {},
		displayTypes = $bindable({} as DisplayTypes),
		selectedColumns = $bindable({ selected: [] } as SelectedRoot),
		extraToolbar,
	}: {
		items?: Record<string, any>[];
		filterValue?: string;
		columnView?: { [key: string]: Component<any> };
		displayTypes?: DisplayTypes;
		selectedColumns?: SelectedRoot;
		extraToolbar?: Snippet;
	} = $props();

	let rowsPerPage = $state(10);
	let currentPage = $state(0);
	let layoutMode = $state<"table" | "cards">("table");
	let userOverrodeLayout = $state(false);

	onMount(() => {
		if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
			const mq = window.matchMedia("(max-width: 767px)");
			if (mq.matches && !userOverrodeLayout) {
				layoutMode = "cards";
			}
			const listener = (e: MediaQueryListEvent) => {
				if (!userOverrodeLayout) {
					layoutMode = e.matches ? "cards" : "table";
				}
			};
			mq.addEventListener?.("change", listener);
			return () => mq.removeEventListener?.("change", listener);
		}
	});

	function setLayoutMode(next: "table" | "cards") {
		userOverrodeLayout = true;
		layoutMode = next;
	}

	function filterItems(list: Record<string, any>[], query: string) {
		const tokens = query.trim().split(/\s+/).filter(Boolean);
		if (tokens.length === 0) return list;
		let ret = list;
		for (const token of tokens) {
			ret = ret.filter((item) => someKeywordInObject(item, token));
		}
		return ret;
	}

	const filteredItems = $derived(filterItems(items, filterValue));
	const start = $derived(currentPage * rowsPerPage);
	const end = $derived(Math.min(start + rowsPerPage, filteredItems.length));
	const slice = $derived(filteredItems.slice(start, end));
	const lastPage = $derived(
		Math.max(Math.ceil(filteredItems.length / rowsPerPage) - 1, 0),
	);

	$effect(() => {
		if (currentPage > lastPage) {
			currentPage = lastPage;
		}
	});
</script>

{#snippet sharedToolbar()}
	<div class="relative flex-1 min-w-[10rem] max-w-sm">
		<Search class="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
		<input
			type="search"
			bind:value={filterValue}
			placeholder="Filter rows..."
			aria-label="Filter table rows"
			data-testid="table-filter-input"
			class="flex h-8 w-full rounded-md border border-input bg-card pl-8 pr-7 text-base md:text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
		/>
		{#if filterValue}
			<button
				type="button"
				onclick={() => (filterValue = "")}
				aria-label="Clear filter"
				class="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex size-5 items-center justify-center rounded text-muted-foreground hover:text-foreground cursor-pointer"
			>
				<X class="size-3" />
			</button>
		{/if}
	</div>

	<div class="inline-flex items-center rounded-md border border-border bg-muted/50 p-0.5 shrink-0">
		<button
			type="button"
			onclick={() => setLayoutMode("table")}
			title="Table view"
			aria-label="Table view"
			data-testid="view-mode-table"
			class="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium transition-colors cursor-pointer {layoutMode === 'table' ? 'bg-card text-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground'}"
		>
			<Table2 class="size-3.5" />
			<span class="hidden sm:inline">Table</span>
		</button>
		<button
			type="button"
			onclick={() => setLayoutMode("cards")}
			title="Card list view"
			aria-label="Card list view"
			data-testid="view-mode-cards"
			class="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium transition-colors cursor-pointer {layoutMode === 'cards' ? 'bg-card text-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground'}"
		>
			<LayoutGrid class="size-3.5" />
			<span class="hidden sm:inline">Cards</span>
		</button>
	</div>

	{#if extraToolbar}
		{@render extraToolbar()}
	{/if}
{/snippet}

{#snippet sharedPaginate()}
	<div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
		<div class="flex items-center gap-2">
			<span>Rows</span>
			<select
				bind:value={rowsPerPage}
				aria-label="Rows per page"
				class="h-7 rounded border border-input bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
			>
				<option value={10}>10</option>
				<option value={25}>25</option>
				<option value={100}>100</option>
			</select>
			<span class="tabular-nums">
				{#if filteredItems.length === 0}
					0 items
				{:else}
					{start + 1}–{end} of {filteredItems.length}
				{/if}
			</span>
		</div>

		<div class="flex items-center gap-1">
			<span class="mr-1 tabular-nums">
				Page {currentPage + 1} / {lastPage + 1}
			</span>
			<Button
				variant="ghost"
				size="icon-sm"
				class="h-7 w-7"
				title="First page"
				aria-label="First page"
				onclick={() => (currentPage = 0)}
				disabled={currentPage === 0}
			>
				<ChevronsLeft class="size-3.5" />
			</Button>
			<Button
				variant="ghost"
				size="icon-sm"
				class="h-7 w-7"
				title="Previous page"
				aria-label="Previous page"
				onclick={() => currentPage--}
				disabled={currentPage === 0}
			>
				<ChevronLeft class="size-3.5" />
			</Button>
			<Button
				variant="ghost"
				size="icon-sm"
				class="h-7 w-7"
				title="Next page"
				aria-label="Next page"
				onclick={() => currentPage++}
				disabled={currentPage === lastPage}
			>
				<ChevronRight class="size-3.5" />
			</Button>
			<Button
				variant="ghost"
				size="icon-sm"
				class="h-7 w-7"
				title="Last page"
				aria-label="Last page"
				onclick={() => (currentPage = lastPage)}
				disabled={currentPage === lastPage}
			>
				<ChevronsRight class="size-3.5" />
			</Button>
		</div>
	</div>
{/snippet}

{#if layoutMode === "cards"}
	<ResourceCardList
		items={slice}
		bind:selectedColumns
		bind:displayTypes
		{columnView}
		tableOperation={sharedToolbar}
		paginate={sharedPaginate}
	/>
{:else}
	<ObjectNestableDataTable
		items={slice}
		bind:selectedColumns
		bind:displayTypes
		{columnView}
		tableOperation={sharedToolbar}
		paginate={sharedPaginate}
	/>
{/if}
