<script lang="ts">
	import { onMount } from "svelte";
	import {
		Check,
		ChevronDown,
		ChevronRight,
		Clock,
		Code2,
		Copy,
		Play,
		SlidersHorizontal,
	} from "@lucide/svelte";
	import dayjs from "dayjs";
	import GeneralJsonCard from "$lib/components/common/GeneralJsonCard.svelte";
	import ParamsForm from "$lib/components/restful/request/ParamsForm.svelte";
	import ResponseViiewer from "../response/ResponseViiewer.svelte";
	import FavoriteButton from "../operation/FavoriteButton.svelte";
	import {
		methods,
		type RequestBodyType,
		type RestfulOperation,
	} from "$lib/restful/RestfulOperation";
	import { CACHE_TYPE, getCacheKey } from "$lib/restful/BuiltInPlugins";
	import type { RestfulComponentConfig } from "$lib/restful/RestfulInterfaces";
	import type { SvelteCacheStore } from "$lib/adapters/svelte/RestfulSvelteAdapter";
	import { buildResourceBreadcrumbs } from "$lib/restful/breadcrumbs";
	import { notifyMessage } from "$lib/stores/ui";
	import { PAGE } from "$lib/utils/utils";
	import { Button } from "$lib/components/ui/button";
	import { Badge, MethodBadge } from "$lib/components/ui/badge";
	import {
		Sheet,
		SheetContent,
		SheetHeader,
		SheetTitle,
	} from "$lib/components/ui/sheet";

	let {
		config,
		currentOperation,
		cacheStore,
		requestBodyType: requestBodyTypeProp,
		autoExecute = false,
	}: {
		config: RestfulComponentConfig;
		currentOperation: RestfulOperation;
		cacheStore: SvelteCacheStore;
		requestBodyType?: RequestBodyType;
		autoExecute?: boolean;
	} = $props();

	const requestBodyTypes = $derived(currentOperation.getBodyTypes());
	let selectedBodyType = $state<RequestBodyType | undefined>(undefined);
	$effect(() => {
		selectedBodyType = requestBodyTypeProp ?? requestBodyTypes[0];
	});

	const operation = $derived(currentOperation.getOperation());
	const operationSummary = $derived((operation as any)?.summary as string | undefined);
	const operationDescription = $derived((operation as any)?.description as string | undefined);
	const bodyParamName = $derived(currentOperation.getBodyValueName());
	const nonBodyParams = $derived(
		(((operation as any)?.parameters as any[]) || []).filter((p) => p?.in !== "body"),
	);
	const hasAnyInputs = $derived(nonBodyParams.length > 0 || bodyParamName !== null);

	let value = $state<Record<string, any>>({});
	let response = $state<any>(null);
	let executionTime = $state<string | null>(null);
	let fromCache = $state(false);
	let isErrorResponse = $state(false);
	let paramsExpanded = $state(false);
	let schemaSheetOpen = $state(false);
	let urlCopied = $state(false);

	$effect(() => {
		const initial = currentOperation.getInitialParameterValue();
		value = initial;
		const hasMissingRequiredPathParam = nonBodyParams.some(
			(p) => p.in === "path" && !initial[p.name],
		);
		paramsExpanded = Boolean(bodyParamName) || hasMissingRequiredPathParam;
	});

	onMount(async () => {
		if (currentOperation.method === "get") {
			const cacheKey = getCacheKey(
				CACHE_TYPE.GET_RESPONSE,
				currentOperation,
				value,
			);
			const cachedResponse = cacheStore.get(
				CACHE_TYPE.GET_RESPONSE,
				cacheKey,
			);
			if (cachedResponse) {
				response = cachedResponse.response;
				executionTime = cachedResponse.executionTime;
				fromCache = true;
				paramsExpanded = false;
			} else if (autoExecute) {
				await execute();
			}
		}
	});

	const requestPath = $derived(currentOperation.getRequestPath(value));

	const parameterHistories = $derived(config.storage.parameterHistories);
	const histories = $derived(
		$parameterHistories[
			getCacheKey(CACHE_TYPE.BODY_PARAMETER, currentOperation)
		] ?? [],
	);

	const breadcrumbs = $derived(
		buildResourceBreadcrumbs(
			currentOperation.document,
			config.linkSupport,
			currentOperation.path,
			{ ...currentOperation.parameters, ...extractStringParams(value) },
		),
	);

	const siblingMethods = $derived.by(() => {
		const pathItem = currentOperation.getPathItem() as Record<string, unknown> | undefined;
		if (!pathItem) return [];
		return methods.filter((m) => Boolean(pathItem[m]));
	});

	function extractStringParams(obj: Record<string, any>): Record<string, string> {
		const result: Record<string, string> = {};
		for (const [k, v] of Object.entries(obj ?? {})) {
			if (k === bodyParamName) continue;
			if (v !== null && v !== undefined && v !== "") {
				result[k] = String(v);
			}
		}
		return result;
	}

	function siblingMethodHref(targetMethod: string): string {
		const bound = extractStringParams({ ...currentOperation.parameters, ...value });
		const queryParts = Object.entries(bound)
			.filter(([k]) => currentOperation.path.includes(`{${k}}`))
			.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
		return config.linkSupport.createLink({
			page: PAGE.OPERATION,
			restPath: currentOperation.path,
			restMethod: targetMethod,
			additionalSearch: queryParts.length > 0 ? queryParts.join("&") : undefined,
		});
	}

	async function copyRequestPath() {
		await navigator.clipboard.writeText(requestPath);
		urlCopied = true;
		notifyMessage.notify("Copied request URL");
		setTimeout(() => {
			urlCopied = false;
		}, 1400);
	}

	async function execute() {
		const apiResponse = await currentOperation.execute(
			value,
			selectedBodyType,
		);
		response = apiResponse.responseBody;
		isErrorResponse = !apiResponse.ok;
		fromCache = false;
		executionTime = new Date().toISOString();

		if (apiResponse.ok) {
			const params = extractStringParams(value);
			const additionalSearch = Object.entries(params)
				.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
				.join("&");

			history.replaceState(
				window.history.state,
				"",
				config.linkSupport.createLink({
					page: PAGE.OPERATION,
					restPath: currentOperation.path,
					restMethod: currentOperation.method,
					additionalSearch,
				}),
			);

			if (currentOperation.method === "get") {
				paramsExpanded = false;
				if (
					JSON.stringify(value) ===
					JSON.stringify(currentOperation.getInitialParameterValue())
				) {
					const cacheKey = getCacheKey(
						CACHE_TYPE.GET_RESPONSE,
						currentOperation,
						value,
					);
					cacheStore.store(CACHE_TYPE.GET_RESPONSE, cacheKey, {
						executionTime: new Date().toISOString(),
						response,
					});
				}
			}
		}
	}
</script>

<div class="mx-auto flex w-full max-w-6xl flex-col gap-4">
	<!-- Resource Header: Breadcrumbs + Sibling Methods + Pin/Inspect -->
	<div class="flex flex-col gap-2.5">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<!-- Breadcrumbs -->
			<nav aria-label="Resource hierarchy" class="flex min-w-0 flex-wrap items-center gap-1 text-xs">
				<a
					href={config.linkSupport.createLink({ page: PAGE.TOP })}
					class="text-muted-foreground hover:text-foreground no-underline"
				>
					API
				</a>
				{#each breadcrumbs as crumb (crumb.fullPath)}
					<ChevronRight class="size-3.5 shrink-0 text-muted-foreground/60" />
					{#if crumb.href}
						<a
							href={crumb.href}
							class="rounded px-1 py-0.5 font-mono text-muted-foreground hover:bg-accent hover:text-foreground no-underline"
							title={crumb.fullPath}
						>
							{crumb.label}
						</a>
					{:else}
						<span
							class="rounded px-1 py-0.5 font-mono {crumb.isCurrent ? 'font-semibold text-foreground' : 'text-muted-foreground'}"
							title={crumb.fullPath}
						>
							{crumb.label}
						</span>
					{/if}
				{/each}
			</nav>

			<!-- Right Controls -->
			<div class="flex items-center gap-1 shrink-0">
				<FavoriteButton {config} {currentOperation} currentParams={value} />
				<Button
					variant="ghost"
					size="icon-sm"
					onclick={() => (schemaSheetOpen = true)}
					title="Inspect operation schema"
					aria-label="Inspect operation schema"
					data-testid="inspect-schema-button"
				>
					<Code2 class="size-4 text-muted-foreground" />
				</Button>
			</div>
		</div>

		<!-- Sibling Method Switcher & Summary -->
		<div class="flex flex-wrap items-center justify-between gap-2">
			<div class="flex flex-wrap items-center gap-1.5" data-testid="sibling-methods">
				{#each siblingMethods as m (m)}
					{@const isCurrent = m === currentOperation.method}
					<a
						href={siblingMethodHref(m)}
						aria-current={isCurrent ? "page" : undefined}
						class="no-underline transition-opacity {isCurrent ? '' : 'opacity-70 hover:opacity-100'}"
					>
						<MethodBadge method={m} active={isCurrent} size="sm" />
					</a>
				{/each}
				{#if operationSummary}
					<span class="ml-1 text-sm font-medium text-foreground">
						{operationSummary}
					</span>
				{/if}
			</div>

			{#if executionTime}
				<div class="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
					<Clock class="size-3" />
					<span class="tabular-nums">{dayjs(executionTime).format("HH:mm:ss")}</span>
					{#if fromCache}
						<Badge variant="outline" class="px-1.5 py-0 text-[10px]">Cached</Badge>
					{/if}
				</div>
			{/if}
		</div>

		{#if operationDescription && operationDescription !== operationSummary}
			<p class="m-0 text-xs text-muted-foreground">{operationDescription}</p>
		{/if}
	</div>

	<!-- Compact Request Bar + Collapsible Params -->
	<div class="rounded-lg border border-border bg-card overflow-hidden">
		<div class="flex flex-wrap items-center gap-2 px-3 py-2">
			<!-- Resolved URL Preview -->
			<div class="flex min-w-0 flex-1 items-center gap-1.5 rounded-md bg-muted/50 px-2.5 py-1.5">
				<span class="min-w-0 flex-1 truncate font-mono text-xs text-foreground" title={requestPath}>
					{requestPath}
				</span>
				<button
					type="button"
					onclick={copyRequestPath}
					title="Copy request URL"
					aria-label="Copy request URL"
					class="inline-flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
				>
					{#if urlCopied}
						<Check class="size-3.5 text-emerald-600" />
					{:else}
						<Copy class="size-3.5" />
					{/if}
				</button>
			</div>

			<!-- Params Toggle + Execute CTA -->
			<div class="flex w-full items-center justify-end gap-1.5 sm:w-auto">
				{#if hasAnyInputs}
					<Button
						variant="outline"
						size="sm"
						onclick={() => (paramsExpanded = !paramsExpanded)}
						aria-expanded={paramsExpanded}
						data-testid="toggle-params-button"
						class="h-9 sm:h-8 gap-1.5 text-xs"
					>
						<SlidersHorizontal class="size-3.5" />
						<span>
							Parameters{nonBodyParams.length > 0 ? ` (${nonBodyParams.length})` : ""}{bodyParamName ? " + Body" : ""}
						</span>
						<ChevronDown
							class="size-3.5 text-muted-foreground transition-transform {paramsExpanded ? 'rotate-180' : ''}"
						/>
					</Button>
				{/if}

				<Button
					onclick={execute}
					size="sm"
					class="h-9 sm:h-8 gap-1.5 px-4 text-xs font-semibold flex-1 sm:flex-initial"
					data-testid="execute-button"
				>
					<Play class="size-3.5 fill-current" />
					<span>Execute</span>
				</Button>
			</div>
		</div>

		{#if hasAnyInputs && paramsExpanded}
			<div class="border-t border-border bg-background/40 p-3.5">
				<ParamsForm
					bind:value
					bind:requestBodyType={selectedBodyType}
					{currentOperation}
					{histories}
				/>
			</div>
		{/if}
	</div>

	<!-- Primary Stage: Response Data -->
	{#if response !== null && response !== undefined}
		<ResponseViiewer
			{config}
			{cacheStore}
			{currentOperation}
			{response}
			{isErrorResponse}
		/>
	{:else}
		<div class="rounded-lg border border-dashed border-border bg-card/40 px-4 py-10 text-center">
			<p class="m-0 text-sm font-medium text-foreground">Ready to execute</p>
			<p class="mt-1 mb-0 text-xs text-muted-foreground">
				Click <span class="font-medium text-foreground">Execute</span> to fetch or send this operation.
			</p>
		</div>
	{/if}
</div>

<!-- Secondary: Operation Schema Inspector Sheet -->
<Sheet bind:open={schemaSheetOpen}>
	<SheetContent side="right" class="w-[min(92vw,36rem)]">
		<SheetHeader>
			<SheetTitle class="flex items-center gap-2 font-mono text-xs">
				<MethodBadge method={currentOperation.method ?? "get"} size="xs" />
				<span class="truncate">{currentOperation.path}</span>
			</SheetTitle>
		</SheetHeader>
		{#if schemaSheetOpen}
			<GeneralJsonCard data={operation} title="Operation Schema" open={true} />
		{/if}
	</SheetContent>
</Sheet>
