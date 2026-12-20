<script lang="ts">
	import RestfulApi from "$lib/components/restful/base/RestfulApi.svelte";
	import {
		DefaultLinkSupport,
		RuningMode,
		type LinkParameter,
	} from "$lib/restful/RestfulInterfaces";
	import {
		createRestfulComponentConfig,
		createSvelteSecurityPlugin,
		SetLoadingPlugin,
		SetRequestPlugin,
		SvelteRestfulProxy,
	} from "$lib/adapters/svelte/RestfulSvelteAdapter";
	import {
		LoggingRestfulPlugin,
		LogMessage,
	} from "$lib/restful/BuiltInPlugins";
	import { loading, logMessages, notifyMessage } from "$lib/stores/ui";
	import { ensureEncryptionKey } from "$lib/stores/encryptionKey";
	import {
		encryptServerConfigForClient,
		hasPersistablePlaintextSecrets,
	} from "$lib/restful/crypto/clientConfigCrypto";
	import type { FavoriteItem } from "$lib/types/favorite";
	import { migrateFavorites } from "$lib/restful/favorite";
	import type { LinkMapping } from "$lib/types/link-mapping";
	import { migrateLinkMappings } from "$lib/restful/linkMapping";
	import { get, writable, type Writable } from "svelte/store";
	import { goto } from "$app/navigation";
	import { getAppBasePath, withAppBase } from "$lib/utils/app-base";
	import { createProxyUrl } from "$lib/utils/proxy";
	import type { ServerConfig } from "$lib/restful/config-server/ServerSupport";
	import {
		createRawSpecSource,
		isSpecSourceError,
		PASTED_SPEC_LABEL,
	} from "$lib/restful/specSource";
	import { toPersistedRequestSettings } from "$lib/types/request-config";
	import { normalizeBearerToken } from "$lib/restful/security/securitySchemes";

	class PathParameterLinkSupport extends DefaultLinkSupport {
		private configId: string;

		constructor(configId: string) {
			super("/");
			this.configId = configId;
		}

		createBasePath(_parameter: LinkParameter): string {
			if (_parameter.basePath) {
				return _parameter.basePath + "#";
			} else {
				return withAppBase(`/cid/${this.configId}/`) + "#";
			}
		}
	}

	let {
		serverConfig: initialServerConfig,
		configurationId,
	}: { serverConfig: ServerConfig; configurationId: string } = $props();

	let serverConfigOverride = $state<ServerConfig | null>(null);
	let serverConfig = $derived(serverConfigOverride ?? initialServerConfig);
	let documentRevision = $state(0);

	let requestSetting: Writable<ServerConfig["requestSettings"]> | null =
		null;
	let linkMappings: Writable<LinkMapping[]> | null = null;
	let favorites: Writable<FavoriteItem[]> | null = null;

	let config = $derived(createConfig());

	async function createConfig() {
		const messageLogger = {
			log(message: LogMessage): void {
				logMessages.update((e) => [...e, message]);
			},
		};
		const storageKey = "cid-" + configurationId;

		const localConfig = {
			...createRestfulComponentConfig(storageKey, {
				runningMode: RuningMode.LOAD_CONFIG,
			}),
			configurationId: configurationId,
			config: serverConfig,
			runningMode: RuningMode.LOAD_CONFIG,
		};

		if (
			serverConfig.openApiDocumentRaw?.trim() &&
			!serverConfig.openApiUrl?.trim()
		) {
			localConfig.documentRaw = serverConfig.openApiDocumentRaw;
			localConfig.documentLabel =
				serverConfig.openApiDocumentLabel || PASTED_SPEC_LABEL;
			localConfig.applyInlineDocument = applyInlineDocument;
		} else if (serverConfig.useProxy && serverConfig.openApiUrl) {
			localConfig.documentUrl = createProxyUrl(
				serverConfig.openApiUrl,
				serverConfig.requestSettings.proxyBaseUrl,
			);
		} else {
			localConfig.documentUrl = serverConfig.openApiUrl;
		}

		if (localConfig.documentUrl) {
			const docHeaders: Record<string, string> = {};
			for (const h of serverConfig.requestSettings?.headers ?? []) {
				if (h.name.trim() && h.value.trim()) {
					docHeaders[h.name.trim()] = h.value.trim();
				}
			}
			const bearer = normalizeBearerToken(
				serverConfig.requestSettings?.security?.bearer?.token?.value,
			);
			if (
				bearer &&
				!Object.keys(docHeaders).some((k) => k.toLowerCase() === "authorization")
			) {
				docHeaders.Authorization = `Bearer ${bearer}`;
			}
			for (const apiKey of serverConfig.requestSettings?.security?.apiKeys ?? []) {
				if (
					apiKey.in === "header" &&
					apiKey.name.trim() &&
					apiKey.value.trim() &&
					!Object.keys(docHeaders).some(
						(k) => k.toLowerCase() === apiKey.name.trim().toLowerCase(),
					)
				) {
					docHeaders[apiKey.name.trim()] = apiKey.value.trim();
				}
			}
			if (Object.keys(docHeaders).length > 0) {
				localConfig.documentHeaders = docHeaders;
			}
		}

		if (!requestSetting) {
			requestSetting = writable(serverConfig.requestSettings);
			let initializedRequestSetting = false;
			requestSetting.subscribe(() => {
				if (!initializedRequestSetting) {
					initializedRequestSetting = true;
					return;
				}
				void persistServerConfig();
			});
		}
		if (!linkMappings) {
			linkMappings = writable<LinkMapping[]>(
				migrateLinkMappings(serverConfig.linkMappings ?? []),
			);
			let initializedLinkMappings = false;
			linkMappings.subscribe(() => {
				if (!initializedLinkMappings) {
					initializedLinkMappings = true;
					return;
				}
				void persistServerConfig();
			});
		}
		if (!favorites) {
			favorites = writable<FavoriteItem[]>(
				migrateFavorites(serverConfig.favorites ?? []),
			);
			let initializedFavorites = false;
			favorites.subscribe(() => {
				if (!initializedFavorites) {
					initializedFavorites = true;
					return;
				}
				void persistServerConfig();
			});
		}

		localConfig.additionalPlugins = [
			new LoggingRestfulPlugin(messageLogger),
			new SetLoadingPlugin(loading),
			new SetRequestPlugin(requestSetting),
			createSvelteSecurityPlugin(storageKey, requestSetting),
			new SvelteRestfulProxy(requestSetting),
		];
		localConfig.storage.requestSetting = requestSetting;
		localConfig.storage.linkMappings = linkMappings;
		localConfig.storage.favorites = favorites;
		localConfig.linkSupport = new PathParameterLinkSupport(configurationId);
		localConfig.onChangeSpec = () => {
			goto(getAppBasePath() || "/");
		};
		return localConfig;
	}

	async function buildEncryptedPayload(
		base: ServerConfig,
	): Promise<ServerConfig | null> {
		if (!requestSetting || !linkMappings || !favorites) {
			return null;
		}
		const currentRequestSettings = get(requestSetting);
		const candidate: ServerConfig = {
			...base,
			requestSettings: currentRequestSettings,
			linkMappings: get(linkMappings),
			favorites: get(favorites),
		};

		if (hasPersistablePlaintextSecrets(currentRequestSettings)) {
			const key = await ensureEncryptionKey({
				title: "Set Encryption Key to Persist Secrets",
				description:
					"Enter a passphrase to encrypt persisted credentials in your browser before saving to the server.",
			});
			if (!key) {
				notifyMessage.notify(
					"Save skipped: encryption key is required to persist secrets",
				);
				return null;
			}
			return encryptServerConfigForClient(candidate, key);
		}

		return {
			...candidate,
			requestSettings: toPersistedRequestSettings(currentRequestSettings),
		};
	}

	async function persistServerConfig() {
		const payload = await buildEncryptedPayload(serverConfig);
		if (!payload) {
			return;
		}
		const response = await fetch(withAppBase("/api/configs/" + configurationId), {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(payload),
		});
		if (!response.ok) {
			const errorBody = await response.json().catch(() => null);
			notifyMessage.notify(
				"Save failed: " + (errorBody?.error || response.statusText),
			);
		}
	}

	async function applyInlineDocument(text: string, label: string) {
		const result = createRawSpecSource(text, label);
		if (isSpecSourceError(result)) {
			throw new Error(result);
		}
		const nextServerConfig: ServerConfig = {
			...serverConfig,
			openApiUrl: undefined,
			openApiDocumentRaw: result.text,
			openApiDocumentLabel: result.label,
		};
		const payload = await buildEncryptedPayload(nextServerConfig);
		if (!payload) {
			throw new Error("Encryption key is required to save this configuration");
		}
		serverConfigOverride = nextServerConfig;
		const response = await fetch(withAppBase("/api/configs/" + configurationId), {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(payload),
		});
		if (!response.ok) {
			const errorBody = await response.json().catch(() => null);
			throw new Error(
				errorBody?.error || response.statusText || "Update failed",
			);
		}
		documentRevision += 1;
	}
</script>

{#await config}
	<div class="flex min-h-dvh items-center justify-center text-sm text-muted-foreground">
		Loading configuration...
	</div>
{:then resolvedConfig}
	{#key documentRevision}
		<RestfulApi config={resolvedConfig}></RestfulApi>
	{/key}
{/await}
