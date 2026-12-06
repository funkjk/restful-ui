<script lang="ts">
	import {
		methods,
		type RestfulOperation,
	} from "$lib/restful/RestfulOperation";
	import type { PathTreeObject } from "$lib/restful/PathTree";
	import type { RestfulComponentConfig } from "$lib/restful/RestfulInterfaces";
	import { filterPathTree } from "$lib/restful/breadcrumbs";
	import { PAGE } from "$lib/utils/utils";
	import { Search, X } from "@lucide/svelte";
	import TreeView from "../../common/TreeView.svelte";
	import { MethodBadge } from "$lib/components/ui/badge";

	let {
		rootTree,
		currentOperation,
		config,
		onNavigate,
	}: {
		rootTree: PathTreeObject;
		currentOperation: RestfulOperation;
		config: RestfulComponentConfig;
		onNavigate?: () => void;
	} = $props();

	let searchQuery = $state("");

	const filteredTree = $derived.by(() => {
		if (!rootTree) return null;
		return filterPathTree(rootTree, searchQuery);
	});

	const selectTree = $derived(
		(currentOperation.path ?? "/")
			.split("/")
			.map((segment) => segment + "/"),
	);

	function isActiveOperation(path: string, method: string): boolean {
		return (
			currentOperation.path === path &&
			(currentOperation.method ?? "").toLowerCase() === method.toLowerCase()
		);
	}
</script>

<div class="flex flex-col gap-2">
	<div class="relative">
		<Search class="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
		<input
			type="search"
			bind:value={searchQuery}
			placeholder="Filter paths, methods, tags..."
			aria-label="Filter API paths"
			class="flex h-8 w-full rounded-md border border-input bg-background pl-8 pr-7 text-base md:text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
		/>
		{#if searchQuery}
			<button
				type="button"
				onclick={() => (searchQuery = "")}
				aria-label="Clear filter"
				class="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex size-5 items-center justify-center rounded text-muted-foreground hover:text-foreground cursor-pointer"
			>
				<X class="size-3" />
			</button>
		{/if}
	</div>

	{#if filteredTree}
		<div class="overflow-x-auto pb-2">
			<TreeView
				tree={filteredTree}
				{selectTree}
				forceExpand={searchQuery.trim().length > 0}
			>
				{#snippet content({ tree })}
					{@const pathTree = tree as PathTreeObject}
					{#if pathTree?.targetApi}
						{#each methods as method (method)}
							{#if pathTree.targetApi?.api?.[method]}
								<a
									href={config.linkSupport.createLink({
										page: PAGE.OPERATION,
										restPath: pathTree.targetApi.path,
										restMethod: method,
										additionalSearch:
											currentOperation.getAdditionalParameters(
												pathTree.targetApi.path,
											),
									})}
									onclick={() => onNavigate?.()}
									class="no-underline hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
								>
									<MethodBadge
										{method}
										size="xs"
										active={isActiveOperation(pathTree.targetApi.path, method)}
									/>
								</a>
							{/if}
						{/each}
					{/if}
				{/snippet}
			</TreeView>
		</div>
	{:else}
		<p class="px-2 py-4 text-center text-xs text-muted-foreground">
			No matching endpoints found.
		</p>
	{/if}
</div>
