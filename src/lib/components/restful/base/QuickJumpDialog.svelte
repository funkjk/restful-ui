<script lang="ts">
	import type { OpenAPI } from "openapi-types";
	import { Search, Star } from "@lucide/svelte";
	import type { RestfulComponentConfig } from "$lib/restful/RestfulInterfaces";
	import { flattenDocumentOperations } from "$lib/restful/breadcrumbs";
	import { buildFavoriteHref, resolvePathPreview } from "$lib/restful/favorite";
	import { PAGE } from "$lib/utils/utils";
	import { Dialog, DialogContent } from "$lib/components/ui/dialog";
	import { MethodBadge } from "$lib/components/ui/badge";

	let {
		open = $bindable(false),
		document,
		config,
	}: {
		open?: boolean;
		document: OpenAPI.Document;
		config: RestfulComponentConfig;
	} = $props();

	let query = $state("");
	let activeIndex = $state(0);

	const favoritesStore = $derived(config.storage.favorites);
	const favorites = $derived($favoritesStore ?? []);
	const allOperations = $derived(flattenDocumentOperations(document));

	type JumpItem = {
		key: string;
		kind: "favorite" | "operation";
		method: string;
		title: string;
		subtitle?: string;
		href: string;
	};

	const results = $derived.by((): JumpItem[] => {
		const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
		const matchesTokens = (text: string) =>
			tokens.length === 0 || tokens.every((t) => text.toLowerCase().includes(t));

		const favItems: JumpItem[] = favorites
			.filter((fav) =>
				matchesTokens(
					`${fav.method} ${fav.label} ${resolvePathPreview(fav.path, fav.params)}`,
				),
			)
			.map((fav) => ({
				key: `fav:${fav.id}`,
				kind: "favorite",
				method: fav.method,
				title: fav.label,
				subtitle: resolvePathPreview(fav.path, fav.params),
				href: buildFavoriteHref(config.linkSupport, fav),
			}));

		const opItems: JumpItem[] = allOperations
			.filter((op) =>
				matchesTokens(
					`${op.method} ${op.path} ${op.summary ?? ""} ${op.tags.join(" ")} ${op.operationId ?? ""}`,
				),
			)
			.slice(0, 40)
			.map((op) => ({
				key: `op:${op.method}:${op.path}`,
				kind: "operation",
				method: op.method,
				title: op.path,
				subtitle: op.summary,
				href: config.linkSupport.createLink({
					page: PAGE.OPERATION,
					restPath: op.path,
					restMethod: op.method,
				}),
			}));

		return [...favItems, ...opItems];
	});

	$effect(() => {
		if (open) {
			query = "";
			activeIndex = 0;
		}
	});

	$effect(() => {
		if (activeIndex >= results.length) {
			activeIndex = Math.max(0, results.length - 1);
		}
	});

	function navigateTo(item: JumpItem) {
		open = false;
		window.location.href = item.href;
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === "ArrowDown") {
			event.preventDefault();
			activeIndex = results.length > 0 ? (activeIndex + 1) % results.length : 0;
		} else if (event.key === "ArrowUp") {
			event.preventDefault();
			activeIndex =
				results.length > 0
					? (activeIndex - 1 + results.length) % results.length
					: 0;
		} else if (event.key === "Enter" && results[activeIndex]) {
			event.preventDefault();
			navigateTo(results[activeIndex]);
		}
	}
</script>

<Dialog bind:open>
	<DialogContent showClose={false} class="p-0 gap-0 max-w-xl overflow-hidden">
		<div class="flex items-center gap-2 border-b border-border px-3.5 py-2.5">
			<Search class="size-4 shrink-0 text-muted-foreground" />
			<input
				type="search"
				bind:value={query}
				onkeydown={handleKeydown}
				placeholder="Jump to favorite or endpoint (path, method, tag)..."
				aria-label="Quick jump search"
				class="w-full bg-transparent text-base md:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
			/>
			<kbd class="hidden sm:inline-flex items-center rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
				ESC
			</kbd>
		</div>

		<div class="max-h-[60dvh] overflow-y-auto p-1.5">
			{#if results.length === 0}
				<div class="py-8 text-center text-xs text-muted-foreground">
					No matching favorites or endpoints.
				</div>
			{:else}
				{#each results as item, idx (item.key)}
					<a
						href={item.href}
						onclick={() => (open = false)}
						onmouseenter={() => (activeIndex = idx)}
						class="flex items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-left no-underline transition-colors {idx === activeIndex ? 'bg-accent text-accent-foreground' : 'text-foreground hover:bg-accent/50'}"
					>
						<div class="flex min-w-0 items-center gap-2.5">
							<MethodBadge method={item.method} size="xs" />
							<div class="min-w-0 flex flex-col">
								<span class="truncate text-xs font-medium {item.kind === 'operation' ? 'font-mono' : ''}">
									{item.title}
								</span>
								{#if item.subtitle && item.subtitle !== item.title}
									<span class="truncate text-[11px] text-muted-foreground">
										{item.subtitle}
									</span>
								{/if}
							</div>
						</div>
						{#if item.kind === "favorite"}
							<Star class="size-3.5 shrink-0 fill-amber-400 text-amber-500" />
						{/if}
					</a>
				{/each}
			{/if}
		</div>
	</DialogContent>
</Dialog>
