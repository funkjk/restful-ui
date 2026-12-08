<script module lang="ts">
	let lastSelectedName = "";
</script>

<script lang="ts">
	import type { Component } from "svelte";
	import type { OpenAPI } from "openapi-types";
	import type { RestfulComponentConfig } from "$lib/restful/RestfulInterfaces";
	import Storage from "../setting/Storage.svelte";
	import Request from "../setting/Request.svelte";
	import Variables from "../setting/variables/Variables.svelte";
	import Security from "../setting/Security.svelte";
	import LinkMappings from "../setting/LinkMappings.svelte";
	import Persist from "../setting/Persist.svelte";
	import Document from "../setting/Document.svelte";
	import { isServerBuildMode } from "$lib/utils/build-mode";
	import {
		OAUTH2_CODE_PARAM,
		OAUTH2_ERROR_PARAM,
	} from "$lib/restful/security/oauth2Pkce";
	import { Tabs, TabsList, TabsTrigger } from "$lib/components/ui/tabs";

	let {
		config,
		document,
	}: { config: RestfulComponentConfig; document?: OpenAPI.Document } = $props();

	const isInlineDocument = $derived(
		Boolean(config.documentRaw?.trim() && !config.documentUrl?.trim()),
	);

	type SettingOption = {
		name: string;
		value: Component<{
			config: RestfulComponentConfig;
			document?: OpenAPI.Document;
		}>;
	};

	const options = $derived.by((): SettingOption[] => {
		const list: SettingOption[] = [
			{ name: "Request", value: Request },
			{ name: "Variables", value: Variables },
			{ name: "Security", value: Security },
			{ name: "Links", value: LinkMappings },
			{ name: "Storage", value: Storage },
		];
		if (isInlineDocument) {
			list.unshift({ name: "Document", value: Document });
		}
		if (isServerBuildMode()) {
			list.push({ name: "Persist", value: Persist });
		}
		return list;
	});

	function isOAuthCallback(): boolean {
		if (typeof window === "undefined") return false;
		const params = new URLSearchParams(window.location.search);
		return params.has(OAUTH2_CODE_PARAM) || params.has(OAUTH2_ERROR_PARAM);
	}

	if (isOAuthCallback()) {
		lastSelectedName = "Security";
	}
	let selectedName = $state(lastSelectedName);

	$effect(() => {
		if (!options.some((o) => o.name === selectedName)) {
			selectedName = options[0]?.name ?? "";
		}
	});

	const selected = $derived(
		options.find((o) => o.name === selectedName) ?? options[0],
	);
</script>

<div class="flex flex-col gap-5">
	<div class="flex flex-col gap-1">
		<h1 class="m-0 text-left text-lg font-semibold tracking-tight text-foreground">
			Settings
		</h1>
		<p class="m-0 text-xs text-muted-foreground">
			Configure request options, variables, authentication, custom links, and persistence.
		</p>
	</div>

	<Tabs
		bind:value={selectedName}
		onValueChange={(next) => {
			lastSelectedName = next;
		}}
	>
		<TabsList class="w-full justify-start">
			{#each options as option (option.name)}
				<TabsTrigger value={option.name}>{option.name}</TabsTrigger>
			{/each}
		</TabsList>
	</Tabs>

	{#if selected}
		{@const SelectedPanel = selected.value}
		<SelectedPanel {config} {document} />
	{/if}
</div>
