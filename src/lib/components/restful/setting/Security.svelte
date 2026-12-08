<script lang="ts">
	import { onMount } from "svelte";
	import { get } from "svelte/store";
	import {
		Check,
		Copy,
		Eye,
		EyeOff,
		KeyRound,
		Link2,
		Plus,
		Trash2,
		Unlink,
	} from "@lucide/svelte";
	import type { OpenAPI } from "openapi-types";
	import type { RestfulComponentConfig } from "$lib/restful/RestfulInterfaces";
	import type {
		ApiKeyAuthLocation,
		ApiKeyAuthSettings,
		OAuth2PkceSettings,
		RequestSettings,
	} from "$lib/types/request-config";
	import {
		SecurityApplyPlugin,
		type OAuth2Status,
	} from "$lib/restful/security/SecurityApplyPlugin";
	import {
		findAuthorizationCodeFlows,
		OAUTH2_CALLBACK_PATH,
		OAUTH2_CODE_PARAM,
		OAUTH2_ERROR_PARAM,
		OAUTH2_STATE_PARAM,
	} from "$lib/restful/security/oauth2Pkce";
	import {
		detectSecuritySchemes,
		normalizeBearerToken,
		OAUTH2_PROVIDER_PRESETS,
		type OAuth2ProviderPreset,
	} from "$lib/restful/security/securitySchemes";
	import { notifyMessage } from "$lib/stores/ui";
	import { withAppBase } from "$lib/utils/app-base";
	import { isServerBuildMode } from "$lib/utils/build-mode";
	import { Button } from "$lib/components/ui/button";
	import { Input } from "$lib/components/ui/input";
	import { Select } from "$lib/components/ui/select";
	import { Checkbox } from "$lib/components/ui/checkbox";
	import { Badge } from "$lib/components/ui/badge";
	import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from "$lib/components/ui/card";

	let {
		config,
		document,
	}: { config: RestfulComponentConfig; document?: OpenAPI.Document } = $props();

	const plugin = $derived(
		config.additionalPlugins.find(
			(p): p is SecurityApplyPlugin => p instanceof SecurityApplyPlugin,
		),
	);
	const detectedSchemes = $derived(detectSecuritySchemes(document));
	const detectedApiKeySchemes = $derived(
		detectedSchemes.filter((s) => s.kind === "apiKey"),
	);
	const flows = $derived(findAuthorizationCodeFlows(document));
	const redirectUri =
		typeof window !== "undefined"
			? window.location.origin + withAppBase(OAUTH2_CALLBACK_PATH)
			: OAUTH2_CALLBACK_PATH;
	const canConnect = isServerBuildMode();

	// Token & API Key state
	let bearerToken = $state("");
	let bearerPersist = $state(false);
	let showBearerToken = $state(false);
	let apiKeys = $state<
		{ name: string; in: ApiKeyAuthLocation; value: string; persist: boolean; visible: boolean }[]
	>([]);

	// OAuth 2.0 PKCE state
	let schemeName = $state("");
	let clientId = $state({ value: "", persist: true });
	let authorizationUrl = $state({ value: "", persist: true });
	let tokenUrl = $state({ value: "", persist: true });
	let scopes = $state<{ value: string[]; persist: boolean }>({ value: [], persist: true });
	let scopeText = $state("");
	let offlineAccess = $state({ value: false, persist: true });
	let persistRefreshToken = $state(false);
	let status = $state<OAuth2Status>("empty");
	let expiresAt = $state<number | undefined>(undefined);
	let errorMessage = $state("");
	let busy = $state(false);
	let redirectCopied = $state(false);

	const selectedFlow = $derived(flows.find((f) => f.schemeName === schemeName));
	const availableScopes = $derived(Object.entries(selectedFlow?.scopes ?? {}));
	const hasStaticCredentials = $derived(
		Boolean(normalizeBearerToken(bearerToken)) ||
			apiKeys.some((k) => k.name.trim().length > 0 && k.value.trim().length > 0),
	);
	const firstApiKeyValue = $derived(
		apiKeys.find((k) => k.name.trim().toLowerCase() === "apikey" && k.value.trim())?.value.trim() ?? "",
	);

	function refreshStatus() {
		status = plugin?.getStatus() ?? "empty";
		expiresAt = plugin?.getToken()?.expiresAt;
	}

	function addApiKeyRow(name = "", location: ApiKeyAuthLocation = "header") {
		apiKeys = [
			...apiKeys,
			{ name, in: location, value: "", persist: false, visible: false },
		];
	}

	function removeApiKeyRow(index: number) {
		apiKeys = apiKeys.filter((_, i) => i !== index);
	}

	function copyApiKeyToBearer() {
		if (!firstApiKeyValue) return;
		bearerToken = firstApiKeyValue;
		saveCredentials();
		notifyMessage.notify("Copied apikey to Bearer token");
	}

	function saveCredentials() {
		const cleanedToken = normalizeBearerToken(bearerToken);
		bearerToken = cleanedToken;
		const cleanedKeys: ApiKeyAuthSettings[] = apiKeys
			.filter((k) => k.name.trim().length > 0)
			.map((k) => ({
				name: k.name.trim(),
				in: k.in,
				value: k.value.trim(),
				persist: k.persist,
			}));

		config.storage.requestSetting.update((current: RequestSettings) => ({
			...current,
			security: {
				...current.security,
				bearer: cleanedToken
					? { token: { value: cleanedToken, persist: bearerPersist } }
					: undefined,
				apiKeys: cleanedKeys.length > 0 ? cleanedKeys : undefined,
			},
		}));
	}

	function onSaveCredentials() {
		saveCredentials();
		notifyMessage.notify("Saved token and API key credentials");
	}

	function onClearCredentials() {
		bearerToken = "";
		bearerPersist = false;
		apiKeys = [];
		config.storage.requestSetting.update((current: RequestSettings) => ({
			...current,
			security: {
				...current.security,
				bearer: undefined,
				apiKeys: undefined,
			},
		}));
		notifyMessage.notify("Cleared token and API key credentials");
	}

	function applyFlowDefaults(name: string) {
		const flow = flows.find((f) => f.schemeName === name);
		if (!flow) return;
		authorizationUrl.value = flow.authorizationUrl;
		tokenUrl.value = flow.tokenUrl;
		scopes.value = scopes.value.filter((s) => s in flow.scopes);
	}

	function applyOAuthPreset(preset: OAuth2ProviderPreset) {
		authorizationUrl.value = preset.authorizationUrl;
		tokenUrl.value = preset.tokenUrl;
		if (preset.defaultScopes.length > 0) {
			scopes.value = [...preset.defaultScopes];
			scopeText = preset.defaultScopes.join(" ");
		}
	}

	function toggleScope(scope: string, checked: boolean) {
		if (checked) {
			if (!scopes.value.includes(scope)) {
				scopes.value = [...scopes.value, scope];
			}
		} else {
			scopes.value = scopes.value.filter((s) => s !== scope);
		}
	}

	function currentScopes(): string[] {
		if (availableScopes.length > 0) {
			return scopes.value;
		}
		return scopeText.split(/\s+/).filter(Boolean);
	}

	function toSettings(current: OAuth2PkceSettings | undefined): OAuth2PkceSettings {
		return {
			clientId: { value: clientId.value.trim(), persist: clientId.persist },
			authorizationUrl: { value: authorizationUrl.value.trim(), persist: authorizationUrl.persist },
			tokenUrl: { value: tokenUrl.value.trim(), persist: tokenUrl.persist },
			scopes: { value: currentScopes(), persist: scopes.persist },
			offlineAccess: { value: offlineAccess.value, persist: offlineAccess.persist },
			refreshToken: {
				value: current?.refreshToken?.value ?? "",
				persist: offlineAccess.value && persistRefreshToken,
			},
		};
	}

	function save() {
		config.storage.requestSetting.update((current: RequestSettings) => ({
			...current,
			security: {
				...current.security,
				oauth2Pkce: toSettings(current.security?.oauth2Pkce),
			},
		}));
	}

	function onSave() {
		save();
		notifyMessage.notify("Saved security settings");
	}

	async function connect() {
		if (!plugin) return;
		errorMessage = "";
		busy = true;
		try {
			save();
			const url = await plugin.beginAuthorization({
				redirectUri,
				returnUrl: window.location.href,
			});
			window.location.assign(url);
		} catch (error) {
			errorMessage = error instanceof Error ? error.message : String(error);
			busy = false;
		}
	}

	function disconnect() {
		plugin?.disconnect();
		refreshStatus();
		notifyMessage.notify("Disconnected");
	}

	async function copyRedirectUri() {
		await navigator.clipboard.writeText(redirectUri);
		redirectCopied = true;
		notifyMessage.notify("Copied Redirect URI");
		setTimeout(() => {
			redirectCopied = false;
		}, 1400);
	}

	async function handleCallback() {
		const url = new URL(window.location.href);
		const code = url.searchParams.get(OAUTH2_CODE_PARAM);
		const state = url.searchParams.get(OAUTH2_STATE_PARAM);
		const error = url.searchParams.get(OAUTH2_ERROR_PARAM);
		if (!code && !error) return;
		busy = true;
		try {
			if (error) {
				throw new Error(`Authorization failed: ${error}`);
			}
			if (plugin && code && state) {
				await plugin.completeAuthorization({ code, state });
				notifyMessage.notify("Connected");
			}
		} catch (e) {
			errorMessage = e instanceof Error ? e.message : String(e);
			notifyMessage.notify(errorMessage);
		} finally {
			busy = false;
			refreshStatus();
		}
		for (const name of [OAUTH2_CODE_PARAM, OAUTH2_STATE_PARAM, OAUTH2_ERROR_PARAM]) {
			url.searchParams.delete(name);
		}
		history.replaceState(window.history.state, "", url.toString());
	}

	onMount(() => {
		const security = (get(config.storage.requestSetting) as RequestSettings).security;

		// Hydrate Bearer Token & API Keys
		bearerToken = security?.bearer?.token?.value ?? "";
		bearerPersist = security?.bearer?.token?.persist === true;
		apiKeys = (security?.apiKeys ?? []).map((entry) => ({
			name: entry.name ?? "",
			in: entry.in === "query" ? "query" : "header",
			value: entry.value ?? "",
			persist: entry.persist === true,
			visible: false,
		}));

		// Hydrate OAuth 2.0 PKCE
		const stored = security?.oauth2Pkce;
		clientId = { value: stored?.clientId?.value ?? "", persist: stored?.clientId?.persist !== false };
		authorizationUrl = {
			value: stored?.authorizationUrl?.value ?? "",
			persist: stored?.authorizationUrl?.persist !== false,
		};
		tokenUrl = { value: stored?.tokenUrl?.value ?? "", persist: stored?.tokenUrl?.persist !== false };
		scopes = { value: stored?.scopes?.value ?? [], persist: stored?.scopes?.persist !== false };
		scopeText = scopes.value.join(" ");
		offlineAccess = {
			value: stored?.offlineAccess?.value ?? false,
			persist: stored?.offlineAccess?.persist !== false,
		};
		persistRefreshToken = stored?.refreshToken?.persist === true;

		const matched = flows.find(
			(f) => f.authorizationUrl === authorizationUrl.value && f.tokenUrl === tokenUrl.value,
		);
		schemeName = matched?.schemeName ?? flows[0]?.schemeName ?? "";
		if (!matched && !authorizationUrl.value && !tokenUrl.value) {
			applyFlowDefaults(schemeName);
		}
		refreshStatus();
		void handleCallback();
	});
</script>

<div class="flex flex-col gap-5">
	<!-- Bearer Token & API Key Card -->
	<Card data-testid="token-auth-card">
		<CardHeader>
			<div class="flex flex-wrap items-center justify-between gap-2">
				<CardTitle class="flex items-center gap-2">
					<KeyRound class="size-4 text-muted-foreground" />
					<span>Bearer Token &amp; API Keys</span>
				</CardTitle>
				<Badge
					variant={hasStaticCredentials ? "default" : "secondary"}
					data-testid="token-auth-status"
				>
					{hasStaticCredentials ? "Configured" : "Empty"}
				</Badge>
			</div>
			<CardDescription>
				Configure Personal Access Tokens (Vercel, Supabase Management) or API Keys (Supabase PostgREST <code class="font-mono">apikey</code>). Manual headers in Request settings override these values.
			</CardDescription>
		</CardHeader>

		<CardContent class="flex flex-col gap-4">
			{#if detectedSchemes.length > 0}
				<div class="flex flex-wrap items-center gap-1.5">
					<span class="text-[11px] font-medium text-muted-foreground">Detected in spec:</span>
					{#each detectedSchemes as scheme (`${scheme.kind}:${scheme.schemeName}`)}
						<Badge variant="outline" class="font-mono text-[10px]">
							{#if scheme.kind === "bearer"}
								Bearer ({scheme.schemeName})
							{:else if scheme.kind === "apiKey"}
								API Key {scheme.in}: {scheme.name}
							{:else}
								OAuth2 ({scheme.schemeName})
							{/if}
						</Badge>
					{/each}
				</div>
			{/if}

			<!-- Bearer Token -->
			<div class="flex flex-col gap-1.5">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<label for="security-bearer-token" class="text-xs font-medium text-foreground">
						Bearer Token (<code class="font-mono text-[11px]">Authorization: Bearer</code>)
					</label>
					{#if firstApiKeyValue && !normalizeBearerToken(bearerToken)}
						<Button variant="ghost" size="sm" onclick={copyApiKeyToBearer} class="h-6 px-2 text-[11px]">
							Use apikey as Bearer
						</Button>
					{/if}
				</div>
				<div class="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-center">
					<Input
						id="security-bearer-token"
						type={showBearerToken ? "text" : "password"}
						bind:value={bearerToken}
						placeholder="Personal Access Token (Vercel, sbp_..., or JWT)"
						class="font-mono text-xs"
					/>
					<Button
						variant="ghost"
						size="icon-sm"
						onclick={() => (showBearerToken = !showBearerToken)}
						aria-label={showBearerToken ? "Hide Bearer token" : "Show Bearer token"}
					>
						{#if showBearerToken}
							<EyeOff class="size-4" />
						{:else}
							<Eye class="size-4" />
						{/if}
					</Button>
					<Checkbox bind:checked={bearerPersist} label="Persist" class="text-xs" />
				</div>
				<p class="m-0 text-[11px] text-muted-foreground">
					Unchecked by default so tokens stay in this browser session and are stripped when saving to server ConfigStore.
				</p>
			</div>

			<!-- API Keys -->
			<div class="flex flex-col gap-2">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<span class="text-xs font-medium text-foreground">API Keys</span>
					<div class="flex flex-wrap items-center gap-1.5">
						{#each detectedApiKeySchemes as scheme (scheme.schemeName)}
							{#if !apiKeys.some((k) => k.name.toLowerCase() === scheme.name.toLowerCase())}
								<Button
									variant="outline"
									size="sm"
									onclick={() => addApiKeyRow(scheme.name, scheme.in)}
									class="h-7 px-2 text-[11px]"
								>
									<Plus class="size-3" />
									<span>Add {scheme.name}</span>
								</Button>
							{/if}
						{/each}
						<Button variant="outline" size="sm" onclick={() => addApiKeyRow()} class="h-7 px-2.5 text-xs">
							<Plus class="size-3.5" />
							<span>Add Key</span>
						</Button>
					</div>
				</div>

				{#if apiKeys.length === 0}
					<p class="m-0 text-xs text-muted-foreground">
						No API keys configured. Add a key such as <code class="font-mono">apikey</code> for Supabase PostgREST.
					</p>
				{:else}
					<div class="flex flex-col gap-2">
						{#each apiKeys as keyEntry, index (index)}
							<div class="grid grid-cols-1 gap-2 rounded-md border border-border bg-background/50 p-2.5 sm:grid-cols-[minmax(0,9rem)_6.5rem_minmax(0,1fr)_auto_auto_auto] sm:items-center">
								<Input
									bind:value={keyEntry.name}
									placeholder="Key name (e.g. apikey)"
									class="font-mono text-xs"
								/>
								<Select bind:value={keyEntry.in} class="text-xs">
									<option value="header">header</option>
									<option value="query">query</option>
								</Select>
								<Input
									type={keyEntry.visible ? "text" : "password"}
									bind:value={keyEntry.value}
									placeholder="Key value"
									class="font-mono text-xs"
								/>
								<Button
									variant="ghost"
									size="icon-sm"
									onclick={() => (keyEntry.visible = !keyEntry.visible)}
									aria-label={keyEntry.visible ? "Hide key value" : "Show key value"}
								>
									{#if keyEntry.visible}
										<EyeOff class="size-4" />
									{:else}
										<Eye class="size-4" />
									{/if}
								</Button>
								<Checkbox bind:checked={keyEntry.persist} label="Persist" class="text-xs" />
								<Button
									variant="ghost"
									size="icon-sm"
									onclick={() => removeApiKeyRow(index)}
									aria-label="Remove API key"
									class="text-muted-foreground hover:text-destructive"
								>
									<Trash2 class="size-4" />
								</Button>
							</div>
						{/each}
					</div>
				{/if}
			</div>
		</CardContent>

		<CardFooter class="justify-end">
			<Button variant="outline" onclick={onClearCredentials}>Clear Credentials</Button>
			<Button onclick={onSaveCredentials} data-testid="save-credentials-button">Save Credentials</Button>
		</CardFooter>
	</Card>

	<!-- OAuth 2.0 Authorization Code + PKCE Card -->
	<Card>
		<CardHeader>
			<div class="flex flex-wrap items-center justify-between gap-2">
				<CardTitle>OAuth 2.0 Authorization Code + PKCE</CardTitle>
				<div class="flex items-center gap-2" data-testid="oauth-status">
					<Badge
						variant={status === "connected" ? "default" : status === "expired" ? "destructive" : "secondary"}
					>
						{status === "connected" ? "Connected" : status === "expired" ? "Expired" : "Empty"}
					</Badge>
					{#if status === "connected" && expiresAt}
						<span class="text-[11px] text-muted-foreground">
							expires {new Date(expiresAt).toLocaleString()}
						</span>
					{/if}
				</div>
			</div>
			<CardDescription>
				The access token is kept in this browser session and sent as <code class="font-mono">Authorization: Bearer</code>.
			</CardDescription>
		</CardHeader>

		<CardContent class="flex flex-col gap-4">
			{#if flows.length > 1}
				<div class="flex flex-wrap gap-2">
					{#each flows as flow (flow.schemeName)}
						<button
							type="button"
							onclick={() => {
								schemeName = flow.schemeName;
								applyFlowDefaults(flow.schemeName);
							}}
							class="rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer {schemeName === flow.schemeName ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-muted/40 text-foreground hover:bg-accent'}"
						>
							{flow.schemeName}
						</button>
					{/each}
				</div>
			{:else if flows.length === 0}
				<div class="flex flex-wrap items-center gap-2">
					<p class="m-0 text-xs text-muted-foreground">
						No OAuth 2.0 authorization code flow found in the document. Enter the URLs manually or use a preset:
					</p>
					{#each OAUTH2_PROVIDER_PRESETS as preset (preset.id)}
						<Button
							variant="outline"
							size="sm"
							onclick={() => applyOAuthPreset(preset)}
							title={preset.description}
							class="h-7 px-2 text-xs"
						>
							{preset.label}
						</Button>
					{/each}
				</div>
			{/if}

			<div class="flex flex-col gap-3">
				<div class="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
					<div class="flex flex-col gap-1">
						<label for="oauth-client-id" class="text-xs font-medium text-foreground">Client ID</label>
						<Input id="oauth-client-id" bind:value={clientId.value} class="font-mono text-xs" />
					</div>
					<div class="pb-2">
						<Checkbox bind:checked={clientId.persist} label="Persist" class="text-xs" />
					</div>
				</div>

				<div class="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
					<div class="flex flex-col gap-1">
						<label for="oauth-auth-url" class="text-xs font-medium text-foreground">Authorization URL</label>
						<Input id="oauth-auth-url" bind:value={authorizationUrl.value} class="font-mono text-xs" />
					</div>
					<div class="pb-2">
						<Checkbox bind:checked={authorizationUrl.persist} label="Persist" class="text-xs" />
					</div>
				</div>

				<div class="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
					<div class="flex flex-col gap-1">
						<label for="oauth-token-url" class="text-xs font-medium text-foreground">Token URL</label>
						<Input id="oauth-token-url" bind:value={tokenUrl.value} class="font-mono text-xs" />
					</div>
					<div class="pb-2">
						<Checkbox bind:checked={tokenUrl.persist} label="Persist" class="text-xs" />
					</div>
				</div>
			</div>

			<div class="flex flex-col gap-2">
				<span class="text-xs font-medium text-foreground">Scopes</span>
				{#if availableScopes.length > 0}
					<div class="flex flex-wrap gap-3 rounded-md border border-border bg-background/50 p-3">
						{#each availableScopes as [scope, description] (scope)}
							<div title={description}>
								<Checkbox
									checked={scopes.value.includes(scope)}
									onCheckedChange={(checked) => toggleScope(scope, checked)}
									label={scope}
									class="text-xs font-mono"
								/>
							</div>
						{/each}
					</div>
				{:else}
					<Input
						bind:value={scopeText}
						placeholder="Scopes (space separated)"
						class="font-mono text-xs"
					/>
				{/if}
				<Checkbox bind:checked={scopes.persist} label="Persist scopes" class="text-xs" />
			</div>

			<div class="flex flex-col gap-2">
				<div class="flex flex-wrap items-center gap-4">
					<Checkbox
						bind:checked={offlineAccess.value}
						label="Offline access (request refresh token)"
						class="text-xs"
					/>
					<Checkbox bind:checked={offlineAccess.persist} label="Persist" class="text-xs" />
				</div>
				{#if offlineAccess.value}
					<div class="pl-6">
						<Checkbox
							bind:checked={persistRefreshToken}
							label="Persist refresh token"
							class="text-xs"
						/>
					</div>
				{/if}
			</div>

			<div class="flex flex-col gap-1.5">
				<span class="text-xs font-medium text-foreground">
					Redirect URI (register this in the provider app)
				</span>
				<div class="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/50 px-3 py-2">
					<code class="min-w-0 flex-1 break-all font-mono text-xs text-foreground" data-testid="oauth-redirect-uri">
						{redirectUri}
					</code>
					<Button
						variant="ghost"
						size="icon-sm"
						onclick={copyRedirectUri}
						aria-label="Copy Redirect URI"
						class="h-7 w-7 shrink-0"
					>
						{#if redirectCopied}
							<Check class="size-3.5 text-emerald-600" />
						{:else}
							<Copy class="size-3.5" />
						{/if}
					</Button>
				</div>
				{#if !canConnect}
					<p class="m-0 text-xs text-muted-foreground">
						Connect requires the server build (the callback route is not available in static builds).
					</p>
				{/if}
			</div>

			{#if errorMessage}
				<p class="m-0 text-xs text-destructive">{errorMessage}</p>
			{/if}
		</CardContent>

		<CardFooter class="justify-end">
			<Button variant="outline" onclick={onSave}>Save</Button>
			{#if status === "connected"}
				<Button variant="destructive" onclick={disconnect}>
					<Unlink class="size-4" />
					<span>Disconnect</span>
				</Button>
			{:else}
				<Button onclick={connect} disabled={!canConnect || busy || !plugin}>
					<Link2 class="size-4" />
					<span>Connect</span>
				</Button>
			{/if}
		</CardFooter>
	</Card>
</div>
