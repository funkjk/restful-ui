<script lang="ts">
	import { onMount } from "svelte";
	import { ArrowRight, Server } from "@lucide/svelte";
	import { goto } from "$app/navigation";
	import type { ServerConfigResponse } from "$lib/restful/config-server/ServerSupport";
	import { withAppBase } from "$lib/utils/app-base";
	import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "$lib/components/ui/card";

	let configList = $state<ServerConfigResponse[]>([]);
	let loading = $state(true);

	async function loadConfigList() {
		loading = true;
		try {
			const response = await fetch(withAppBase("/api/configs"));
			if (response.ok) {
				const data = await response.json();
				configList = Array.isArray(data) ? data : [];
			}
		} catch (e) {
			console.warn("Failed to load saved configs", e);
		} finally {
			loading = false;
		}
	}

	onMount(() => {
		void loadConfigList();
	});

	function openConfig(configurationId: string) {
		goto(withAppBase(`/cid/${configurationId}`));
	}
</script>

<Card>
	<CardHeader class="pb-3">
		<CardTitle class="flex items-center gap-2 text-sm">
			<Server class="size-4 text-muted-foreground" />
			<span>Saved Configs</span>
		</CardTitle>
		<CardDescription>
			Open a persisted workspace with saved settings, links, and favorites.
		</CardDescription>
	</CardHeader>
	<CardContent class="pt-0">
		{#if loading}
			<p class="m-0 py-4 text-center text-xs text-muted-foreground">Loading configs...</p>
		{:else if configList.length === 0}
			<p class="m-0 py-4 text-center text-xs text-muted-foreground">
				No saved configurations yet.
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
