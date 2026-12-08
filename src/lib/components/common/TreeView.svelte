<script module lang="ts">
	export interface TreeObject {
		label: string;
		children: TreeObject[];
		[key: string]: any;
	}
</script>

<script lang="ts">
	import type { Snippet } from "svelte";
	import { ChevronRight } from "@lucide/svelte";
	import TreeView from "./TreeView.svelte";

	let {
		tree,
		selectTree,
		treePath: treePathProp,
		forceExpand = false,
		content,
	}: {
		tree: TreeObject;
		selectTree: string[];
		treePath?: string[];
		forceExpand?: boolean;
		content?: Snippet<[{ tree: TreeObject }]>;
	} = $props();

	let treePath = $derived(treePathProp ?? [tree.label]);
	let label = $derived(tree.label);
	let children = $derived(tree.children);
	let isSelectedTree = $derived(
		treePath.every((segment, idx) => selectTree[idx] === segment),
	);
	let hasChildren = $derived(Boolean(children && children.length > 0));
	let manualExpanded = $state<boolean | null>(null);

	let expanded = $derived(
		forceExpand || (manualExpanded !== null ? manualExpanded : isSelectedTree),
	);

	function toggleExpansion() {
		manualExpanded = !expanded;
	}
</script>

<ul class="m-0 list-none select-none {treePath.length > 1 ? 'ml-2.5 border-l border-border/70 pl-2' : 'pl-0'}">
	<li class="my-0.5">
		<div
			class="flex flex-wrap items-center gap-1 rounded-md px-1.5 py-1 text-xs transition-colors {isSelectedTree ? 'bg-accent/70 text-foreground font-medium' : 'text-muted-foreground hover:bg-accent/40 hover:text-foreground'}"
		>
			{#if hasChildren}
				<button
					type="button"
					onclick={toggleExpansion}
					aria-expanded={expanded}
					class="inline-flex min-w-0 items-center gap-1 text-left font-mono cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
				>
					<ChevronRight
						class="size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 {expanded ? 'rotate-90' : ''}"
					/>
					<span class="truncate">{label}</span>
				</button>
			{:else}
				<span class="inline-flex min-w-0 items-center gap-1 pl-4 font-mono">
					<span class="truncate">{label}</span>
				</span>
			{/if}

			{#if content}
				<span class="inline-flex flex-wrap items-center gap-1 ml-0.5">
					{@render content({ tree })}
				</span>
			{/if}
		</div>

		{#if hasChildren && expanded}
			{#each children as child (child.label)}
				<TreeView
					tree={child}
					{selectTree}
					treePath={[...treePath, child.label]}
					{forceExpand}
					{content}
				/>
			{/each}
		{/if}
	</li>
</ul>
