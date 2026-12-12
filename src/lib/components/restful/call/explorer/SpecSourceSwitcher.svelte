<script lang="ts">
	import type { SpecSourceTab } from "$lib/restful/specSource";
	import UrlBasePage from "../url-base/UrlBasePage.svelte";
	import PasteSpecForm from "./PasteSpecForm.svelte";
	import FileSpecForm from "./FileSpecForm.svelte";
	import { Card, CardContent } from "$lib/components/ui/card";
	import { Tabs, TabsContent, TabsList, TabsTrigger } from "$lib/components/ui/tabs";

	let {
		activeTab = $bindable("url" as SpecSourceTab),
		editingUrl = $bindable(""),
		useProxy = $bindable(false),
		proxyBaseUrl = $bindable(""),
		onSetUrl,
		onSetRaw,
	}: {
		activeTab?: SpecSourceTab;
		editingUrl?: string;
		useProxy?: boolean;
		proxyBaseUrl?: string;
		onSetUrl: (url: string, proxy: { use: boolean; base: string }) => void;
		onSetRaw: (text: string, label: string) => void;
	} = $props();
</script>

<Card>
	<CardContent class="p-4 sm:p-5">
		<Tabs bind:value={activeTab}>
			<TabsList class="w-full sm:w-auto">
				<TabsTrigger value="url" class="flex-1 sm:flex-initial">URL</TabsTrigger>
				<TabsTrigger value="paste" class="flex-1 sm:flex-initial">Paste</TabsTrigger>
				<TabsTrigger value="file" class="flex-1 sm:flex-initial">File</TabsTrigger>
			</TabsList>

			<TabsContent value="url">
				<UrlBasePage
					bind:editingUrl
					bind:useProxy
					bind:proxyBaseUrl
					onSet={onSetUrl}
				/>
			</TabsContent>
			<TabsContent value="paste">
				<PasteSpecForm onSet={onSetRaw} />
			</TabsContent>
			<TabsContent value="file">
				<FileSpecForm onSet={onSetRaw} />
			</TabsContent>
		</Tabs>
	</CardContent>
</Card>
