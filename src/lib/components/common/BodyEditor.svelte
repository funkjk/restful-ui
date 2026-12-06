<script lang="ts">
	import { JSONEditor, Mode } from "svelte-jsoneditor";
	import { Maximize2, Check } from "@lucide/svelte";
	import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "$lib/components/ui/dialog";
	import { Button } from "$lib/components/ui/button";

	let {
		value = $bindable(""),
	}: {
		value?: string;
	} = $props();

	let content = $state<{ text: string; json?: undefined }>({ text: "" });
	let editor = $state<JSONEditor | null>(null);
	let fullscreenOpen = $state(false);
	let fullscreenContent = $state<{ text: string; json?: undefined }>({ text: "" });

	$effect(() => {
		const nextText = value ?? "";
		if (content.text !== nextText) {
			content = { text: nextText, json: undefined };
			if (editor) {
				editor.update(content);
			}
		}
	});

	function handleChange(updatedContent: any) {
		if (updatedContent.text || updatedContent.text === "") {
			value = updatedContent.text;
		} else {
			value = JSON.stringify(updatedContent.json, null, 2);
		}
		content = { text: value, json: undefined };
	}

	function openFullscreen() {
		fullscreenContent = { text: value ?? "", json: undefined };
		fullscreenOpen = true;
	}

	function handleFullscreenChange(updatedContent: any) {
		if (updatedContent.text || updatedContent.text === "") {
			fullscreenContent = { text: updatedContent.text, json: undefined };
		} else {
			fullscreenContent = {
				text: JSON.stringify(updatedContent.json, null, 2),
				json: undefined,
			};
		}
	}

	function applyFullscreen() {
		value = fullscreenContent.text;
		fullscreenOpen = false;
	}
</script>

{#if value || value === ""}
	<div class="relative rounded-lg border border-border overflow-hidden bg-card">
		<div class="flex items-center justify-between border-b border-border bg-muted/40 px-2.5 py-1.5">
			<span class="font-mono text-[11px] text-muted-foreground">JSON Body</span>
			<Button
				variant="ghost"
				size="sm"
				onclick={openFullscreen}
				class="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
				title="Expand editor"
				aria-label="Expand JSON editor"
			>
				<Maximize2 class="size-3.5" />
				<span>Expand</span>
			</Button>
		</div>
		<div class="body-editor-inline">
			<JSONEditor
				bind:this={editor}
				{content}
				mode={Mode.text}
				onChange={handleChange}
			/>
		</div>
	</div>
{/if}

<Dialog bind:open={fullscreenOpen}>
	<DialogContent class="max-w-4xl w-[calc(100vw-1rem)] h-[88dvh] max-h-[88dvh] flex flex-col p-3 sm:p-4 gap-3">
		<DialogHeader>
			<DialogTitle>Edit JSON Body</DialogTitle>
		</DialogHeader>
		<div class="body-editor-fullscreen flex-1 min-h-0 rounded-md border border-border overflow-hidden">
			{#if fullscreenOpen}
				<JSONEditor
					content={fullscreenContent}
					mode={Mode.text}
					onChange={handleFullscreenChange}
				/>
			{/if}
		</div>
		<DialogFooter>
			<Button variant="outline" onclick={() => (fullscreenOpen = false)}>Cancel</Button>
			<Button onclick={applyFullscreen}>
				<Check class="size-4" />
				<span>Done</span>
			</Button>
		</DialogFooter>
	</DialogContent>
</Dialog>

<style>
	.body-editor-inline :global(.jse-main) {
		min-height: 220px;
		max-height: 360px;
	}
	.body-editor-fullscreen :global(.jse-main) {
		height: 100%;
	}
</style>
