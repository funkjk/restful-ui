<script lang="ts">
	import { ArrowRight, FileCode2, Upload } from "@lucide/svelte";
	import {
		createRawSpecSource,
		isSpecSourceError,
		validateSpecFile,
	} from "$lib/restful/specSource";
	import { Button } from "$lib/components/ui/button";

	let {
		onSet,
	}: {
		onSet: (text: string, label: string) => void;
	} = $props();

	let selectedName = $state("");
	let fileText = $state("");
	let error = $state("");
	let dragging = $state(false);
	let fileInput = $state<HTMLInputElement | null>(null);

	async function loadFile(file: File | undefined) {
		if (!file) return;
		const validationError = validateSpecFile(file);
		if (validationError) {
			error = validationError;
			selectedName = "";
			fileText = "";
			return;
		}
		try {
			const text = await file.text();
			const result = createRawSpecSource(text, file.name);
			if (isSpecSourceError(result)) {
				error = result;
				selectedName = "";
				fileText = "";
				return;
			}
			error = "";
			selectedName = result.label;
			fileText = result.text;
		} catch (e) {
			error = "" + e;
			selectedName = "";
			fileText = "";
		}
	}

	function onFileInput(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		void loadFile(input.files?.[0]);
	}

	function onDrop(event: DragEvent) {
		event.preventDefault();
		dragging = false;
		void loadFile(event.dataTransfer?.files?.[0]);
	}

	function handleSet() {
		const result = createRawSpecSource(fileText, selectedName);
		if (isSpecSourceError(result)) {
			error = result;
			return;
		}
		error = "";
		onSet(result.text, result.label);
	}
</script>

<div class="flex flex-col gap-3 pt-2">
	<div
		role="region"
		aria-label="OpenAPI file drop zone"
		ondragover={(e) => {
			e.preventDefault();
			dragging = true;
		}}
		ondragleave={() => {
			dragging = false;
		}}
		ondrop={onDrop}
		class="flex flex-col items-center justify-center gap-2.5 rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors {dragging ? 'border-primary bg-accent/50' : 'border-border bg-muted/20'}"
	>
		<Upload class="size-6 text-muted-foreground" />
		<div class="text-sm font-medium text-foreground">
			Drop `.json`, `.yaml`, or `.yml` file here
		</div>
		<input
			bind:this={fileInput}
			type="file"
			accept=".json,.yaml,.yml,application/json,text/yaml,text/x-yaml"
			onchange={onFileInput}
			class="hidden"
		/>
		<Button variant="outline" size="sm" onclick={() => fileInput?.click()}>
			Choose file
		</Button>
		{#if selectedName}
			<div class="mt-1 inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1 font-mono text-xs text-foreground">
				<FileCode2 class="size-3.5 text-muted-foreground" />
				<span>{selectedName}</span>
			</div>
		{/if}
	</div>

	{#if error}
		<p class="m-0 text-xs text-destructive">{error}</p>
	{/if}

	<div class="flex justify-end">
		<Button
			onclick={handleSet}
			disabled={!fileText}
			class="w-full sm:w-auto"
			data-testid="load-file-spec-button"
		>
			<span>Open Explorer</span>
			<ArrowRight class="size-4" />
		</Button>
	</div>
</div>
