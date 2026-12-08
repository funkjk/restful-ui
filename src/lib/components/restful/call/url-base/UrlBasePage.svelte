<script lang="ts">
	import { ArrowRight, Globe, Sparkles } from "@lucide/svelte";
	import { getDefaultProxyBaseUrl } from "$lib/utils/proxy";
	import {
		SUPABASE_MANAGEMENT_OPENAPI_URL,
		VERCEL_OPENAPI_URL,
	} from "$lib/restful/providerPresets";
	import { Button } from "$lib/components/ui/button";
	import { Input } from "$lib/components/ui/input";
	import { Checkbox } from "$lib/components/ui/checkbox";

	let {
		editingUrl = $bindable(""),
		useProxy = $bindable(false),
		proxyBaseUrl = $bindable(getDefaultProxyBaseUrl()),
		onSet,
	}: {
		editingUrl?: string;
		useProxy?: boolean;
		proxyBaseUrl?: string;
		onSet: (url: string, proxy: { use: boolean; base: string }) => void;
	} = $props();

	const basePath =
		typeof window !== "undefined"
			? window.location.origin + import.meta.env.BUILD_BASE_PATH
			: "";

	const sampleOasFiles = [
		{
			name: "Sample Config API",
			url: `${basePath}/oas/restful-api-sample-config.yaml`,
			description: "Bundled RESTful sample",
			useProxy: false,
		},
		{
			name: "Vercel API",
			url: VERCEL_OPENAPI_URL,
			description: "Vercel REST API (OpenAPI, uses CORS proxy)",
			useProxy: true,
		},
		{
			name: "Supabase Management API",
			url: SUPABASE_MANAGEMENT_OPENAPI_URL,
			description: "Supabase Management API (OpenAPI, uses CORS proxy)",
			useProxy: true,
		},
		{
			name: "GitHub API",
			url: "https://raw.githubusercontent.com/github/rest-api-description/main/descriptions/api.github.com/api.github.com.json",
			description: "GitHub REST API v3",
			useProxy: false,
		},
		{
			name: "CloudHub API",
			url: `${basePath}/oas/cloudhub-api-1.0.33-fat-oas.json`,
			description: "Bundled CloudHub OAS",
			useProxy: false,
		},
		{
			name: "Backlog API",
			url: `${basePath}/oas/backlog_oas.yml`,
			description: "Bundled Backlog OAS",
			useProxy: false,
		},
		{
			name: "Quip API",
			url: "https://quip.com/dev/automation/documentation/current/openapi-specs",
			description: "Quip REST API",
			useProxy: true,
		},
	];

	function selectSampleFile(file: (typeof sampleOasFiles)[number]) {
		editingUrl = file.url;
		useProxy = file.useProxy;
	}

	function setOpenApiUrl(targetUrl?: string, proxyOverride?: boolean) {
		const url = (targetUrl ?? editingUrl).trim();
		if (!url) return;
		editingUrl = url;
		const effectiveUseProxy = proxyOverride ?? useProxy;
		useProxy = effectiveUseProxy;
		onSet(url, {
			use: effectiveUseProxy,
			base: proxyBaseUrl.trim() || getDefaultProxyBaseUrl(),
		});
	}
</script>

<div class="flex flex-col gap-4 pt-2">
	<!-- Quick Sample Chips -->
	<div class="flex flex-col gap-1.5">
		<div class="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
			<Sparkles class="size-3.5" />
			<span>Quick samples</span>
		</div>
		<div class="flex flex-wrap gap-1.5">
			{#each sampleOasFiles as file (file.name)}
				<button
					type="button"
					onclick={() => selectSampleFile(file)}
					ondblclick={() => setOpenApiUrl(file.url, file.useProxy)}
					title={file.description}
					class="inline-flex items-center rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer {editingUrl === file.url ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-muted/40 text-foreground hover:bg-accent'}"
				>
					{file.name}
				</button>
			{/each}
		</div>
	</div>

	<!-- URL Input -->
	<div class="flex flex-col gap-1.5">
		<label for="openapi-url-input" class="text-xs font-medium text-foreground">
			OpenAPI URL
		</label>
		<div class="relative">
			<Globe class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
			<Input
				id="openapi-url-input"
				bind:value={editingUrl}
				placeholder="https://petstore.swagger.io/v2/swagger.json"
				class="pl-9 font-mono text-xs"
				onkeydown={(e) => {
					if (e.key === "Enter") {
						e.preventDefault();
						setOpenApiUrl();
					}
				}}
			/>
		</div>
	</div>

	<!-- CORS Proxy -->
	<div class="flex flex-col gap-2">
		<Checkbox
			bind:checked={useProxy}
			label="Use CORS proxy to fetch OpenAPI document"
		/>
		{#if useProxy}
			<div class="flex flex-col gap-1 pl-6">
				<label for="proxy-base-url-input" class="text-xs font-medium text-muted-foreground">
					Proxy base URL (cors-anywhere compatible)
				</label>
				<Input
					id="proxy-base-url-input"
					bind:value={proxyBaseUrl}
					placeholder={getDefaultProxyBaseUrl()}
					class="font-mono text-xs"
				/>
			</div>
		{/if}
	</div>

	<div class="flex justify-end">
		<Button
			onclick={() => setOpenApiUrl()}
			disabled={!editingUrl.trim()}
			class="w-full sm:w-auto"
			data-testid="load-url-spec-button"
		>
			<span>Open Explorer</span>
			<ArrowRight class="size-4" />
		</Button>
	</div>
</div>
