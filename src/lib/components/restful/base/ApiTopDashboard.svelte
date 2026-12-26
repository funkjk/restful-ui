<script lang="ts">
	import type { OpenAPI } from "openapi-types";
	import { ArrowRight, Code2, Compass, Globe, KeyRound, Star } from "@lucide/svelte";
	import type { RestfulComponentConfig } from "$lib/restful/RestfulInterfaces";
	import { extractEntryPointOperations, flattenDocumentOperations } from "$lib/restful/breadcrumbs";
	import {
		detectSecuritySchemes,
		hasConfiguredCredentials,
	} from "$lib/restful/security/securitySchemes";
	import { SecurityApplyPlugin } from "$lib/restful/security/SecurityApplyPlugin";
	import { PAGE } from "$lib/utils/utils";
	import FavoritesList from "./FavoritesList.svelte";
	import GeneralJsonCard from "$lib/components/common/GeneralJsonCard.svelte";
	import { Badge, MethodBadge } from "$lib/components/ui/badge";
	import { Card, CardContent } from "$lib/components/ui/card";

	let {
		document,
		config,
	}: {
		document: OpenAPI.Document;
		config: RestfulComponentConfig;
	} = $props();

	const docAny = $derived(document as any);
	const apiTitle = $derived(document.info?.title || "API Explorer");
	const apiVersion = $derived(document.info?.version || "");
	const apiDescription = $derived(document.info?.description || "");
	const servers = $derived.by((): string[] => {
		if (Array.isArray(docAny?.servers) && docAny.servers.length > 0) {
			return docAny.servers
				.map((s: any) => s?.url)
				.filter((u: unknown): u is string => typeof u === "string" && u.length > 0);
		}
		if (docAny?.host) {
			const scheme = Array.isArray(docAny.schemes) && docAny.schemes[0] ? docAny.schemes[0] : "https";
			return [`${scheme}://${docAny.host}${docAny.basePath ?? ""}`];
		}
		return [];
	});

	const entryPoints = $derived(extractEntryPointOperations(document, 10));
	const totalOperations = $derived(flattenDocumentOperations(document).length);
	const requestSettingStore = $derived(config.storage.requestSetting);
	const securityPlugin = $derived(
		config.additionalPlugins.find(
			(p): p is SecurityApplyPlugin => p instanceof SecurityApplyPlugin,
		),
	);
	const detectedSecurity = $derived(detectSecuritySchemes(document));
	const needsAuthSetup = $derived(
		detectedSecurity.length > 0 &&
			!hasConfiguredCredentials($requestSettingStore, securityPlugin?.getStatus()),
	);
	let showRawSpec = $state(false);
</script>

<div class="mx-auto flex w-full max-w-5xl flex-col gap-6">
	<!-- API Overview -->
	<section class="flex flex-col gap-2">
		<div class="flex flex-wrap items-center gap-2">
			<h1 class="text-xl font-semibold tracking-tight text-foreground sm:text-2xl text-left m-0">
				{apiTitle}
			</h1>
			{#if apiVersion}
				<Badge variant="outline" class="font-mono text-xs">{apiVersion}</Badge>
			{/if}
			<Badge variant="secondary" class="font-mono text-xs">
				{totalOperations} operations
			</Badge>
		</div>
		{#if apiDescription}
			<p class="max-w-3xl text-sm text-muted-foreground whitespace-pre-line m-0">
				{apiDescription}
			</p>
		{/if}
		{#if servers.length > 0}
			<div class="flex flex-wrap items-center gap-2 pt-1">
				{#each servers as serverUrl (serverUrl)}
					<span class="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 font-mono text-xs text-muted-foreground break-all">
						<Globe class="size-3 shrink-0" />
						{serverUrl}
					</span>
				{/each}
			</div>
		{/if}
		{#if needsAuthSetup}
			<a
				href={config.linkSupport.createLink({ page: PAGE.SETTING })}
				class="mt-1 flex items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/5 px-3.5 py-2.5 text-xs text-foreground no-underline transition-colors hover:bg-amber-500/10"
				data-testid="auth-setup-banner"
			>
				<span class="inline-flex items-center gap-2">
					<KeyRound class="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
					<span>
						This API defines authentication ({detectedSecurity.map((s) => s.schemeName).join(", ")}). Configure a Bearer token, custom secret, or OAuth 2.0 in Settings.
					</span>
				</span>
				<ArrowRight class="size-4 shrink-0 text-muted-foreground" />
			</a>
		{/if}
	</section>

	<!-- Favorites -->
	<section class="flex flex-col gap-3">
		<div class="flex items-center gap-2">
			<Star class="size-4 fill-amber-400 text-amber-500" />
			<h2 class="text-sm font-semibold text-foreground m-0">Favorites</h2>
		</div>
		<FavoritesList {config} variant="cards" />
	</section>

	<!-- Entry Points -->
	{#if entryPoints.length > 0}
		<section class="flex flex-col gap-3">
			<div class="flex items-center gap-2">
				<Compass class="size-4 text-muted-foreground" />
				<h2 class="text-sm font-semibold text-foreground m-0">Start Exploring</h2>
			</div>
			<div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
				{#each entryPoints as op (`${op.method}:${op.path}`)}
					<a
						href={config.linkSupport.createLink({
							page: PAGE.OPERATION,
							restPath: op.path,
							restMethod: op.method,
						})}
						class="group flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3.5 py-2.5 no-underline transition-colors hover:border-foreground/30 hover:bg-accent/40"
					>
						<div class="min-w-0 flex flex-col gap-0.5">
							<div class="flex items-center gap-2">
								<MethodBadge method={op.method} size="xs" />
								<span class="truncate font-mono text-xs font-medium text-foreground">
									{op.path}
								</span>
							</div>
							{#if op.summary}
								<span class="truncate text-xs text-muted-foreground">
									{op.summary}
								</span>
							{/if}
						</div>
						<ArrowRight class="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
					</a>
				{/each}
			</div>
		</section>
	{/if}

	<!-- Raw OpenAPI Spec (Secondary) -->
	<section class="flex flex-col gap-2">
		<button
			type="button"
			onclick={() => (showRawSpec = !showRawSpec)}
			class="inline-flex w-fit items-center gap-2 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground cursor-pointer"
		>
			<Code2 class="size-3.5" />
			<span>{showRawSpec ? "Hide OpenAPI Specification" : "Inspect OpenAPI Specification"}</span>
		</button>
		{#if showRawSpec}
			<Card>
				<CardContent class="p-2">
					<GeneralJsonCard data={document} title="OpenAPI Document" open={true} />
				</CardContent>
			</Card>
		{/if}
	</section>
</div>
