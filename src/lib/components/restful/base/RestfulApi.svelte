<script lang="ts">
	import { page } from "$app/stores";
	import type { OpenAPI } from "openapi-types";
	import { onMount } from "svelte";
	import { AlertCircle, ArrowLeft, RefreshCw } from "@lucide/svelte";
	import RestfulApiContent from "./RestfulApiContent.svelte";
	import { RuningMode, type RestfulComponentConfig } from "$lib/restful/RestfulInterfaces";
	import { loadOpenApiDocument } from "$lib/restful/openApiLoader";
	import Persist from "../setting/Persist.svelte";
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

	async function initialize() {
		initializeMessage = InitializeStatusInitializing;
		document = await loadOpenApiDocument({
			documentUrl: config.documentUrl,
			documentRaw: config.documentRaw,
			documentHeaders: config.documentHeaders,
		});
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
	<div class="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background p-6 text-foreground">
		<div class="w-full max-w-xl rounded-lg border border-destructive/40 bg-card p-5 shadow-sm">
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
		{#if config.runningMode === RuningMode.LOAD_CONFIG}
			<div class="w-full max-w-xl">
				<Persist {config}></Persist>
			</div>
		{/if}
	</div>
{:else}
	{#if document}
		<RestfulApiContent {document} {config} {searchParams}></RestfulApiContent>
	{/if}
{/if}
