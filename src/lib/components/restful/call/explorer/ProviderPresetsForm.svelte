<script lang="ts">
	import { ArrowRight, Database, Eye, EyeOff, Layers, Server } from "@lucide/svelte";
	import {
		buildSupabaseManagementPreset,
		buildSupabasePostgrestPreset,
		buildVercelPreset,
		type ProviderLaunchPayload,
		type ProviderPresetId,
		type SupabasePostgrestSpecSource,
	} from "$lib/restful/providerPresets";
	import { getDefaultProxyBaseUrl } from "$lib/utils/proxy";
	import { Button } from "$lib/components/ui/button";
	import { Input } from "$lib/components/ui/input";
	import { Checkbox } from "$lib/components/ui/checkbox";
	import { Select } from "$lib/components/ui/select";
	import { Badge } from "$lib/components/ui/badge";

	let {
		proxyBaseUrl = $bindable(getDefaultProxyBaseUrl()),
		onSelectPreset,
	}: {
		proxyBaseUrl?: string;
		onSelectPreset: (
			payload: ProviderLaunchPayload,
			proxyBase: string,
		) => void;
	} = $props();

	let selectedProvider = $state<ProviderPresetId>("vercel");

	// Vercel state
	let vercelToken = $state("");
	let vercelTeamId = $state("");
	let vercelUseProxy = $state(true);
	let showVercelToken = $state(false);

	// Supabase Management state
	let supabaseMgmtToken = $state("");
	let supabaseMgmtUseProxy = $state(true);
	let showSupabaseMgmtToken = $state(false);

	// Supabase PostgREST state
	let postgrestProject = $state("");
	let postgrestApiKey = $state("");
	let postgrestBearerToken = $state("");
	let postgrestSchema = $state("public");
	let postgrestPreferRep = $state(true);
	let postgrestSpecSource = $state<SupabasePostgrestSpecSource>("postgrest");
	let postgrestMgmtToken = $state("");
	let postgrestUseProxy = $state(false);
	let showPostgrestKey = $state(false);
	let showPostgrestBearer = $state(false);
	let showPostgrestMgmtToken = $state(false);

	let errorMessage = $state("");

	const providers: {
		id: ProviderPresetId;
		title: string;
		subtitle: string;
		badge: string;
	}[] = [
		{
			id: "vercel",
			title: "Vercel REST API",
			subtitle: "Deployments, projects, domains, env vars",
			badge: "Bearer PAT",
		},
		{
			id: "supabase-management",
			title: "Supabase Management API",
			subtitle: "Organizations, projects, DB, Edge Functions",
			badge: "PAT / OAuth2",
		},
		{
			id: "supabase-postgrest",
			title: "Supabase Data API",
			subtitle: "Project tables & RPC via PostgREST",
			badge: "apikey + JWT",
		},
	];

	function launchVercel() {
		errorMessage = "";
		const payload = buildVercelPreset({
			token: vercelToken,
			teamId: vercelTeamId,
			useProxy: vercelUseProxy,
		});
		onSelectPreset(payload, proxyBaseUrl.trim() || getDefaultProxyBaseUrl());
	}

	function launchSupabaseManagement() {
		errorMessage = "";
		const payload = buildSupabaseManagementPreset({
			token: supabaseMgmtToken,
			useProxy: supabaseMgmtUseProxy,
		});
		onSelectPreset(payload, proxyBaseUrl.trim() || getDefaultProxyBaseUrl());
	}

	function launchSupabasePostgrest() {
		errorMessage = "";
		const result = buildSupabasePostgrestPreset({
			projectInput: postgrestProject,
			apiKey: postgrestApiKey,
			bearerToken: postgrestBearerToken,
			schema: postgrestSchema,
			preferRepresentation: postgrestPreferRep,
			specSource: postgrestSpecSource,
			managementToken: postgrestMgmtToken,
			useProxy: postgrestUseProxy,
		});
		if ("error" in result) {
			errorMessage = result.error;
			return;
		}
		onSelectPreset(result, proxyBaseUrl.trim() || getDefaultProxyBaseUrl());
	}
</script>

<div class="flex flex-col gap-4 pt-2" data-testid="provider-presets-form">
	<div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
		{#each providers as provider (provider.id)}
			{@const isSelected = selectedProvider === provider.id}
			<button
				type="button"
				onclick={() => {
					selectedProvider = provider.id;
					errorMessage = "";
				}}
				data-testid={`provider-card-${provider.id}`}
				class="flex flex-col items-start gap-1.5 rounded-lg border p-3 text-left transition-colors cursor-pointer {isSelected ? 'border-primary bg-primary/5 ring-1 ring-primary/30' : 'border-border bg-background/60 hover:border-foreground/30 hover:bg-accent/40'}"
			>
				<div class="flex w-full items-center justify-between gap-2">
					<span class="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
						{#if provider.id === "vercel"}
							<Server class="size-3.5 text-muted-foreground" />
						{:else if provider.id === "supabase-management"}
							<Layers class="size-3.5 text-muted-foreground" />
						{:else}
							<Database class="size-3.5 text-muted-foreground" />
						{/if}
						<span>{provider.title}</span>
					</span>
				</div>
				<span class="text-[11px] leading-snug text-muted-foreground">
					{provider.subtitle}
				</span>
				<Badge variant="outline" class="mt-0.5 font-mono text-[10px]">
					{provider.badge}
				</Badge>
			</button>
		{/each}
	</div>

	{#if selectedProvider === "vercel"}
		<div class="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-3.5">
			<div class="flex flex-col gap-0.5">
				<span class="text-xs font-semibold text-foreground">Vercel REST API Setup</span>
				<span class="text-[11px] text-muted-foreground">
					Loads <code class="font-mono">https://openapi.vercel.sh/</code> targeting <code class="font-mono">https://api.vercel.com</code>. Credentials stay in browser session only unless persisted later.
				</span>
			</div>

			<div class="flex flex-col gap-1">
				<label for="vercel-token" class="text-xs font-medium text-foreground">
					Personal Access Token (optional)
				</label>
				<div class="flex items-center gap-1.5">
					<Input
						id="vercel-token"
						type={showVercelToken ? "text" : "password"}
						bind:value={vercelToken}
						placeholder="Leave blank to configure later in Settings -> Security"
						class="font-mono text-xs"
					/>
					<Button
						variant="ghost"
						size="icon-sm"
						onclick={() => (showVercelToken = !showVercelToken)}
						aria-label={showVercelToken ? "Hide token" : "Show token"}
					>
						{#if showVercelToken}
							<EyeOff class="size-4" />
						{:else}
							<Eye class="size-4" />
						{/if}
					</Button>
				</div>
			</div>

			<div class="flex flex-col gap-1">
				<label for="vercel-team-id" class="text-xs font-medium text-foreground">
					Team ID (optional)
				</label>
				<Input
					id="vercel-team-id"
					bind:value={vercelTeamId}
					placeholder="team_xxxxxxxxxxxx (appended as ?teamId=...)"
					class="font-mono text-xs"
				/>
			</div>

			<Checkbox
				bind:checked={vercelUseProxy}
				label="Use CORS proxy (recommended for browser requests to Vercel API)"
			/>

			<div class="flex justify-end pt-1">
				<Button onclick={launchVercel} data-testid="launch-vercel-button">
					<span>Open Vercel Explorer</span>
					<ArrowRight class="size-4" />
				</Button>
			</div>
		</div>
	{:else if selectedProvider === "supabase-management"}
		<div class="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-3.5">
			<div class="flex flex-col gap-0.5">
				<span class="text-xs font-semibold text-foreground">Supabase Management API Setup</span>
				<span class="text-[11px] text-muted-foreground">
					Loads <code class="font-mono">https://api.supabase.com/api/v1-json</code> targeting <code class="font-mono">https://api.supabase.com</code>. Supports Personal Access Token or OAuth 2.0 in Settings.
				</span>
			</div>

			<div class="flex flex-col gap-1">
				<label for="supabase-mgmt-token" class="text-xs font-medium text-foreground">
					Personal Access Token (optional)
				</label>
				<div class="flex items-center gap-1.5">
					<Input
						id="supabase-mgmt-token"
						type={showSupabaseMgmtToken ? "text" : "password"}
						bind:value={supabaseMgmtToken}
						placeholder="sbp_... (or configure OAuth 2.0 in Settings -> Security)"
						class="font-mono text-xs"
					/>
					<Button
						variant="ghost"
						size="icon-sm"
						onclick={() => (showSupabaseMgmtToken = !showSupabaseMgmtToken)}
						aria-label={showSupabaseMgmtToken ? "Hide token" : "Show token"}
					>
						{#if showSupabaseMgmtToken}
							<EyeOff class="size-4" />
						{:else}
							<Eye class="size-4" />
						{/if}
					</Button>
				</div>
			</div>

			<Checkbox
				bind:checked={supabaseMgmtUseProxy}
				label="Use CORS proxy (recommended for browser requests to Supabase Management API)"
			/>

			<div class="flex justify-end pt-1">
				<Button onclick={launchSupabaseManagement} data-testid="launch-supabase-mgmt-button">
					<span>Open Supabase Management Explorer</span>
					<ArrowRight class="size-4" />
				</Button>
			</div>
		</div>
	{:else}
		<div class="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-3.5">
			<div class="flex flex-col gap-0.5">
				<span class="text-xs font-semibold text-foreground">Supabase Data API (PostgREST) Setup</span>
				<span class="text-[11px] text-muted-foreground">
					Dynamically loads your project's database OpenAPI schema and configures <code class="font-mono">apikey</code>, Bearer auth, and base URL.
				</span>
			</div>

			<div class="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_10rem]">
				<div class="flex flex-col gap-1">
					<label for="postgrest-project" class="text-xs font-medium text-foreground">
						Project Ref or URL<span class="ml-0.5 text-destructive">*</span>
					</label>
					<Input
						id="postgrest-project"
						bind:value={postgrestProject}
						placeholder="abcdefghijklmnop or https://abcdefghijklmnop.supabase.co"
						class="font-mono text-xs"
					/>
				</div>

				<div class="flex flex-col gap-1">
					<label for="postgrest-schema" class="text-xs font-medium text-foreground">
						Schema
					</label>
					<Input
						id="postgrest-schema"
						bind:value={postgrestSchema}
						placeholder="public"
						class="font-mono text-xs"
					/>
				</div>
			</div>

			<div class="flex flex-col gap-1">
				<label for="postgrest-apikey" class="text-xs font-medium text-foreground">
					Project API Key (anon / publishable / service_role)
				</label>
				<div class="flex items-center gap-1.5">
					<Input
						id="postgrest-apikey"
						type={showPostgrestKey ? "text" : "password"}
						bind:value={postgrestApiKey}
						placeholder="Sent as apikey header (and Bearer token when JWT below is empty)"
						class="font-mono text-xs"
					/>
					<Button
						variant="ghost"
						size="icon-sm"
						onclick={() => (showPostgrestKey = !showPostgrestKey)}
						aria-label={showPostgrestKey ? "Hide API key" : "Show API key"}
					>
						{#if showPostgrestKey}
							<EyeOff class="size-4" />
						{:else}
							<Eye class="size-4" />
						{/if}
					</Button>
				</div>
			</div>

			<div class="flex flex-col gap-1">
				<label for="postgrest-bearer" class="text-xs font-medium text-foreground">
					User JWT / Bearer Token (optional)
				</label>
				<div class="flex items-center gap-1.5">
					<Input
						id="postgrest-bearer"
						type={showPostgrestBearer ? "text" : "password"}
						bind:value={postgrestBearerToken}
						placeholder="Optional user JWT for RLS; defaults to Project API Key"
						class="font-mono text-xs"
					/>
					<Button
						variant="ghost"
						size="icon-sm"
						onclick={() => (showPostgrestBearer = !showPostgrestBearer)}
						aria-label={showPostgrestBearer ? "Hide JWT" : "Show JWT"}
					>
						{#if showPostgrestBearer}
							<EyeOff class="size-4" />
						{:else}
							<Eye class="size-4" />
						{/if}
					</Button>
				</div>
			</div>

			<div class="flex flex-col gap-1">
				<label for="postgrest-spec-source" class="text-xs font-medium text-foreground">
					OpenAPI Schema Source
				</label>
				<Select id="postgrest-spec-source" bind:value={postgrestSpecSource} class="text-xs">
					<option value="postgrest">Direct PostgREST (/rest/v1/) using Project API Key</option>
					<option value="management">Supabase Management API (/v1/projects/&#123;ref&#125;/database/openapi) using PAT</option>
				</Select>
			</div>

			{#if postgrestSpecSource === "management"}
				<div class="flex flex-col gap-1">
					<label for="postgrest-mgmt-token" class="text-xs font-medium text-foreground">
						Supabase Personal Access Token (for schema fetch)<span class="ml-0.5 text-destructive">*</span>
					</label>
					<div class="flex items-center gap-1.5">
						<Input
							id="postgrest-mgmt-token"
							type={showPostgrestMgmtToken ? "text" : "password"}
							bind:value={postgrestMgmtToken}
							placeholder="sbp_..."
							class="font-mono text-xs"
						/>
						<Button
							variant="ghost"
							size="icon-sm"
							onclick={() => (showPostgrestMgmtToken = !showPostgrestMgmtToken)}
							aria-label={showPostgrestMgmtToken ? "Hide PAT" : "Show PAT"}
						>
							{#if showPostgrestMgmtToken}
								<EyeOff class="size-4" />
							{:else}
								<Eye class="size-4" />
							{/if}
						</Button>
					</div>
				</div>
			{/if}

			<div class="flex flex-col gap-2">
				<Checkbox
					bind:checked={postgrestPreferRep}
					label="Send Prefer: return=representation (return rows on POST/PATCH/DELETE)"
				/>
				<Checkbox
					bind:checked={postgrestUseProxy}
					label="Use CORS proxy for Data API requests"
				/>
			</div>

			{#if errorMessage}
				<p class="m-0 text-xs text-destructive" role="alert">{errorMessage}</p>
			{/if}

			<div class="flex justify-end pt-1">
				<Button
					onclick={launchSupabasePostgrest}
					disabled={!postgrestProject.trim()}
					data-testid="launch-supabase-postgrest-button"
				>
					<span>Open Supabase Data Explorer</span>
					<ArrowRight class="size-4" />
				</Button>
			</div>
		</div>
	{/if}
</div>
