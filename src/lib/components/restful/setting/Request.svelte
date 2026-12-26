<script lang="ts">
	import { onMount } from "svelte";
	import { get } from "svelte/store";
	import { Plus, Trash2 } from "@lucide/svelte";
	import type { RestfulComponentConfig } from "$lib/restful/RestfulInterfaces";
	import { notifyMessage } from "$lib/stores/ui";
	import { getDefaultProxyBaseUrl } from "$lib/utils/proxy";
	import { isSensitiveHeaderName } from "$lib/types/request-config";
	import { Button } from "$lib/components/ui/button";
	import { Input } from "$lib/components/ui/input";
	import { Checkbox } from "$lib/components/ui/checkbox";
	import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from "$lib/components/ui/card";

	let { config }: { config: RestfulComponentConfig } = $props();

	let headers = $state<{ name: string; value: string; persist?: boolean }[]>([]);
	let additionalQueryParameter = $state("");
	let basePath = $state("");
	let useProxy = $state(false);
	let proxyBaseUrl = $state("");

	function addHeader() {
		headers = [...headers, { name: "", value: "" }];
	}

	function removeHeader(index: number) {
		headers = headers.filter((_, i) => i !== index);
		if (headers.length === 0) {
			addHeader();
		}
	}

	onMount(() => {
		const requestSetting = get(config.storage.requestSetting);
		headers = requestSetting.headers?.length
			? requestSetting.headers.map((h) => ({
					name: h.name ?? "",
					value: h.value ?? "",
					persist: h.persist,
				}))
			: [{ name: "", value: "" }];
		additionalQueryParameter = requestSetting.additionalQueryParameter ?? "";
		basePath = requestSetting.basePath ?? "";
		useProxy = requestSetting.useProxy;
		proxyBaseUrl = requestSetting.proxyBaseUrl?.trim() || getDefaultProxyBaseUrl();
	});

	function save() {
		const storageHeaders = headers.filter((e) => e.name.trim());
		const current = get(config.storage.requestSetting);
		config.storage.requestSetting.set({
			...current,
			headers: storageHeaders,
			additionalQueryParameter,
			basePath,
			useProxy,
			proxyBaseUrl: proxyBaseUrl.trim() || getDefaultProxyBaseUrl(),
		});
		notifyMessage.notify("Saved request settings");
	}

	function clear() {
		const current = get(config.storage.requestSetting);
		headers = [{ name: "", value: "" }];
		additionalQueryParameter = "";
		basePath = "";
		config.storage.requestSetting.set({
			...current,
			headers: [],
			additionalQueryParameter: "",
			basePath: "",
		});
		notifyMessage.notify("Cleared request settings");
	}
</script>

<Card>
	<CardHeader>
		<CardTitle>Request Settings</CardTitle>
		<CardDescription>
			Override base URL, proxy routing, default headers, and query parameters applied to every request.
		</CardDescription>
	</CardHeader>
	<CardContent class="flex flex-col gap-5">
		<div class="flex flex-col gap-1.5">
			<label for="req-base-path" class="text-xs font-medium text-foreground">Base Path</label>
			<Input
				id="req-base-path"
				bind:value={basePath}
				class="base-path font-mono text-xs"
				placeholder="https://www.example.com/api"
			/>
		</div>

		<div class="flex flex-col gap-2">
			<span class="text-xs font-medium text-foreground">CORS Proxy</span>
			<Checkbox bind:checked={useProxy} label="Use CORS proxy to call API" />
			{#if useProxy}
				<div class="flex flex-col gap-1 pl-6">
					<label for="req-proxy-base" class="text-xs text-muted-foreground">
						Proxy base URL (cors-anywhere compatible)
					</label>
					<Input
						id="req-proxy-base"
						bind:value={proxyBaseUrl}
						placeholder={getDefaultProxyBaseUrl()}
						class="font-mono text-xs"
					/>
				</div>
			{/if}
		</div>

		<div class="flex flex-col gap-2">
			<div class="flex items-center justify-between gap-2">
				<div>
					<div class="text-xs font-medium text-foreground">Request Headers</div>
					<p class="m-0 text-[11px] text-muted-foreground">
						Header values may use <code class="font-mono">{"${name}"}</code> from Variables or <code class="font-mono">{"${secrets.<name>}"}</code> from Security Custom Secrets.
					</p>
				</div>
				<Button variant="outline" size="sm" onclick={addHeader}>
					<Plus class="size-3.5" />
					<span>Add</span>
				</Button>
			</div>

			<div class="flex flex-col gap-2">
				{#each headers as header, index (index)}
					<div class="flex flex-col gap-1.5">
						<div class="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto] sm:items-center">
							<Input bind:value={header.name} placeholder="Header name" class="font-mono text-xs" />
							<Input
								bind:value={header.value}
								type={isSensitiveHeaderName(header.name) ? "password" : "text"}
								placeholder="Header value"
								class="font-mono text-xs"
							/>
							<Button
								variant="ghost"
								size="icon-sm"
								onclick={() => removeHeader(index)}
								aria-label="Remove header row"
								class="justify-self-end text-muted-foreground hover:text-destructive"
							>
								<Trash2 class="size-4" />
							</Button>
						</div>
						{#if isSensitiveHeaderName(header.name)}
							<div class="pl-1">
								<Checkbox
									checked={header.persist === true}
									onCheckedChange={(checked) => {
										header.persist = checked;
									}}
									label="Persist sensitive header to server (encrypted)"
								/>
							</div>
						{/if}
					</div>
				{/each}
			</div>
		</div>

		<div class="flex flex-col gap-1.5">
			<label for="req-additional-query" class="text-xs font-medium text-foreground">
				Additional Query Parameters
			</label>
			<p class="m-0 text-[11px] text-muted-foreground">
				Example: <code class="font-mono">{"nonce=${nonce}&t=${ts}&key=${secrets.apikey}"}</code>
			</p>
			<Input
				id="req-additional-query"
				bind:value={additionalQueryParameter}
				placeholder="key=value&foo=bar"
				class="font-mono text-xs"
			/>
		</div>
	</CardContent>
	<CardFooter class="justify-end">
		<Button variant="outline" onclick={clear}>Clear</Button>
		<Button onclick={save}>Save</Button>
	</CardFooter>
</Card>
