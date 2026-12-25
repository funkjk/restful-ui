<script lang="ts">
	import { page } from "$app/stores";
	import type { OpenAPI } from "openapi-types";
	import { onMount } from "svelte";
	import { get } from "svelte/store";
	import { AlertCircle, ArrowLeft, RefreshCw } from "@lucide/svelte";
	import RestfulApiContent from "./RestfulApiContent.svelte";
	import Settings from "./Settings.svelte";
	import {
		RuningMode,
		type ConfigLoaderComponentConfig,
		type RestfulComponentConfig,
	} from "$lib/restful/RestfulInterfaces";
	import {
		buildDocumentFetchHeaders,
		loadOpenApiDocument,
	} from "$lib/restful/openApiLoader";
	import type { RequestSettings } from "$lib/types/request-config";
	import { createProxyUrl } from "$lib/utils/proxy";
	import { Button } from "$lib/components/ui/button";

	let { config }: { config: RestfulComponentConfig } = $props();
	const InitializeStatusDone = "DONE";
	const InitializeStatusInitializing = "initializing";

	let document = $state<OpenAPI.Document | null>(null);
	let initializeMessage = $state<string>(InitializeStatusInitializing);
	let searchParams = $derived.by(() => {
		const href = $page.url.href;
		const searchString = href.substring(href.search("#") + 1, href.length);
		return new URLSearchParams(searchString);
	});

	function resolveCurrentDocumentTarget(): {
		documentUrl?: string;
		documentRaw?: string;
		documentHeaders?: Record<string, string>;
	} {
		const currentRequestSettings = config.storage?.requestSetting
			? (get(config.storage.requestSetting) as RequestSettings | undefined)
			: undefined;

		let documentUrl = config.documentUrl;
		let documentRaw = config.documentRaw;

		if (config.runningMode === RuningMode.LOAD_CONFIG) {
			const loaderConfig = config as ConfigLoaderComponentConfig;
			const rawUrl = loaderConfig.config.openApiUrl?.trim();
			const inlineRaw = loaderConfig.config.openApiDocumentRaw?.trim();
			if (inlineRaw && !rawUrl) {
				documentRaw = loaderConfig.config.openApiDocumentRaw;
				documentUrl = undefined;
			} else if (rawUrl) {
				const useProxy =
					currentRequestSettings?.useProxy ?? loaderConfig.config.useProxy;
				documentUrl = useProxy
					? createProxyUrl(rawUrl, currentRequestSettings?.proxyBaseUrl)
					: rawUrl;
				documentRaw = undefined;
			}
		}

		const documentHeaders = documentUrl
			? buildDocumentFetchHeaders(currentRequestSettings, config.documentHeaders)
			: undefined;

		return { documentUrl, documentRaw, documentHeaders };
	}

	async function initialize() {
		initializeMessage = InitializeStatusInitializing;
		const target = resolveCurrentDocumentTarget();
		document = await loadOpenApiDocument(target);
		initializeMessage = InitializeStatusDone;
	}

	async function runInitialize() {
		try {
			await initialize();
		} catch (e) {
			initializeMessage = e instanceof Error ? e.message : String(e);
			console.warn(e);
		}
	}

	onMount(() => {
		void runInitialize();
	});
</script>

{#if initializeMessage === InitializeStatusInitializing}
	<div class="flex min-h-dvh items-center justify-center bg-background p-6 text-sm text-muted-foreground">
		Loading OpenAPI specification...
	</div>
{:else if initializeMessage !== InitializeStatusDone}
	<div class="flex min-h-dvh flex-col items-center gap-6 bg-background p-6 text-foreground">
		<div class="w-full max-w-3xl rounded-lg border border-destructive/40 bg-card p-5 shadow-sm">
			<div class="flex items-start gap-3">
				<AlertCircle class="mt-0.5 size-5 shrink-0 text-destructive" />
				<div class="min-w-0 flex-1">
					<h2 class="m-0 text-sm font-semibold text-foreground">
						Failed to load OpenAPI specification
					</h2>
					<p class="mt-1.5 mb-0 break-words font-mono text-xs text-muted-foreground">
						{initializeMessage}
					</p>
					<div class="mt-4 flex flex-wrap gap-2">
						<Button variant="outline" size="sm" onclick={runInitialize}>
							<RefreshCw class="size-3.5" />
							<span>Retry</span>
						</Button>
						{#if config.onChangeSpec}
							<Button variant="secondary" size="sm" onclick={config.onChangeSpec}>
								<ArrowLeft class="size-3.5" />
								<span>Back to Spec Selector</span>
							</Button>
						{/if}
					</div>
				</div>
			</div>
		</div>
		<div class="w-full max-w-3xl">
			<Settings {config} />
		</div>
	</div>
{:else}
	{#if document}
		<RestfulApiContent {document} {config} {searchParams}></RestfulApiContent>
	{/if}
{/if}
