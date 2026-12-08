<script lang="ts">
	import { goto } from "$app/navigation";
	import { SignInButton, useClerkContext, type ClerkContext } from "svelte-clerk";
	import type { ServerConfig } from "$lib/restful/config-server/ServerSupport";
	import { getAppBasePath, withAppBase } from "$lib/utils/app-base";
	import ConfigRestfulApi from "./ConfigRestfulApi.svelte";

	type LoadResult =
		| { status: "ok"; configurationId: string; config: ServerConfig }
		| { status: "unauthorized" }
		| { status: "not_found" }
		| { status: "error"; message: string };

	let { configurationId }: { configurationId: string } = $props();

	function getOptionalClerkContext(): ClerkContext | null {
		try {
			return useClerkContext();
		} catch {
			return null;
		}
	}

	const clerkCtx = getOptionalClerkContext();

	const authUserId = $derived(clerkCtx ? clerkCtx.auth.userId : undefined);
	let loadedConfigPromise: Promise<LoadResult> = $derived.by(() => {
		// Re-run fetch when configurationId or signed-in user changes
		void authUserId;
		return loadConfig(configurationId);
	});

	async function loadConfig(id: string): Promise<LoadResult> {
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
				return {
					status: "ok",
					configurationId: loadedConfig.configurationId,
					config: loadedConfig.config,
				};
			}
			return { status: "not_found" };
		} catch (e) {
			return {
				status: "error",
				message: e instanceof Error ? e.message : "Failed to load configuration",
			};
		}
	}

	function goHome() {
		goto(getAppBasePath() || "/");
	}
</script>

{#await loadedConfigPromise}
	<div class="flex min-h-dvh items-center justify-center text-sm text-muted-foreground">
		Loading configuration...
	</div>
{:then result}
	{#if result.status === "ok"}
		<ConfigRestfulApi {configurationId} serverConfig={result.config}></ConfigRestfulApi>
	{:else if result.status === "unauthorized"}
		<div class="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
			<p class="m-0 text-sm font-medium text-foreground">Authentication required</p>
			<p class="m-0 text-xs text-muted-foreground">
				Sign in to access this saved configuration.
			</p>
			<div class="flex items-center gap-2">
				{#if clerkCtx}
					<SignInButton
						mode="modal"
						class="inline-flex h-9 items-center justify-center rounded-md border border-border bg-primary px-4 text-xs font-medium text-primary-foreground transition-colors hover:opacity-90 cursor-pointer"
					/>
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
