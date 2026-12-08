<script lang="ts">
	import { TableProperties } from "@lucide/svelte";
	import { getTargetNestKeys, isObjectArray } from "$lib/utils/utils";
	import { Button } from "$lib/components/ui/button";
	import {
		DropdownMenu,
		DropdownMenuContent,
		DropdownMenuItem,
		DropdownMenuLabel,
		DropdownMenuSeparator,
		DropdownMenuTrigger,
	} from "$lib/components/ui/dropdown-menu";

	let {
		onselect,
		tableKey = $bindable(""),
		response,
	}: {
		onselect: (key: string) => void;
		tableKey?: string;
		response: any;
	} = $props();

	const tableKeyCandidates = $derived(
		response ? getTargetNestKeys(response, isObjectArray) : [],
	);

	function selectTableKey(key: string) {
		tableKey = key;
		onselect(key);
	}
</script>

{#if tableKeyCandidates.length > 0}
	<DropdownMenu>
		<DropdownMenuTrigger>
			{#snippet child({ props })}
				<Button
					variant="outline"
					size="sm"
					class="h-8 gap-1.5 text-xs shrink-0"
					{...props}
				>
					<TableProperties class="size-3.5" />
					<span class="max-w-32 truncate font-mono">
						{tableKey || "Table key"}
					</span>
				</Button>
			{/snippet}
		</DropdownMenuTrigger>
		<DropdownMenuContent align="end" class="w-56">
			<DropdownMenuLabel>Array property</DropdownMenuLabel>
			<DropdownMenuSeparator />
			<DropdownMenuItem onSelect={() => selectTableKey("")}>
				<span class="text-xs text-muted-foreground">None (root)</span>
			</DropdownMenuItem>
			{#each tableKeyCandidates as candidate (candidate)}
				<DropdownMenuItem onSelect={() => selectTableKey(candidate)}>
					<span class="font-mono text-xs truncate">{candidate}</span>
				</DropdownMenuItem>
			{/each}
		</DropdownMenuContent>
	</DropdownMenu>
{/if}
