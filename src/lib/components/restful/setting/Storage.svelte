<script lang="ts">
	import { onMount } from "svelte";
	import { JSONEditor, Mode } from "svelte-jsoneditor";
	import type { Readable, Writable } from "svelte/store";
	import type { RestfulComponentConfig } from "$lib/restful/RestfulInterfaces";
	import { notifyMessage } from "$lib/stores/ui";
	import { Button } from "$lib/components/ui/button";
	import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from "$lib/components/ui/card";

	let { config }: { config: RestfulComponentConfig } = $props();

	const keys = [
		"dataTableFilters",
		"dataTableSelectedColumn",
		"dataTableDisplayTypes",
		"parameterHistories",
		"responses",
		"selectedTableKeys",
	];

	let inputValue = $state(
		keys.reduce(
			(prev, current) => {
				prev[current] = { json: {} };
				return prev;
			},
			{} as Record<string, { json: unknown }>,
		),
	);

	function cloneJson(value: unknown) {
		if (value == null || typeof value !== "object") {
			return {};
		}
		return JSON.parse(JSON.stringify(value));
	}

	onMount(() => {
		const unsubs = keys.map((key) => {
			const store = (config.storage as any)[key] as Readable<any>;
			return store.subscribe((value) => {
				inputValue[key] = { json: cloneJson(value) };
			});
		});
		return () => unsubs.forEach((unsub) => unsub());
	});

	function save() {
		keys.forEach((key) => {
			const store = (config.storage as any)[key] as Writable<any>;
			store.set(inputValue[key].json);
		});
		notifyMessage.notify("Saved browser storage");
	}

	function clear() {
		keys.forEach((key) => {
			inputValue[key] = { json: {} };
		});
		notifyMessage.notify("Reset editors (click Save to apply)");
	}
</script>

<Card>
	<CardHeader>
		<CardTitle>Browser Storage</CardTitle>
		<CardDescription>
			Inspect or edit cached GET responses, body parameter histories, and table preferences stored locally.
		</CardDescription>
	</CardHeader>
	<CardContent class="flex flex-col gap-4">
		{#each keys as key (key)}
			<div class="storage-editor-box flex flex-col gap-1.5">
				<h4 class="m-0 font-mono text-xs font-semibold text-foreground">{key}</h4>
				<div class="rounded-md border border-border overflow-hidden">
					<JSONEditor bind:content={inputValue[key]} mode={Mode.text} />
				</div>
			</div>
		{/each}
	</CardContent>
	<CardFooter class="justify-end">
		<Button variant="outline" onclick={clear}>Clear</Button>
		<Button onclick={save}>Save</Button>
	</CardFooter>
</Card>

<style>
	.storage-editor-box :global(.jse-main) {
		max-height: 360px;
	}
</style>
