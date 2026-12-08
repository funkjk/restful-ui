<script lang="ts">
	import { persisted } from "svelte-persisted-store";
	import { get } from "svelte/store";
	import { ArrowRight, Clock, Trash2 } from "@lucide/svelte";
	import {
		createRestfulComponentConfig,
		SetLoadingPlugin,
	} from "$lib/adapters/svelte/RestfulSvelteAdapter";
	import type { RestfulComponentConfig } from "$lib/restful/RestfulInterfaces";
	import {
		LoggingRestfulPlugin,
		type LogMessage,
	} from "$lib/restful/BuiltInPlugins";
	import { loading, logMessages } from "$lib/stores/ui";
	import { recentSpecs, type RecentSpecEntry } from "$lib/stores/recentSpecs";
	import RestfulApi from "../../base/RestfulApi.svelte";
	import ConfigList from "$lib/components/restful/call/config-loader/ConfigList.svelte";
	import { isServerBuildMode } from "$lib/utils/build-mode";
	import {
		createProxyUrl,
		getDefaultProxyBaseUrl,
	} from "$lib/utils/proxy";
	import {
		createRawSpecSource,
		createUrlSpecSource,
		isSpecSourceError,
		type SpecSource,
		type SpecSourceKind,
		type SpecSourceTab,
	} from "$lib/restful/specSource";
	import {
		applyPresetToRequestSettings,
		type ProviderLaunchPayload,
	} from "$lib/restful/providerPresets";
	import type { RequestSettings } from "$lib/types/request-config";
	import SpecSourceSwitcher from "./SpecSourceSwitcher.svelte";
	import ThemeToggle from "$lib/components/app/ThemeToggle.svelte";
	import AuthControls from "$lib/components/app/AuthControls.svelte";
	import { Card, CardContent, CardHeader, CardTitle } from "$lib/components/ui/card";

	const urlStore = persisted("base-url", "", { storage: "session" });
	const useProxyStore = persisted("base-url-proxy-use", false, {
		storage: "session",
	});
	const proxyBaseUrlStore = persisted(
		"base-url-proxy-base",
		getDefaultProxyBaseUrl(),
		{ storage: "session" },
	);
	const kindStore = persisted<SpecSourceKind | "">("spec-source-kind", "", {
		storage: "session",
	});
	const rawStore = persisted("spec-source-raw", "", { storage: "session" });
	const labelStore = persisted("spec-source-label", "", {
		storage: "session",
	});
	const documentHeadersStore = persisted<Record<string, string> | undefined>(
		"spec-source-headers",
		undefined,
		{ storage: "session" },
	);
	const tabStore = persisted<SpecSourceTab>("spec-source-tab", "url", {
		storage: "session",
	});

	const basePath =
		typeof window !== "undefined"
			? window.location.origin + import.meta.env.BUILD_BASE_PATH
			: "";
	let editingUrl = $state(`${basePath}/oas/restful-api-sample-config.yaml`);
	let useProxy = $state(get(useProxyStore));
	let proxyBaseUrl = $state(get(proxyBaseUrlStore));
	let activeTab = $state<SpecSourceTab>(get(tabStore) || "url");
	let documentRevision = $state(0);

	$effect(() => {
		tabStore.set(activeTab);
	});

	const activeSource = $derived.by((): SpecSource | null => {
		const kind = $kindStore;
		if (kind === "url" && $urlStore) {
			return { kind: "url", url: $urlStore };
		}
		if (kind === "raw" && $rawStore) {
			return {
				kind: "raw",
				text: $rawStore,
				label: $labelStore || "pasted spec",
			};
		}
		return null;
	});

	const config: RestfulComponentConfig | null = $derived.by(() =>
		createConfig(activeSource, $documentHeadersStore),
	);

	function createConfig(
		source: SpecSource | null,
		documentHeaders: Record<string, string> | undefined,
	): RestfulComponentConfig | null {
		if (!source) {
			return null;
		}
		const messageLogger = {
			log(message: LogMessage): void {
				logMessages.update((e) => [...e, message]);
			},
		};
		const next = createRestfulComponentConfig("test");
		next.onChangeSpec = clearSource;
		if (source.kind === "url") {
			next.documentUrl = source.url;
			if (documentHeaders && Object.keys(documentHeaders).length > 0) {
				next.documentHeaders = documentHeaders;
			}
		} else {
			next.documentRaw = source.text;
			next.documentLabel = source.label;
			next.applyInlineDocument = applyInlineDocument;
		}
		next.additionalPlugins = [
			new LoggingRestfulPlugin(messageLogger),
			new SetLoadingPlugin(loading),
			...next.additionalPlugins,
		];
		return next;
	}

	function updateSessionRequestSettings(
		updater: (current: RequestSettings) => RequestSettings,
	) {
		const tempConfig = createRestfulComponentConfig("test");
		tempConfig.storage.requestSetting.update(updater);
	}

	function applyInlineDocument(text: string, label: string) {
		const result = createRawSpecSource(text, label);
		if (isSpecSourceError(result)) {
			throw new Error(result);
		}
		rawStore.set(result.text);
		labelStore.set(result.label);
		urlStore.set("");
		documentHeadersStore.set(undefined);
		kindStore.set("raw");
		documentRevision += 1;
	}

	function setUrlSource(
		url: string,
		proxy: { use: boolean; base: string },
	) {
		const result = createUrlSpecSource(url);
		if (isSpecSourceError(result)) {
			return;
		}
		useProxyStore.set(proxy.use);
		proxyBaseUrlStore.set(proxy.base);
		useProxy = proxy.use;
		proxyBaseUrl = proxy.base;
		updateSessionRequestSettings((current) => ({
			...current,
			useProxy: proxy.use,
			proxyBaseUrl: proxy.base.trim() || getDefaultProxyBaseUrl(),
		}));
		recentSpecs.record({
			url: result.url,
			useProxy: proxy.use,
			proxyBaseUrl: proxy.base,
		});
		const documentUrl = proxy.use
			? createProxyUrl(result.url, proxy.base)
			: result.url;
		urlStore.set(documentUrl);
		rawStore.set("");
		labelStore.set("");
		documentHeadersStore.set(undefined);
		kindStore.set("url");
		activeTab = "url";
		documentRevision += 1;
	}

	function selectProviderPreset(
		payload: ProviderLaunchPayload,
		proxyBase: string,
	) {
		const resolvedProxyBase = proxyBase.trim() || getDefaultProxyBaseUrl();
		useProxyStore.set(payload.useProxyForSpec);
		proxyBaseUrlStore.set(resolvedProxyBase);
		useProxy = payload.useProxyForSpec;
		proxyBaseUrl = resolvedProxyBase;

		updateSessionRequestSettings((current) =>
			applyPresetToRequestSettings(current, {
				...payload.requestSettingsPatch,
				proxyBaseUrl: resolvedProxyBase,
			}),
		);

		// Never persist credentials into recentSpecs (localStorage)
		recentSpecs.record({
			url: payload.openApiUrl,
			label: payload.label,
			useProxy: payload.useProxyForSpec,
			proxyBaseUrl: resolvedProxyBase,
		});

		const documentUrl = payload.useProxyForSpec
			? createProxyUrl(payload.openApiUrl, resolvedProxyBase)
			: payload.openApiUrl;
		urlStore.set(documentUrl);
		rawStore.set("");
		labelStore.set(payload.label);
		documentHeadersStore.set(payload.documentHeaders);
		kindStore.set("url");
		documentRevision += 1;
	}

	function openRecentSpec(entry: RecentSpecEntry) {
		setUrlSource(entry.url, {
			use: entry.useProxy,
			base: entry.proxyBaseUrl || getDefaultProxyBaseUrl(),
		});
	}

	function setRawSource(text: string, label: string) {
		const result = createRawSpecSource(text, label);
		if (isSpecSourceError(result)) {
			return;
		}
		rawStore.set(result.text);
		labelStore.set(result.label);
		urlStore.set("");
		documentHeadersStore.set(undefined);
		kindStore.set("raw");
		documentRevision += 1;
	}

	function clearSource() {
		urlStore.set("");
		rawStore.set("");
		labelStore.set("");
		documentHeadersStore.set(undefined);
		kindStore.set("");
	}

	const buildTime = import.meta.env.BUILD_TIME || "unknown";
</script>

{#if activeSource && config}
	{#key documentRevision}
		<RestfulApi {config} />
	{/key}
{:else}
	<div class="flex min-h-dvh flex-col bg-background text-foreground">
		<header class="flex h-12 shrink-0 items-center justify-between border-b border-border bg-card px-4">
			<span class="text-sm font-semibold tracking-tight text-foreground">RESTful UI</span>
			<div class="flex items-center gap-1.5">
				<ThemeToggle />
				<AuthControls />
			</div>
		</header>

		<main class="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 sm:p-6">
			<div class="flex flex-col gap-1">
				<h1 class="m-0 text-left text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
					RESTful API Explorer
				</h1>
				<p class="m-0 text-sm text-muted-foreground">
					Load an OpenAPI document to browse resources, follow relationships, and update data directly.
				</p>
			</div>

			<div class="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_20rem] lg:items-start">
				<div class="flex flex-col gap-5 min-w-0">
					<SpecSourceSwitcher
						bind:activeTab
						bind:editingUrl
						bind:useProxy
						bind:proxyBaseUrl
						onSetUrl={setUrlSource}
						onSetRaw={setRawSource}
						onSelectPreset={selectProviderPreset}
					/>

					{#if $recentSpecs.length > 0}
						<Card>
							<CardHeader class="pb-2">
								<CardTitle class="flex items-center gap-2 text-sm">
									<Clock class="size-4 text-muted-foreground" />
									<span>Recent Specs</span>
								</CardTitle>
							</CardHeader>
							<CardContent class="pt-0">
								<ul class="m-0 flex list-none flex-col gap-1.5 p-0">
									{#each $recentSpecs as entry (entry.url)}
										<li class="group flex items-center gap-1.5">
											<button
												type="button"
												onclick={() => openRecentSpec(entry)}
												class="flex min-h-10 min-w-0 flex-1 items-center justify-between gap-2 rounded-md border border-border bg-background/60 px-3 py-2 text-left transition-colors hover:border-foreground/30 hover:bg-accent/50 cursor-pointer"
											>
												<div class="min-w-0 flex flex-col">
													<span class="truncate text-xs font-medium text-foreground">
														{entry.label}
													</span>
													<span class="truncate font-mono text-[11px] text-muted-foreground">
														{entry.url}
													</span>
												</div>
												<ArrowRight class="size-3.5 shrink-0 text-muted-foreground" />
											</button>
											<button
												type="button"
												onclick={() => recentSpecs.remove(entry.url)}
												aria-label={`Remove ${entry.label}`}
												class="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-destructive cursor-pointer"
											>
												<Trash2 class="size-3.5" />
											</button>
										</li>
									{/each}
								</ul>
							</CardContent>
						</Card>
					{/if}
				</div>

				{#if isServerBuildMode()}
					<ConfigList />
				{/if}
			</div>
		</main>

		<footer class="px-4 py-3 text-right text-xs text-muted-foreground">
			built at {buildTime}
		</footer>
	</div>
{/if}
