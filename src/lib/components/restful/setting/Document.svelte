<script lang="ts">
	import type { RestfulComponentConfig } from "$lib/restful/RestfulInterfaces";
	import {
		createRawSpecSource,
		isSpecSourceError,
		PASTED_SPEC_LABEL,
	} from "$lib/restful/specSource";
	import { notifyMessage } from "$lib/stores/ui";
	import { Button } from "$lib/components/ui/button";
	import { Input } from "$lib/components/ui/input";
	import { Textarea } from "$lib/components/ui/textarea";
	import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from "$lib/components/ui/card";

	let { config }: { config: RestfulComponentConfig } = $props();

	const baselineText = $derived(config.documentRaw ?? "");
	const baselineLabel = $derived(config.documentLabel ?? PASTED_SPEC_LABEL);

	let text = $state("");
	let label = $state(PASTED_SPEC_LABEL);
	let error = $state("");
	let applying = $state(false);

	$effect(() => {
		text = baselineText;
		label = baselineLabel;
	});

	const dirty = $derived(text !== baselineText || label !== baselineLabel);

	function revert() {
		text = baselineText;
		label = baselineLabel;
		error = "";
	}

	async function apply() {
		if (!config.applyInlineDocument) {
			error = "Document editing is not available";
			return;
		}
		const result = createRawSpecSource(text, label);
		if (isSpecSourceError(result)) {
			error = result;
			return;
		}
		error = "";
		applying = true;
		try {
			await config.applyInlineDocument(result.text, result.label);
			notifyMessage.notify("Document applied");
		} catch (e) {
			error = "" + e;
		} finally {
			applying = false;
		}
	}
</script>

<Card>
	<CardHeader>
		<CardTitle>Inline OpenAPI Document</CardTitle>
		<CardDescription>Edit and apply changes directly to the loaded specification.</CardDescription>
	</CardHeader>
	<CardContent class="flex flex-col gap-3">
		<div class="flex flex-col gap-1">
			<label for="doc-label" class="text-xs font-medium text-foreground">Document label</label>
			<Input id="doc-label" bind:value={label} />
		</div>
		<div class="flex flex-col gap-1">
			<label for="doc-spec" class="text-xs font-medium text-foreground">
				OpenAPI spec (JSON or YAML)
			</label>
			<Textarea id="doc-spec" bind:value={text} rows={18} class="font-mono text-xs" />
		</div>
		{#if error}
			<p class="m-0 text-xs text-destructive">{error}</p>
		{/if}
	</CardContent>
	<CardFooter class="justify-end">
		<Button variant="outline" onclick={revert} disabled={!dirty || applying}>Revert</Button>
		<Button onclick={apply} disabled={applying}>Apply</Button>
	</CardFooter>
</Card>
