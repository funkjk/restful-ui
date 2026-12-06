<script lang="ts">
	import { onMount } from "svelte";
	import { get } from "svelte/store";
	import { Plus, Trash2 } from "@lucide/svelte";
	import type { RestfulComponentConfig } from "$lib/restful/RestfulInterfaces";
	import { notifyMessage } from "$lib/stores/ui";
	import {
		createLinkMapping,
		defaultLinkMappingLabel,
		type LinkMapping,
	} from "$lib/types/link-mapping";
	import {
		getAvailableTargetParams,
		migrateLinkMappings,
		validateLinkMapping,
	} from "$lib/restful/linkMapping";
	import { Button } from "$lib/components/ui/button";
	import { Input } from "$lib/components/ui/input";
	import { Select } from "$lib/components/ui/select";
	import { MethodBadge } from "$lib/components/ui/badge";
	import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from "$lib/components/ui/card";

	let { config }: { config: RestfulComponentConfig } = $props();

	let mappings = $state<LinkMapping[]>([]);
	let sourcePath = $state("");
	let sourceMethod = $state("get");
	let column = $state("");
	let targetPath = $state("");
	let targetParam = $state("");
	let label = $state("");
	let validationWarnings = $state<string[]>([]);

	const methods = ["get", "post", "put", "patch", "delete"];

	const availableTargetParams = $derived.by(() => {
		if (!targetPath.trim()) return [];
		return getAvailableTargetParams(targetPath.trim(), {});
	});

	onMount(() => {
		mappings = migrateLinkMappings(get(config.storage.linkMappings));
	});

	$effect(() => {
		if (availableTargetParams.length > 0 && !availableTargetParams.includes(targetParam)) {
			targetParam = availableTargetParams[0];
		}
	});

	function buildDraftMapping(): LinkMapping {
		return createLinkMapping({
			sourcePath: sourcePath.trim(),
			sourceMethod: sourceMethod.trim(),
			column: column.trim(),
			targetPath: targetPath.trim(),
			targetParam: targetParam.trim(),
			label: label.trim() || undefined,
		});
	}

	function addMapping() {
		const draft = buildDraftMapping();
		validationWarnings = validateLinkMapping(draft);
		if (validationWarnings.some((w) => w.endsWith("is required"))) {
			notifyMessage.notify("Required fields are missing");
			return;
		}
		mappings = [...mappings, draft];
		resetForm();
	}

	function removeMapping(id: string) {
		mappings = mappings.filter((m) => m.id !== id);
	}

	function resetForm() {
		sourcePath = "";
		sourceMethod = "get";
		column = "";
		targetPath = "";
		targetParam = "";
		label = "";
		validationWarnings = [];
	}

	function save() {
		config.storage.linkMappings.set(migrateLinkMappings([...mappings]));
		notifyMessage.notify("Saved link mappings");
	}
</script>

<div class="flex flex-col gap-4">
	{#if mappings.length > 0}
		<Card>
			<CardHeader class="pb-2">
				<CardTitle>Saved Mappings ({mappings.length})</CardTitle>
			</CardHeader>
			<CardContent class="pt-0">
				<ul class="m-0 flex list-none flex-col gap-2 p-0">
					{#each mappings as mapping (mapping.id)}
						<li class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background/60 px-3 py-2 text-xs">
							<div class="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 break-all">
								<MethodBadge method={mapping.sourceMethod} size="xs" />
								<span class="font-mono text-foreground">{mapping.sourcePath}</span>
								<span class="text-muted-foreground">→</span>
								<span class="rounded bg-muted px-1.5 py-0.5 font-mono font-semibold text-foreground">
									{mapping.column}
								</span>
								<span class="text-muted-foreground">→</span>
								<span class="font-mono text-muted-foreground">
									{defaultLinkMappingLabel(mapping)}
								</span>
							</div>
							<Button
								variant="ghost"
								size="icon-sm"
								onclick={() => removeMapping(mapping.id)}
								aria-label="Remove mapping"
								class="text-muted-foreground hover:text-destructive"
							>
								<Trash2 class="size-4" />
							</Button>
						</li>
					{/each}
				</ul>
			</CardContent>
		</Card>
	{/if}

	<Card>
		<CardHeader>
			<CardTitle>Add Link Mapping</CardTitle>
			<CardDescription>
				Define links from response columns or fields to target path prefixes without modifying the OpenAPI document.
			</CardDescription>
		</CardHeader>
		<CardContent class="grid grid-cols-1 gap-3 sm:grid-cols-2">
			<div class="flex flex-col gap-1">
				<label for="lm-source-path" class="text-xs font-medium text-foreground">Source path</label>
				<Input
					id="lm-source-path"
					bind:value={sourcePath}
					placeholder="/pet/findByStatus"
					class="font-mono text-xs"
				/>
			</div>

			<div class="flex flex-col gap-1">
				<label for="lm-source-method" class="text-xs font-medium text-foreground">Source method</label>
				<Select id="lm-source-method" bind:value={sourceMethod}>
					{#each methods as method (method)}
						<option value={method}>{method.toUpperCase()}</option>
					{/each}
				</Select>
			</div>

			<div class="flex flex-col gap-1">
				<label for="lm-column" class="text-xs font-medium text-foreground">Column / Field</label>
				<Input id="lm-column" bind:value={column} placeholder="id" class="font-mono text-xs" />
			</div>

			<div class="flex flex-col gap-1">
				<label for="lm-target-path" class="text-xs font-medium text-foreground">Target path prefix</label>
				<Input
					id="lm-target-path"
					bind:value={targetPath}
					placeholder={"/pet/{petId}"}
					class="font-mono text-xs"
				/>
			</div>

			{#if availableTargetParams.length > 0}
				<div class="flex flex-col gap-1">
					<label for="lm-target-param" class="text-xs font-medium text-foreground">Target param</label>
					<Select id="lm-target-param" bind:value={targetParam}>
						{#each availableTargetParams as param (param)}
							<option value={param}>{param}</option>
						{/each}
					</Select>
				</div>
			{:else if targetPath.trim()}
				<p class="m-0 text-xs text-muted-foreground sm:col-span-2">
					No unresolved placeholders in target path prefix (or prefix has no placeholders).
				</p>
			{/if}

			<div class="flex flex-col gap-1">
				<label for="lm-label" class="text-xs font-medium text-foreground">Label (optional)</label>
				<Input id="lm-label" bind:value={label} placeholder="Custom label" />
			</div>

			{#if validationWarnings.length > 0}
				<ul class="m-0 list-disc pl-5 text-xs text-destructive sm:col-span-2">
					{#each validationWarnings as warning, index (index)}
						<li>{warning}</li>
					{/each}
				</ul>
			{/if}
		</CardContent>
		<CardFooter class="justify-end">
			<Button variant="outline" onclick={addMapping}>
				<Plus class="size-3.5" />
				<span>Add to list</span>
			</Button>
			<Button onclick={save}>Save</Button>
		</CardFooter>
	</Card>
</div>
