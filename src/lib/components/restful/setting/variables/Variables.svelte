<script lang="ts">
	import { onMount } from "svelte";
	import { get } from "svelte/store";
	import { Plus, Trash2 } from "@lucide/svelte";
	import type { RestfulComponentConfig } from "$lib/restful/RestfulInterfaces";
	import { notifyMessage } from "$lib/stores/ui";
	import { Button } from "$lib/components/ui/button";
	import { Input } from "$lib/components/ui/input";
	import { Checkbox } from "$lib/components/ui/checkbox";
	import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from "$lib/components/ui/card";

	let { config }: { config: RestfulComponentConfig } = $props();

	let entries = $state<
		{
			name: string;
			expression: string;
			persist: boolean;
		}[]
	>([]);

	function addEntry() {
		entries = [...entries, { name: "", expression: "", persist: true }];
	}

	function removeEntry(index: number) {
		entries = entries.filter((_, i) => i !== index);
		if (entries.length === 0) {
			addEntry();
		}
	}

	onMount(() => {
		const stored = get(config.storage.requestSetting).variables?.entries;
		if (stored?.length) {
			entries = stored.map((e) => ({
				name: e.name ?? "",
				expression: e.expression ?? "",
				persist: e.persist !== false,
			}));
		} else {
			entries = [{ name: "", expression: "", persist: true }];
		}
	});

	function save() {
		const current = get(config.storage.requestSetting);
		const filtered = entries
			.filter((e) => e.name.trim())
			.map((e) => ({
				name: e.name.trim(),
				expression: e.expression,
				persist: e.persist !== false,
			}));
		config.storage.requestSetting.set({
			...current,
			variables: filtered.length > 0 ? { entries: filtered } : undefined,
		});
		notifyMessage.notify("Saved variables");
	}

	function clear() {
		entries = [{ name: "", expression: "", persist: true }];
		const current = get(config.storage.requestSetting);
		config.storage.requestSetting.set({
			...current,
			variables: undefined,
		});
		notifyMessage.notify("Cleared variables");
	}
</script>

<Card>
	<CardHeader>
		<CardTitle>Variables (CEL)</CardTitle>
		<CardDescription>
			Evaluated on every request and available as <code class="font-mono">{"${name}"}</code> in headers and query parameters. Uncheck Persist to keep a value session-only.
		</CardDescription>
	</CardHeader>
	<CardContent class="flex flex-col gap-4">
		<div class="rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground space-y-1">
			<div>
				<span class="font-medium text-foreground">Functions:</span>
				<code class="font-mono">timestamp()</code>, <code class="font-mono">timestamp_s()</code>,
				<code class="font-mono">uuid()</code>, <code class="font-mono">hmac_sha256(msg, key)</code>,
				<code class="font-mono">base64(bytes)</code>, <code class="font-mono">hex(bytes)</code>
			</div>
			<div>
				<span class="font-medium text-foreground">Context:</span>
				<code class="font-mono">request.method</code>, <code class="font-mono">request.path</code>,
				<code class="font-mono">request.body</code>, <code class="font-mono">secrets.&lt;name&gt;</code>
			</div>
		</div>

		<div class="flex flex-col gap-2.5">
			{#each entries as entry, index (index)}
				<div class="grid grid-cols-1 gap-2 rounded-md border border-border/70 bg-background/40 p-2.5 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto_auto] sm:items-center">
					<Input bind:value={entry.name} placeholder="Variable name" class="font-mono text-xs" />
					<Input bind:value={entry.expression} placeholder="CEL expression" class="font-mono text-xs" />
					<Checkbox bind:checked={entry.persist} label="Persist" class="text-xs" />
					<Button
						variant="ghost"
						size="icon-sm"
						onclick={() => removeEntry(index)}
						aria-label="Remove variable row"
						class="justify-self-end text-muted-foreground hover:text-destructive"
					>
						<Trash2 class="size-4" />
					</Button>
				</div>
			{/each}
		</div>

		<div>
			<Button variant="outline" size="sm" onclick={addEntry}>
				<Plus class="size-3.5" />
				<span>Add variable</span>
			</Button>
		</div>
	</CardContent>
	<CardFooter class="justify-end">
		<Button variant="outline" onclick={clear}>Clear</Button>
		<Button onclick={save}>Save</Button>
	</CardFooter>
</Card>
