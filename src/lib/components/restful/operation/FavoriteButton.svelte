<script lang="ts">
	import { Star, Trash2 } from "@lucide/svelte";
	import { get } from "svelte/store";
	import type { RestfulComponentConfig } from "$lib/restful/RestfulInterfaces";
	import type { RestfulOperation } from "$lib/restful/RestfulOperation";
	import type { FavoriteScope } from "$lib/types/favorite";
	import {
		createFavorite,
		defaultFavoriteLabel,
		findMatchingFavorites,
		normalizeParams,
		removeFavorite,
		resolvePathPreview,
		upsertFavorite,
	} from "$lib/restful/favorite";
	import { notifyMessage } from "$lib/stores/ui";
	import { Button } from "$lib/components/ui/button";
	import { Input } from "$lib/components/ui/input";
	import { Checkbox } from "$lib/components/ui/checkbox";
	import { Popover, PopoverContent, PopoverTrigger } from "$lib/components/ui/popover";
	import { MethodBadge } from "$lib/components/ui/badge";

	let {
		config,
		currentOperation,
		currentParams = {},
	}: {
		config: RestfulComponentConfig;
		currentOperation: RestfulOperation;
		currentParams?: Record<string, unknown>;
	} = $props();

	let open = $state(false);
	const favoritesStore = $derived(config.storage.favorites);
	const favorites = $derived($favoritesStore ?? []);

	const method = $derived((currentOperation.method ?? "get").toLowerCase());
	const isGet = $derived(method === "get");

	const cleanParams = $derived.by(() => {
		const bodyParamName = currentOperation.getBodyValueName();
		const merged: Record<string, unknown> = {
			...currentOperation.parameters,
			...currentParams,
		};
		if (bodyParamName) {
			delete merged[bodyParamName];
		}
		return normalizeParams(merged);
	});

	const hasParams = $derived(Object.keys(cleanParams).length > 0);

	const matches = $derived(
		findMatchingFavorites(favorites, currentOperation.path, method, cleanParams),
	);
	const isPinned = $derived(Boolean(matches.resourceMatch || matches.endpointMatch));

	let scope = $state<FavoriteScope>("endpoint");
	let label = $state("");
	let autoExecute = $state(false);
	let editingId = $state<string | undefined>(undefined);

	function initializeForm(nextScope?: FavoriteScope) {
		const targetScope: FavoriteScope =
			nextScope ?? (hasParams ? "resource" : "endpoint");
		scope = targetScope;
		const existing =
			targetScope === "resource" ? matches.resourceMatch : matches.endpointMatch;
		editingId = existing?.id;
		label =
			existing?.label ??
			defaultFavoriteLabel(
				currentOperation.path,
				method,
				targetScope,
				targetScope === "resource" ? cleanParams : undefined,
			);
		autoExecute = existing?.autoExecute ?? false;
	}

	function handleOpenChange(nextOpen: boolean) {
		open = nextOpen;
		if (nextOpen) {
			initializeForm(
				matches.resourceMatch
					? "resource"
					: matches.endpointMatch
						? "endpoint"
						: hasParams
							? "resource"
							: "endpoint",
			);
		}
	}

	function switchScope(nextScope: FavoriteScope) {
		initializeForm(nextScope);
	}

	function saveFavorite() {
		const item = createFavorite({
			id: editingId,
			label,
			path: currentOperation.path,
			method,
			scope,
			params: scope === "resource" ? cleanParams : undefined,
			autoExecute: isGet ? autoExecute : false,
		});
		const next = upsertFavorite(get(favoritesStore), item);
		favoritesStore.set(next);
		notifyMessage.notify(editingId ? "Favorite updated" : "Added to favorites");
		open = false;
	}

	function deleteFavorite() {
		if (!editingId) return;
		const next = removeFavorite(get(favoritesStore), editingId);
		favoritesStore.set(next);
		notifyMessage.notify("Removed from favorites");
		open = false;
	}
</script>

<Popover bind:open onOpenChange={handleOpenChange}>
	<PopoverTrigger>
		{#snippet child({ props })}
			<button
				type="button"
				{...props}
				data-testid="favorite-toggle"
				title={isPinned ? "Manage favorite" : "Add to favorites"}
				aria-label={isPinned ? "Manage favorite" : "Add to favorites"}
				class="inline-flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
			>
				<Star
					class="size-4 {isPinned ? 'fill-amber-400 text-amber-500' : ''}"
				/>
			</button>
		{/snippet}
	</PopoverTrigger>
	<PopoverContent align="end" class="w-80 p-3.5">
		<div class="flex flex-col gap-3">
			<div class="flex items-center justify-between gap-2">
				<span class="text-xs font-semibold text-foreground">
					{editingId ? "Edit Favorite" : "Pin to Favorites"}
				</span>
				<MethodBadge {method} size="xs" />
			</div>

			{#if hasParams}
				<div class="grid grid-cols-2 gap-1 rounded-md border border-border bg-muted/60 p-1">
					<button
						type="button"
						onclick={() => switchScope("resource")}
						class="rounded px-2 py-1 text-xs font-medium transition-colors cursor-pointer {scope === 'resource' ? 'bg-card text-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground'}"
					>
						This resource
					</button>
					<button
						type="button"
						onclick={() => switchScope("endpoint")}
						class="rounded px-2 py-1 text-xs font-medium transition-colors cursor-pointer {scope === 'endpoint' ? 'bg-card text-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground'}"
					>
						Endpoint only
					</button>
				</div>
			{/if}

			<div class="rounded-md bg-muted/60 px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground break-all">
				{scope === "resource"
					? resolvePathPreview(currentOperation.path, cleanParams)
					: currentOperation.path}
			</div>

			<div class="flex flex-col gap-1">
				<label for="favorite-label-input" class="text-xs font-medium text-muted-foreground">
					Label
				</label>
				<Input
					id="favorite-label-input"
					bind:value={label}
					placeholder="Display label"
					onkeydown={(e) => {
						if (e.key === "Enter") {
							e.preventDefault();
							saveFavorite();
						}
					}}
				/>
			</div>

			{#if isGet}
				<Checkbox
					bind:checked={autoExecute}
					label="Auto-fetch when uncached"
					class="text-xs"
				/>
			{/if}

			<div class="flex items-center justify-between gap-2 pt-1">
				{#if editingId}
					<Button
						variant="ghost"
						size="sm"
						onclick={deleteFavorite}
						class="text-destructive hover:text-destructive"
					>
						<Trash2 class="size-3.5" />
						<span>Remove</span>
					</Button>
				{:else}
					<span></span>
				{/if}
				<div class="flex items-center gap-1.5">
					<Button variant="outline" size="sm" onclick={() => (open = false)}>
						Cancel
					</Button>
					<Button size="sm" onclick={saveFavorite}>
						{editingId ? "Update" : "Pin"}
					</Button>
				</div>
			</div>
		</div>
	</PopoverContent>
</Popover>
