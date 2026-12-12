<script lang="ts">
	import { ArrowRight, Lock, Server, Upload } from "@lucide/svelte";
	import { goto } from "$app/navigation";
	import { SignInButton, useClerkContext, type ClerkContext } from "svelte-clerk";
	import type { ServerConfigResponse } from "$lib/restful/config-server/ServerSupport";
	import { withAppBase } from "$lib/utils/app-base";
	import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "$lib/components/ui/card";
	import { Button } from "$lib/components/ui/button";
	import UploadConfigDialog from "./UploadConfigDialog.svelte";

	function getOptionalClerkContext(): ClerkContext | null {
		try {
			return useClerkContext();
		} catch {
			return null;
		}
	}

	const clerkCtx = getOptionalClerkContext();

	let configList = $state<ServerConfigResponse[]>([]);
	let loading = $state(false);
	let uploadDialogOpen = $state(false);

	const authUserId = $derived(clerkCtx ? clerkCtx.auth.userId : null);
	const isAuthLoading = $derived(clerkCtx ? authUserId === undefined : false);
	const isSignedIn = $derived(Boolean(authUserId));

	async function loadConfigList(signal?: AbortSignal) {
		loading = true;
		try {
			const response = await fetch(withAppBase("/api/configs"), { signal });
			if (response.ok) {
				const data = await response.json();
				configList = Array.isArray(data) ? data : [];
			} else {
				configList = [];
			}
		} catch (e) {
			if ((e as Error)?.name !== "AbortError") {
				console.warn("Failed to load saved configs", e);
				configList = [];
			}
		} finally {
			if (!signal?.aborted) {
				loading = false;
			}
		}
	}

	$effect(() => {
		if (!isSignedIn) {
			configList = [];
			loading = false;
			return;
		}
		const controller = new AbortController();
		void loadConfigList(controller.signal);
		return () => {
			controller.abort();
		};
	});

	function openConfig(configurationId: string) {
		goto(withAppBase(`/cid/${configurationId}`));
	}

	function handleConfigCreated(configurationId: string) {
		openConfig(configurationId);
	}
</script>

<Card>
	<CardHeader class="pb-3">
		<div class="flex items-center justify-between gap-2">
			<CardTitle class="flex items-center gap-2 text-sm">
				<Server class="size-4 text-muted-foreground" />
				<span>Saved Configs</span>
			</CardTitle>
			{#if isSignedIn}
				<Button
					variant="outline"
					size="sm"
					onclick={() => (uploadDialogOpen = true)}
					class="h-7 px-2.5 text-xs"
					data-testid="upload-config-button"
				>
					<Upload class="size-3.5" />
					<span>Upload Config</span>
				</Button>
			{/if}
		</div>
		<CardDescription>
			Open a persisted workspace with saved settings, links, and favorites.
		</CardDescription>
	</CardHeader>
	<CardContent class="pt-0">
		{#if isAuthLoading || loading}
			<p class="m-0 py-4 text-center text-xs text-muted-foreground">Loading configs...</p>
		{:else if !isSignedIn}
			<div class="flex flex-col items-center gap-2.5 py-4 text-center">
				<Lock class="size-4 text-muted-foreground" />
				<p class="m-0 text-xs text-muted-foreground">
					Sign in to view and manage your saved configurations.
				</p>
				{#if clerkCtx}
					<SignInButton
						mode="modal"
						class="inline-flex h-8 items-center justify-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent cursor-pointer"
					/>
				{/if}
			</div>
		{:else if configList.length === 0}
			<p class="m-0 py-4 text-center text-xs text-muted-foreground">
				No saved configurations yet. Upload a config JSON above or save one from Settings.
			</p>
		{:else}
			<ul class="m-0 flex list-none flex-col gap-1.5 p-0">
				{#each configList as item (item.configurationId)}
					<li>
						<button
							type="button"
							onclick={() => openConfig(item.configurationId)}
							class="group flex min-h-11 w-full items-center justify-between gap-2 rounded-md border border-border bg-background/60 px-3 py-2 text-left transition-colors hover:border-foreground/30 hover:bg-accent/50 cursor-pointer"
						>
							<div class="min-w-0 flex flex-col gap-0.5">
								<span class="truncate text-sm font-medium text-foreground">
									{item.config.serverName || item.configurationId}
								</span>
								<span class="truncate font-mono text-[11px] text-muted-foreground">
									{item.configurationId}
								</span>
							</div>
							<ArrowRight class="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</CardContent>
</Card>

<UploadConfigDialog bind:open={uploadDialogOpen} onCreated={handleConfigCreated} />
