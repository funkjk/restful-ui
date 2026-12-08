<script lang="ts">
	import { getContext, onMount } from "svelte";
	import type { Writable } from "svelte/store";
	import { ArrowRight, ArrowUpRight } from "@lucide/svelte";
	import { RestfulOperation } from "$lib/restful/RestfulOperation";
	import type { RestfulComponentConfig } from "$lib/restful/RestfulInterfaces";
	import { buildUserLinkGroups } from "$lib/restful/linkMapping";
	import OperationList from "./OperationList.svelte";
	import Short from "$lib/components/common/Short.svelte";
	import { MethodBadge } from "$lib/components/ui/badge";
	import { Popover, PopoverContent, PopoverTrigger } from "$lib/components/ui/popover";
	import { Sheet, SheetContent, SheetHeader, SheetTitle } from "$lib/components/ui/sheet";

	const operationStore = getContext("operationStore") as Writable<RestfulOperation>;
	const config = getContext("config") as RestfulComponentConfig;
	const linkMappingsStore = config.storage.linkMappings;

	let {
		value = "",
		column = "",
		item = {},
	}: {
		value?: string | any[];
		column?: string;
		item?: object;
	} = $props();

	let open = $state(false);
	let isMobile = $state(false);
	let selectedIndex = $state<number>(0);

	onMount(() => {
		if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
			const mq = window.matchMedia("(max-width: 767px)");
			isMobile = mq.matches;
			const listener = (e: MediaQueryListEvent) => {
				isMobile = e.matches;
			};
			mq.addEventListener?.("change", listener);
			return () => mq.removeEventListener?.("change", listener);
		}
	});

	const isArray = $derived(Array.isArray(value));
	const arrayValue = $derived(isArray ? (value as any[]) : []);

	$effect(() => {
		if (isArray && selectedIndex >= arrayValue.length) {
			selectedIndex = 0;
		}
	});

	const actualValue = $derived.by(() => {
		if (isArray) {
			if (selectedIndex >= 0 && selectedIndex < arrayValue.length) {
				return String(arrayValue[selectedIndex] ?? "");
			}
			return "";
		}
		return String(value ?? "");
	});

	const links = $derived.by(() => {
		if (!column || !actualValue) return [];
		const operation = $operationStore;
		const propertyDef = operation.getPropertyDefinition(column);
		if (!propertyDef) return [];

		const extended = propertyDef as any;
		const xLink = extended["x-restfului-link"];
		if (!xLink) return [];

		const linkArray = Array.isArray(xLink) ? xLink : [xLink];
		return linkArray.map((link: string) => {
			return link.replace(/\{([^}]+)\}/g, (_match, placeholder) => {
				if (placeholder === "value" || placeholder === "$value" || placeholder === column) {
					return encodeURIComponent(actualValue);
				}
				if (item && typeof item === "object") {
					const itemValue = (item as any)[placeholder];
					if (itemValue !== undefined) {
						return encodeURIComponent(String(itemValue));
					}
				}
				return encodeURIComponent(actualValue);
			});
		});
	});

	const userLinkGroups = $derived.by(() => {
		if (!column || !actualValue) return [];
		return buildUserLinkGroups(
			config.linkSupport,
			$operationStore,
			$linkMappingsStore,
			column,
			actualValue,
		);
	});

	const hasValue = $derived(
		isArray ? arrayValue.length > 0 : value !== null && value !== undefined && String(value) !== "",
	);

	function close() {
		open = false;
	}
</script>

{#snippet linkBody()}
	<div class="flex flex-col gap-3">
		{#if isArray && arrayValue.length > 0}
			<div class="flex flex-col gap-1.5">
				<div class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
					Select item ({arrayValue.length})
				</div>
				<div class="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
					{#each arrayValue as itemValue, idx (idx)}
						<button
							type="button"
							onclick={() => (selectedIndex = idx)}
							class="max-w-full truncate rounded-md border px-2 py-1 font-mono text-xs transition-colors cursor-pointer {idx === selectedIndex ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-muted/50 text-foreground hover:bg-accent'}"
						>
							[{idx}] {String(itemValue).slice(0, 48)}{String(itemValue).length > 48 ? "…" : ""}
						</button>
					{/each}
				</div>
				{#if actualValue}
					<div class="rounded-md bg-muted/60 px-2.5 py-1.5 font-mono text-xs text-foreground break-all">
						{actualValue}
					</div>
				{/if}
			</div>
		{:else if isArray}
			<div class="text-xs text-muted-foreground">Empty array</div>
		{:else if actualValue}
			<div class="rounded-md bg-muted/60 px-2.5 py-1.5 font-mono text-xs text-foreground break-all">
				{actualValue}
			</div>
		{/if}

		{#if links.length > 0 && actualValue}
			<div class="flex flex-col gap-1.5">
				<div class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
					x-restfului-link
				</div>
				<div class="flex flex-col gap-1">
					{#each links as link, linkIdx (linkIdx)}
						{@const [path, query = ""] = link.split("?")}
						<a
							href={config.linkSupport.createLink({
								page: "operation",
								restPath: path,
								restMethod: "get",
								additionalSearch: query,
							})}
							onclick={close}
							class="group flex min-h-9 items-center justify-between gap-2 rounded-md border border-border/70 bg-background/60 px-2.5 py-1.5 text-xs no-underline transition-colors hover:border-foreground/30 hover:bg-accent"
						>
							<div class="flex min-w-0 items-center gap-2">
								<MethodBadge method="get" size="xs" />
								<span class="font-mono text-foreground break-all">
									{path}{query ? `?${query}` : ""}
								</span>
							</div>
							<ArrowRight class="size-3.5 shrink-0 text-muted-foreground group-hover:text-foreground" />
						</a>
					{/each}
				</div>
			</div>
		{/if}

		{#if userLinkGroups.length > 0 && actualValue}
			<div class="flex flex-col gap-2">
				<div class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
					User Links
				</div>
				{#each userLinkGroups as group (group.mapping.id)}
					<div class="flex flex-col gap-1">
						<div class="font-mono text-[11px] text-muted-foreground">
							{group.mapping.targetPath}
						</div>
						{#each group.paths as pathEntry (`${pathEntry.method}:${pathEntry.openApiPath}`)}
							<a
								href={pathEntry.href}
								onclick={close}
								class="group flex min-h-9 items-center justify-between gap-2 rounded-md border border-border/70 bg-background/60 px-2.5 py-1.5 text-xs no-underline transition-colors hover:border-foreground/30 hover:bg-accent"
							>
								<div class="flex min-w-0 items-center gap-2">
									<MethodBadge method={pathEntry.method} size="xs" />
									<span class="font-mono text-foreground break-all">
										{pathEntry.openApiPath}
									</span>
								</div>
								<ArrowRight class="size-3.5 shrink-0 text-muted-foreground group-hover:text-foreground" />
							</a>
						{/each}
					</div>
				{/each}
			</div>
		{/if}

		{#if actualValue}
			<OperationList
				{config}
				value={actualValue}
				{column}
				{item}
				currentOperation={$operationStore}
				onNavigate={close}
			/>
		{/if}
	</div>
{/snippet}

{#if hasValue}
	{#if isMobile}
		<button
			type="button"
			onclick={() => (open = true)}
			data-testid={`path-link-${column}`}
			class="inline-flex max-w-full items-center gap-1 rounded-md border border-blue-200 bg-blue-50/70 px-2 py-1 font-mono text-xs text-blue-700 transition-colors hover:bg-blue-100/80 dark:border-blue-800/80 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-900/50 cursor-pointer"
		>
			<span class="truncate">
				{#if isArray}
					[{arrayValue.length} items]
				{:else}
					<Short value={value} length={48} />
				{/if}
			</span>
			<ArrowUpRight class="size-3.5 shrink-0" />
		</button>

		<Sheet bind:open>
			<SheetContent side="bottom" class="max-h-[75dvh]">
				<SheetHeader>
					<SheetTitle class="font-mono text-sm">Link: {column}</SheetTitle>
				</SheetHeader>
				{#if open}
					{@render linkBody()}
				{/if}
			</SheetContent>
		</Sheet>
	{:else}
		<Popover bind:open>
			<PopoverTrigger>
				{#snippet child({ props })}
					<button
						type="button"
						{...props}
						data-testid={`path-link-${column}`}
						class="inline-flex max-w-full items-center gap-1 rounded-md border border-blue-200 bg-blue-50/70 px-2 py-0.5 font-mono text-xs text-blue-700 transition-colors hover:bg-blue-100/80 dark:border-blue-800/80 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-900/50 cursor-pointer"
					>
						<span class="truncate">
							{#if isArray}
								[{arrayValue.length} items]
							{:else}
								{String(value).slice(0, 60)}{String(value).length > 60 ? "…" : ""}
							{/if}
						</span>
						<ArrowUpRight class="size-3.5 shrink-0" />
					</button>
				{/snippet}
			</PopoverTrigger>
			<PopoverContent align="start" class="w-96 max-h-[65dvh] overflow-y-auto p-3.5">
				<div class="mb-2.5 flex items-center justify-between border-b border-border pb-2">
					<span class="font-mono text-xs font-semibold text-foreground">
						Link: {column}
					</span>
				</div>
				{#if open}
					{@render linkBody()}
				{/if}
			</PopoverContent>
		</Popover>
	{/if}
{:else}
	<span class="font-mono text-xs text-muted-foreground">—</span>
{/if}
