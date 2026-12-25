<script lang="ts">
	import { Eye, EyeOff, KeyRound } from "@lucide/svelte";
	import { goto } from "$app/navigation";
	import { authState, buildLoginUrl } from "$lib/stores/auth";
	import type { ServerConfig } from "$lib/restful/config-server/ServerSupport";
	import {
		decryptServerConfigForClient,
		hasClientEncryptedSecrets,
	} from "$lib/restful/crypto/clientConfigCrypto";
	import {
		encryptionKey,
		getEncryptionKey,
		setEncryptionKey,
	} from "$lib/stores/encryptionKey";
	import { getAppBasePath, withAppBase } from "$lib/utils/app-base";
	import { Button } from "$lib/components/ui/button";
	import { Input } from "$lib/components/ui/input";
	import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "$lib/components/ui/card";
	import ConfigRestfulApi from "./ConfigRestfulApi.svelte";

	type LoadResult =
		| { status: "ok"; configurationId: string; config: ServerConfig }
		| {
				status: "locked";
				configurationId: string;
				encryptedConfig: ServerConfig;
				errorMessage: string;
		  }
		| { status: "unauthorized" }
		| { status: "not_found" }
		| { status: "error"; message: string };

	let { configurationId }: { configurationId: string } = $props();

	const authUserId = $derived($authState.user?.id ?? null);
	let unlockInput = $state("");

	function handleSignIn() {
		window.location.assign(buildLoginUrl());
	}
	let showUnlockInput = $state(false);
	let unlocking = $state(false);
	let unlockError = $state("");
	let decryptedOverride = $state<{
		id: string;
		authUserId: string | null;
		encryptionKey: string;
		config: ServerConfig;
	} | null>(null);

	let loadedConfigPromise: Promise<LoadResult> = $derived.by(() => {
		// Re-run fetch/decrypt when configurationId, signed-in user, or saved encryption key changes
		void authUserId;
		const currentKey = $encryptionKey;
		return loadConfig(configurationId, currentKey);
	});

	async function loadConfig(id: string, keyOverride?: string): Promise<LoadResult> {
		try {
			const response = await fetch(withAppBase("/api/configs/" + id));
			if (response.status === 401) {
				return { status: "unauthorized" };
			}
			if (response.status === 404) {
				return { status: "not_found" };
			}
			if (!response.ok) {
				const errorBody = await response.json().catch(() => null);
				return {
					status: "error",
					message: errorBody?.error || response.statusText || "Failed to load configuration",
				};
			}
			const loadedConfig = await response.json();
			if (loadedConfig?.configurationId === id && loadedConfig?.config) {
				const rawConfig = loadedConfig.config as ServerConfig;
				if (!hasClientEncryptedSecrets(rawConfig.requestSettings)) {
					return {
						status: "ok",
						configurationId: loadedConfig.configurationId,
						config: rawConfig,
					};
				}

				const activeKey = keyOverride || getEncryptionKey();
				if (!activeKey) {
					return {
						status: "locked",
						configurationId: loadedConfig.configurationId,
						encryptedConfig: rawConfig,
						errorMessage: "",
					};
				}

				try {
					const decrypted = await decryptServerConfigForClient(rawConfig, activeKey);
					return {
						status: "ok",
						configurationId: loadedConfig.configurationId,
						config: decrypted,
					};
				} catch (e) {
					return {
						status: "locked",
						configurationId: loadedConfig.configurationId,
						encryptedConfig: rawConfig,
						errorMessage:
							e instanceof Error
								? e.message
								: "Failed to decrypt secrets with the saved encryption key",
					};
				}
			}
			return { status: "not_found" };
		} catch (e) {
			return {
				status: "error",
				message: e instanceof Error ? e.message : "Failed to load configuration",
			};
		}
	}

	async function unlockConfig(encryptedConfig: ServerConfig) {
		if (!unlockInput.trim()) {
			unlockError = "Encryption key is required";
			return;
		}
		unlockError = "";
		unlocking = true;
		try {
			const passphrase = unlockInput;
			const decrypted = await decryptServerConfigForClient(
				encryptedConfig,
				passphrase,
			);
			setEncryptionKey(passphrase);
			decryptedOverride = {
				id: configurationId,
				authUserId,
				encryptionKey: passphrase,
				config: decrypted,
			};
			unlockInput = "";
		} catch (e) {
			unlockError =
				e instanceof Error ? e.message : "Invalid encryption key";
		} finally {
			unlocking = false;
		}
	}

	function goHome() {
		goto(getAppBasePath() || "/");
	}
</script>

{#if decryptedOverride && decryptedOverride.id === configurationId && decryptedOverride.authUserId === authUserId && decryptedOverride.encryptionKey === $encryptionKey}
	<ConfigRestfulApi {configurationId} serverConfig={decryptedOverride.config}></ConfigRestfulApi>
{:else}
	{#await loadedConfigPromise}
		<div class="flex min-h-dvh items-center justify-center text-sm text-muted-foreground">
			Loading configuration...
		</div>
	{:then result}
		{#if result.status === "ok"}
			<ConfigRestfulApi {configurationId} serverConfig={result.config}></ConfigRestfulApi>
		{:else if result.status === "locked"}
			<div class="flex min-h-dvh items-center justify-center bg-background p-6">
				<Card class="w-full max-w-md" data-testid="unlock-config-card">
					<CardHeader>
						<CardTitle class="flex items-center gap-2 text-base">
							<KeyRound class="size-4 text-muted-foreground" />
							<span>Unlock Encrypted Configuration</span>
						</CardTitle>
						<CardDescription>
							<strong class="font-medium text-foreground">
								{result.encryptedConfig.serverName || result.configurationId}
							</strong>
							contains client-side encrypted credentials. Enter your encryption passphrase to decrypt and open it.
						</CardDescription>
					</CardHeader>
					<CardContent class="flex flex-col gap-3">
						<div class="flex flex-col gap-1.5">
							<label for="unlock-config-key" class="text-xs font-medium text-foreground">
								Encryption Passphrase
							</label>
							<div class="flex items-center gap-1.5">
								<Input
									id="unlock-config-key"
									type={showUnlockInput ? "text" : "password"}
									bind:value={unlockInput}
									placeholder="Enter encryption passphrase"
									class="font-mono text-xs"
									autocomplete="off"
									onkeydown={(e) => {
										if (e.key === "Enter") {
											e.preventDefault();
											void unlockConfig(result.encryptedConfig);
										}
									}}
								/>
								<Button
									variant="ghost"
									size="icon-sm"
									onclick={() => (showUnlockInput = !showUnlockInput)}
									aria-label={showUnlockInput ? "Hide encryption key" : "Show encryption key"}
								>
									{#if showUnlockInput}
										<EyeOff class="size-4" />
									{:else}
										<Eye class="size-4" />
									{/if}
								</Button>
							</div>
							<p class="m-0 text-[11px] text-muted-foreground">
								The passphrase will be saved in this browser's localStorage for future visits and is never sent to the server.
							</p>
						</div>

						{#if unlockError || result.errorMessage}
							<p class="m-0 text-xs text-destructive" role="alert">
								{unlockError || result.errorMessage}
							</p>
						{/if}
					</CardContent>
					<CardFooter class="justify-between">
						<Button variant="outline" size="sm" onclick={goHome}>
							Back to Start
						</Button>
						<Button
							size="sm"
							onclick={() => unlockConfig(result.encryptedConfig)}
							disabled={!unlockInput.trim() || unlocking}
							data-testid="unlock-config-submit"
						>
							{unlocking ? "Unlocking..." : "Unlock"}
						</Button>
					</CardFooter>
				</Card>
			</div>
		{:else if result.status === "unauthorized"}
			<div class="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
				<p class="m-0 text-sm font-medium text-foreground">Authentication required</p>
				<p class="m-0 text-xs text-muted-foreground">
					Sign in to access this saved configuration.
				</p>
				<div class="flex items-center gap-2">
					{#if $authState.authEnabled}
						<button
							type="button"
							onclick={handleSignIn}
							class="inline-flex h-9 items-center justify-center rounded-md border border-border bg-primary px-4 text-xs font-medium text-primary-foreground transition-colors hover:opacity-90 cursor-pointer"
						>
							Sign in
						</button>
					{/if}
					<button
						type="button"
						onclick={goHome}
						class="inline-flex h-9 items-center justify-center rounded-md border border-border bg-background px-4 text-xs font-medium text-foreground transition-colors hover:bg-accent cursor-pointer"
					>
						Back to Start
					</button>
				</div>
			</div>
		{:else if result.status === "not_found"}
			<div class="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
				<p class="m-0 text-sm font-medium text-foreground">Configuration not found</p>
				<p class="m-0 text-xs text-muted-foreground">
					This configuration does not exist or you do not have permission to access it.
				</p>
				<button
					type="button"
					onclick={goHome}
					class="inline-flex h-9 items-center justify-center rounded-md border border-border bg-background px-4 text-xs font-medium text-foreground transition-colors hover:bg-accent cursor-pointer"
				>
					Back to Start
				</button>
			</div>
		{:else}
			<div class="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
				<p class="m-0 text-sm font-medium text-foreground">Failed to load configuration</p>
				<p class="m-0 text-xs text-muted-foreground">{result.message}</p>
				<button
					type="button"
					onclick={goHome}
					class="inline-flex h-9 items-center justify-center rounded-md border border-border bg-background px-4 text-xs font-medium text-foreground transition-colors hover:bg-accent cursor-pointer"
				>
					Back to Start
				</button>
			</div>
		{/if}
	{/await}
{/if}
