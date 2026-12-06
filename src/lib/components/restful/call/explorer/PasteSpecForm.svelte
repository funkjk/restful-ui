<script lang="ts">
	import { ArrowRight } from "@lucide/svelte";
	import {
		createRawSpecSource,
		isSpecSourceError,
		PASTED_SPEC_LABEL,
	} from "$lib/restful/specSource";
	import { Button } from "$lib/components/ui/button";
	import { Textarea } from "$lib/components/ui/textarea";

	let {
		onSet,
	}: {
		onSet: (text: string, label: string) => void;
	} = $props();

	let text = $state("");
	let error = $state("");

	function handleSet() {
		const result = createRawSpecSource(text, PASTED_SPEC_LABEL);
		if (isSpecSourceError(result)) {
			error = result;
			return;
		}
		error = "";
		onSet(result.text, result.label);
	}
</script>

<div class="flex flex-col gap-3 pt-2">
	<div class="flex flex-col gap-1.5">
		<label for="paste-spec-textarea" class="text-xs font-medium text-foreground">
			OpenAPI specification (JSON or YAML)
		</label>
		<Textarea
			id="paste-spec-textarea"
			bind:value={text}
			rows={12}
			placeholder="openapi: 3.0.3&#10;info:&#10;  title: My API"
			class="font-mono text-xs"
		/>
	</div>

	{#if error}
		<p class="m-0 text-xs text-destructive">{error}</p>
	{/if}

	<div class="flex justify-end">
		<Button
			onclick={handleSet}
			disabled={!text.trim()}
			class="w-full sm:w-auto"
			data-testid="load-paste-spec-button"
		>
			<span>Open Explorer</span>
			<ArrowRight class="size-4" />
		</Button>
	</div>
</div>
