<script lang="ts">
	import { get } from "svelte/store";
	import { Copy, Download, Home, Trash2 } from "@lucide/svelte";
	import { goto } from "$app/navigation";
	import {
		RuningMode,
		type ConfigLoaderComponentConfig,
		type RestfulComponentConfig,
	} from "$lib/restful/RestfulInterfaces";
	import { notifyMessage } from "$lib/stores/ui";
	import { ensureEncryptionKey, getEncryptionKey } from "$lib/stores/encryptionKey";
	import { PAGE } from "$lib/utils/utils";
	import GeneralJsonCard from "$lib/components/common/GeneralJsonCard.svelte";
	import { getAppBasePath, withAppBase } from "$lib/utils/app-base";
	import type { ServerConfig } from "$lib/restful/config-server/ServerSupport";
	import {
		encryptServerConfigForClient,
		hasPersistablePlaintextSecrets,
		stripAllSecretsFromRequestSettings,
	} from "$lib/restful/crypto/clientConfigCrypto";
	import type { RequestSettings } from "$lib/types/request-config";
	import { toPersistedRequestSettings } from "$lib/types/request-config";
	import { PASTED_SPEC_LABEL } from "$lib/restful/specSource";
	import { Button } from "$lib/components/ui/button";
	import { Input } from "$lib/components/ui/input";
	import { Badge } from "$lib/components/ui/badge";
	import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from "$lib/components/ui/card";

	let { config }: { config: RestfulComponentConfig } = $props();

	let serverName = $state("");
	let openApiUrl = $state("");
	let openApiDocumentLabel = $state("");
	let openApiDocumentRaw = $state("");
	let serverVersion = $state("1.0.0");
	let timeout = $state(10000);
	let maxRetries = $state(3);

	$effect(() => {
		if (config.runningMode === RuningMode.LOAD_CONFIG) {
			const loaderConfig = config as ConfigLoaderComponentConfig;
			serverName = loaderConfig.config.serverName;
			openApiUrl = loaderConfig.config.openApiUrl ?? "";
			openApiDocumentRaw = loaderConfig.config.openApiDocumentRaw ?? "";
			openApiDocumentLabel =
				loaderConfig.config.openApiDocumentLabel ?? PASTED_SPEC_LABEL;
			serverVersion = loaderConfig.config.serverVersion;
			timeout = loaderConfig.config.timeout;
			maxRetries = loaderConfig.config.maxRetries;
		} else {
			openApiUrl = config.documentUrl ?? "";
			openApiDocumentRaw = config.documentRaw ?? "";
			openApiDocumentLabel = config.documentLabel ?? PASTED_SPEC_LABEL;
		}
	});

	const usingInlineDocument = $derived(
		Boolean(openApiDocumentRaw.trim()) && !openApiUrl.trim(),
	);

	function buildServerConfig(options?: { stripSecrets?: boolean }): ServerConfig {
		const rawRequestSettings = get(config.storage.requestSetting) as RequestSettings;
		const requestSettings = options?.stripSecrets
			? stripAllSecretsFromRequestSettings(toPersistedRequestSettings(rawRequestSettings))
			: toPersistedRequestSettings(rawRequestSettings);
		const linkMappings = get(config.storage.linkMappings);
		const favorites = get(config.storage.favorites);
		if (usingInlineDocument) {
			return {
				openApiDocumentRaw,
				openApiDocumentLabel:
					openApiDocumentLabel.trim() || PASTED_SPEC_LABEL,
				useProxy: false,
				serverName,
				serverVersion,
				timeout,
				maxRetries,
				requestSettings,
				linkMappings,
				favorites,
			};
		}
		return {
			openApiUrl,
			useProxy: requestSettings.useProxy,
			serverName,
			serverVersion,
			timeout,
			maxRetries,
			requestSettings,
			linkMappings,
			favorites,
		};
	}

	async function buildEncryptedServerConfig(): Promise<ServerConfig | null> {
		const candidate = buildServerConfig();
		if (hasPersistablePlaintextSecrets(candidate.requestSettings)) {
			const key = await ensureEncryptionKey({
				title: "Set Encryption Key to Persist Secrets",
				description:
					"Enter a passphrase to encrypt persisted credentials in your browser before saving to the server.",
			});
			if (!key) {
				notifyMessage.notify(
					"Canceled: encryption key is required to persist secrets",
				);
				return null;
			}
			return encryptServerConfigForClient(candidate, key);
		}
		return candidate;
	}

	// Never display raw plaintext secrets in the JSON preview card
	const serverConfigPreview = $derived(buildServerConfig({ stripSecrets: true }));

	async function save() {
		const request = await buildEncryptedServerConfig();
		if (!request) return;
		const response = await fetch(withAppBase("/api/configs"), {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(request),
		});
		if (response.ok) {
			notifyMessage.notify("Saved configuration");
			const data = await response.json();
			await goto(withAppBase(`/cid/${data.configurationId}/#?*page=setting`));
			window.location.reload();
		} else {
			const errorBody = await response.json().catch(() => null);
			notifyMessage.notify(
				"Save failed: " + (errorBody?.error || response.statusText),
			);
		}
	}

	async function update() {
		const loaderConfig = config as ConfigLoaderComponentConfig;
		const request = await buildEncryptedServerConfig();
		if (!request) return;
		const response = await fetch(
			withAppBase("/api/configs/" + loaderConfig.configurationId),
			{
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(request),
			},
		);
		if (response.ok) {
			notifyMessage.notify("Updated configuration");
			const updatedConfigResponse = await fetch(
				withAppBase("/api/configs/" + loaderConfig.configurationId),
			);
			if (updatedConfigResponse.ok) {
				const updatedConfig = await updatedConfigResponse.json();
				if (updatedConfig.config) {
					serverName = updatedConfig.config.serverName ?? serverName;
					openApiUrl = updatedConfig.config.openApiUrl ?? "";
					openApiDocumentRaw = updatedConfig.config.openApiDocumentRaw ?? "";
					openApiDocumentLabel =
						updatedConfig.config.openApiDocumentLabel ?? PASTED_SPEC_LABEL;
					serverVersion = updatedConfig.config.serverVersion ?? serverVersion;
					timeout = updatedConfig.config.timeout ?? timeout;
					maxRetries = updatedConfig.config.maxRetries ?? maxRetries;
					loaderConfig.config = {
						...loaderConfig.config,
						serverName,
						openApiUrl: openApiUrl || undefined,
						openApiDocumentRaw: openApiDocumentRaw || undefined,
						openApiDocumentLabel,
						serverVersion,
						timeout,
						maxRetries,
						useProxy: request.useProxy,
					};
				}
			}
		} else {
			const errorBody = await response.json().catch(() => null);
			notifyMessage.notify(
				"Update failed: " + (errorBody?.error || response.statusText),
			);
		}
	}

	function gotoTop() {
		const link = config.linkSupport.createLink({
			page: PAGE.TOP,
			basePath: getAppBasePath(),
		});
		goto(link);
	}

	async function deleteServer() {
		const loaderConfig = config as ConfigLoaderComponentConfig;
		const response = await fetch(
			"/api/configs/" + loaderConfig.configurationId,
			{ method: "DELETE" },
		);
		if (response.ok) {
			notifyMessage.notify("Deleted configuration");
			const link = config.linkSupport.createLink({
				page: PAGE.TOP,
				basePath: getAppBasePath(),
			});
			goto(link);
		} else {
			notifyMessage.notify("Delete failed: " + response.statusText);
		}
	}

	async function copyConfig() {
		const loaderConfig = config as ConfigLoaderComponentConfig;
		const response = await fetch("/api/configs/copy", {
			method: "POST",
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
			body: "configurationId=" + loaderConfig.configurationId,
		});
		if (response.ok) {
			notifyMessage.notify("Copied configuration");
			const data = await response.json();
			const link = config.linkSupport.createLink({
				page: PAGE.SETTING,
				basePath: withAppBase(`/cid/${data.configurationId}/`),
			});
			window.location.href = link;
		} else {
			notifyMessage.notify("Copy failed: " + response.statusText);
		}
	}

	async function downloadFile() {
		const candidate = buildServerConfig();
		let exportConfig: ServerConfig = candidate;
		if (hasPersistablePlaintextSecrets(candidate.requestSettings)) {
			const key = getEncryptionKey();
			if (key) {
				exportConfig = await encryptServerConfigForClient(candidate, key);
			} else {
				exportConfig = buildServerConfig({ stripSecrets: true });
				notifyMessage.notify(
					"Downloaded without secrets (set an Encryption Key to export encrypted secrets)",
				);
			}
		}
		const content = JSON.stringify(exportConfig, null, 2);
		const blob = new Blob([content], { type: "application/json" });
		const url = URL.createObjectURL(blob);

		const a = document.createElement("a");
		const fileName =
			config.runningMode === RuningMode.LOAD_CONFIG
				? "serverConfig-" +
					(config as ConfigLoaderComponentConfig).configurationId +
					".json"
				: "serverConfig.json";
		a.download = fileName;
		a.href = url;
		a.click();
		URL.revokeObjectURL(url);
	}
</script>

<div class="flex flex-col gap-4">
	<Card>
		<CardHeader>
			<div class="flex flex-wrap items-center justify-between gap-2">
				<CardTitle>Persist Configuration</CardTitle>
				{#if config.runningMode === RuningMode.LOAD_CONFIG}
					<Badge variant="outline" class="font-mono text-xs configuration-id">
						{(config as ConfigLoaderComponentConfig).configurationId}
					</Badge>
				{/if}
			</div>
			<CardDescription>
				Save OpenAPI source, request settings, custom links, and favorites to the server ConfigStore.
			</CardDescription>
		</CardHeader>

		<CardContent class="flex flex-col gap-3">
			<div class="flex flex-col gap-1">
				<label for="persist-server-name" class="text-xs font-medium text-foreground">
					Server Name
				</label>
				<Input id="persist-server-name" bind:value={serverName} placeholder="My API Workspace" />
			</div>

			{#if usingInlineDocument}
				<div class="rounded-md border border-border bg-muted/40 p-3 text-xs">
					<div class="font-medium text-foreground">
						Inline Document: {openApiDocumentLabel || PASTED_SPEC_LABEL}
					</div>
					<p class="mt-1 mb-0 text-muted-foreground">
						Inline document is stored with this configuration.
					</p>
				</div>
			{:else}
				<div class="flex flex-col gap-1">
					<label for="persist-openapi-url" class="text-xs font-medium text-foreground">
						OpenAPI URL
					</label>
					<Input id="persist-openapi-url" bind:value={openApiUrl} class="font-mono text-xs" />
				</div>
			{/if}
		</CardContent>

		<CardFooter class="justify-between flex-wrap">
			<Button variant="outline" size="sm" onclick={downloadFile}>
				<Download class="size-3.5" />
				<span>Download JSON</span>
			</Button>

			<div class="flex items-center gap-2">
				{#if config.runningMode === RuningMode.LOAD_CONFIG}
					<Button onclick={update}>Update</Button>
				{:else if config.runningMode === RuningMode.SESSION_STORAGE}
					<Button onclick={save}>Save</Button>
				{/if}
			</div>
		</CardFooter>
	</Card>

	<GeneralJsonCard data={serverConfigPreview} title="Server Config JSON" />

	{#if config.runningMode === RuningMode.LOAD_CONFIG}
		<Card>
			<CardHeader class="pb-2">
				<CardTitle>Workspace Actions</CardTitle>
			</CardHeader>
			<CardFooter class="flex-wrap justify-start pt-2">
				<Button variant="outline" size="sm" onclick={copyConfig}>
					<Copy class="size-3.5" />
					<span>Duplicate</span>
				</Button>
				<Button variant="outline" size="sm" onclick={gotoTop}>
					<Home class="size-3.5" />
					<span>Back to Start</span>
				</Button>
				<Button variant="destructive" size="sm" onclick={deleteServer}>
					<Trash2 class="size-3.5" />
					<span>Delete</span>
				</Button>
			</CardFooter>
		</Card>
	{/if}
</div>
