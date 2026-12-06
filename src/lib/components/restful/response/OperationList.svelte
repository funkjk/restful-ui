<script lang="ts">
	import type { RestfulOperation } from "$lib/restful/RestfulOperation";
	import type { RestfulComponentConfig } from "$lib/restful/RestfulInterfaces";
	import { ArrowRight } from "@lucide/svelte";
	import { MethodBadge } from "$lib/components/ui/badge";

	let {
		config,
		value = "",
		column = "",
		currentOperation,
		onNavigate,
	}: {
		config: RestfulComponentConfig;
		value?: string;
		column?: string;
		item?: object;
		currentOperation: RestfulOperation;
		onNavigate?: () => void;
	} = $props();

	const operationList = $derived(currentOperation.getUnderOperations(column));
	const additionalParameter = $derived(currentOperation.getAdditionalParameters());
</script>

{#if operationList.length > 0}
	<div class="flex flex-col gap-1.5">
		<div class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
			Child Operations
		</div>
		<div class="flex flex-col gap-1">
			{#each operationList as operation (`${operation.method}:${operation.path}`)}
				<a
					href={config.linkSupport.createLink({
						page: "operation",
						restPath: operation.path,
						restMethod: operation.method,
						additionalSearch: additionalParameter
							? `${encodeURIComponent(column)}=${encodeURIComponent(value)}&${additionalParameter}`
							: `${encodeURIComponent(column)}=${encodeURIComponent(value)}`,
					})}
					onclick={() => onNavigate?.()}
					class="group flex min-h-9 items-center justify-between gap-2 rounded-md border border-border/70 bg-background/60 px-2.5 py-1.5 text-xs no-underline transition-colors hover:border-foreground/30 hover:bg-accent"
				>
					<div class="flex min-w-0 items-center gap-2">
						<MethodBadge method={operation.method ?? "get"} size="xs" />
						<span class="font-mono text-foreground break-all">{operation.path}</span>
					</div>
					<ArrowRight class="size-3.5 shrink-0 text-muted-foreground group-hover:text-foreground" />
				</a>
			{/each}
		</div>
	</div>
{/if}
