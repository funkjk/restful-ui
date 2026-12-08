<script lang="ts">
	import {
		ArrowDown,
		ArrowUp,
		Bookmark,
		Star,
		Trash2,
		Zap,
	} from "@lucide/svelte";
	import { get } from "svelte/store";
	import type { RestfulComponentConfig } from "$lib/restful/RestfulInterfaces";
	import {
		buildFavoriteHref,
		moveFavorite,
		removeFavorite,
		resolvePathPreview,
	} from "$lib/restful/favorite";
	import { notifyMessage } from "$lib/stores/ui";
	import { MethodBadge } from "$lib/components/ui/badge";
	import { Button } from "$lib/components/ui/button";

	let {
		config,
		variant = "sidebar",
		onNavigate,
	}: {
		config: RestfulComponentConfig;
		variant?: "sidebar" | "cards";
		onNavigate?: () => void;
	} = $props();

	const favoritesStore = $derived(config.storage.favorites);
	const favorites = $derived($favoritesStore ?? []);

	function handleRemove(id: string) {
		favoritesStore.set(removeFavorite(get(favoritesStore), id));
		notifyMessage.notify("Removed from favorites");
	}

	function handleMove(id: string, direction: "up" | "down") {
		favoritesStore.set(moveFavorite(get(favoritesStore), id, direction));
	}
</script>

{#if variant === "sidebar"}
	{#if favorites.length > 0}
		<div class="flex flex-col gap-1" data-testid="sidebar-favorites">
			<div class="flex items-center gap-1.5 px-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
				<Star class="size-3 fill-amber-400 text-amber-500" />
				<span>Favorites</span>
			</div>
			<ul class="m-0 flex list-none flex-col gap-0.5 p-0">
				{#each favorites as fav (fav.id)}
					<li class="group flex items-center gap-1 rounded-md hover:bg-accent/60">
						<a
							href={buildFavoriteHref(config.linkSupport, fav)}
							onclick={() => onNavigate?.()}
							class="flex min-w-0 flex-1 items-center gap-2 px-1.5 py-1.5 text-xs text-foreground no-underline"
							title={resolvePathPreview(fav.path, fav.params)}
						>
							<MethodBadge method={fav.method} size="xs" />
							<span class="truncate">{fav.label}</span>
						</a>
						<button
							type="button"
							onclick={() => handleRemove(fav.id)}
							aria-label={`Remove ${fav.label}`}
							class="mr-1 inline-flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground opacity-0 transition-opacity hover:bg-accent hover:text-destructive group-hover:opacity-100 focus:opacity-100 cursor-pointer"
						>
							<Trash2 class="size-3" />
						</button>
					</li>
				{/each}
			</ul>
		</div>
	{/if}
{:else}
	{#if favorites.length === 0}
		<div class="rounded-lg border border-dashed border-border bg-card/50 p-6 text-center">
			<Bookmark class="mx-auto mb-2 size-5 text-muted-foreground" />
			<p class="text-sm font-medium text-foreground">No favorites pinned yet</p>
			<p class="mt-1 text-xs text-muted-foreground">
				Open any endpoint or resource and click the star icon to pin it for one-tap access.
			</p>
		</div>
	{:else}
		<div
			class="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3"
			data-testid="dashboard-favorites"
		>
			{#each favorites as fav, index (fav.id)}
				<div class="group flex flex-col justify-between gap-2 rounded-lg border border-border bg-card p-3.5 transition-colors hover:border-foreground/30">
					<a
						href={buildFavoriteHref(config.linkSupport, fav)}
						onclick={() => onNavigate?.()}
						class="flex flex-col gap-1.5 no-underline"
					>
						<div class="flex items-center justify-between gap-2">
							<div class="flex items-center gap-1.5">
								<MethodBadge method={fav.method} size="xs" />
								{#if fav.scope === "resource"}
									<span class="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
										Resource
									</span>
								{/if}
								{#if fav.autoExecute}
									<span
										title="Auto-fetch when uncached"
										class="inline-flex items-center gap-0.5 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
									>
										<Zap class="size-2.5" />
										Auto
									</span>
								{/if}
							</div>
						</div>
						<div class="text-sm font-medium text-foreground line-clamp-1">
							{fav.label}
						</div>
						<div class="font-mono text-xs text-muted-foreground break-all line-clamp-2">
							{resolvePathPreview(fav.path, fav.params)}
						</div>
					</a>

					<div class="flex items-center justify-end gap-0.5 border-t border-border/60 pt-2">
						<Button
							variant="ghost"
							size="icon-sm"
							disabled={index === 0}
							onclick={() => handleMove(fav.id, "up")}
							title="Move up"
							aria-label="Move favorite up"
							class="h-7 w-7 text-muted-foreground"
						>
							<ArrowUp class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-sm"
							disabled={index === favorites.length - 1}
							onclick={() => handleMove(fav.id, "down")}
							title="Move down"
							aria-label="Move favorite down"
							class="h-7 w-7 text-muted-foreground"
						>
							<ArrowDown class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-sm"
							onclick={() => handleRemove(fav.id)}
							title="Remove favorite"
							aria-label="Remove favorite"
							class="h-7 w-7 text-muted-foreground hover:text-destructive"
						>
							<Trash2 class="size-3.5" />
						</Button>
					</div>
				</div>
			{/each}
		</div>
	{/if}
{/if}
