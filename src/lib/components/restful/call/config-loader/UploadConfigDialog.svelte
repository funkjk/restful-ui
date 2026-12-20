<script lang="ts">
	import {
		AlertTriangle,
		CheckCircle2,
		FileJson,
		Lock,
		Upload,
	} from "@lucide/svelte";
	import {
		parseUploadedServerConfig,
		validateConfigUploadFile,
	} from "$lib/restful/configImport";
	import {
		getOpenApiSourceDisplay,
		isInlineOpenApiSource,
		type ServerConfig,
	} from "$lib/restful/config-server/ServerSupport";
	import {
		encryptServerConfigForClient,
		hasClientEncryptedSecrets,
		hasPersistablePlaintextSecrets,
	} from "$lib/restful/crypto/clientConfigCrypto";
	import {
		encryptionKey,
		ensureEncryptionKey,
	} from "$lib/stores/encryptionKey";
	import { withAppBase } from "$lib/utils/app-base";
	import { notifyMessage } from "$lib/stores/ui";
	import {
		Dialog,
		DialogContent,
		DialogDescription,
		DialogFooter,
		DialogHeader,
		DialogTitle,
	} from "$lib/components/ui/dialog";
	import {
		Tabs,
		TabsContent,
		TabsList,
		TabsTrigger,
	} from "$lib/components/ui/tabs";
	import { Button } from "$lib/components/ui/button";
	import { Input } from "$lib/components/ui/input";
	import { Textarea } from "$lib/components/ui/textarea";
	import { Badge } from "$lib/components/ui/badge";

	let {
		open = $bindable(false),
		onCreated,
	}: {
		open?: boolean;
		onCreated: (configurationId: string) => void;
	} = $props();

	let inputMode = $state<"file" | "paste">("file");
	let selectedFileName = $state("");
	let rawJsonText = $state("");
	let parsedConfig = $state<ServerConfig | null>(null);
	let warnings = $state<string[]>([]);
	let serverName = $state("");
	let parseError = $state("");
	let submitError = $state("");
	let dragging = $state(false);
	let submitting = $state(false);
	let fileInput = $state<HTMLInputElement | null>(null);

	function resetForm() {
		inputMode = "file";
		selectedFileName = "";
		rawJsonText = "";
		parsedConfig = null;
		warnings = [];
		serverName = "";
		parseError = "";
		submitError = "";
		dragging = false;
		submitting = false;
	}

	function applyJsonText(text: string, fileName?: string) {
		submitError = "";
		if (!text.trim()) {
			parsedConfig = null;
			warnings = [];
			parseError = "";
			return;
		}
		const result = parseUploadedServerConfig(text, fileName);
		if ("error" in result) {
			parsedConfig = null;
			warnings = [];
			parseError = result.error;
			return;
		}
		parseError = "";
		parsedConfig = result.config;
		warnings = result.warnings;
		serverName = result.config.serverName;
	}

	async function loadConfigFile(file: File | undefined) {
		if (!file) return;
		submitError = "";
		const validationError = validateConfigUploadFile(file);
		if (validationError) {
			parseError = validationError;
			selectedFileName = "";
			parsedConfig = null;
			warnings = [];
			return;
		}
		try {
			const text = await file.text();
			selectedFileName = file.name;
			rawJsonText = text;
			applyJsonText(text, file.name);
		} catch (e) {
			parseError = e instanceof Error ? e.message : String(e);
			selectedFileName = "";
			parsedConfig = null;
			warnings = [];
		}
	}

	function onFileChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		void loadConfigFile(input.files?.[0]);
	}

	function onFileDrop(event: DragEvent) {
		event.preventDefault();
		dragging = false;
		void loadConfigFile(event.dataTransfer?.files?.[0]);
	}

	function onPasteChange() {
		selectedFileName = "";
		applyJsonText(rawJsonText);
	}

	async function handleSubmit() {
		if (!parsedConfig) return;
		const trimmedName = serverName.trim();
		if (!trimmedName) {
			submitError = "Server Name is required";
			return;
		}

		submitError = "";
		submitting = true;
		try {
			let payload: ServerConfig = {
				...parsedConfig,
				serverName: trimmedName,
			};
			if (hasPersistablePlaintextSecrets(payload.requestSettings)) {
				const key = await ensureEncryptionKey({
					title: "Set Encryption Key to Upload Secrets",
					description:
						"This configuration includes persisted credentials. Enter a passphrase to encrypt them in your browser before uploading.",
				});
				if (!key) {
					submitError =
						"Encryption key is required to upload persisted credentials.";
					return;
				}
				payload = await encryptServerConfigForClient(payload, key);
			}
			const response = await fetch(withAppBase("/api/configs"), {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(payload),
			});
			if (!response.ok) {
				const errorBody = await response.json().catch(() => null);
				submitError =
					errorBody?.error ||
					response.statusText ||
					"Failed to upload configuration";
				return;
			}
			const data = await response.json();
			notifyMessage.notify("Uploaded configuration");
			open = false;
			resetForm();
			onCreated(data.configurationId);
		} catch (e) {
			submitError =
				e instanceof Error ? e.message : "Failed to upload configuration";
		} finally {
			submitting = false;
		}
	}

	const canSubmit = $derived(
		Boolean(parsedConfig) && serverName.trim().length > 0 && !submitting,
	);
	const hasPlaintextSecretsToEncrypt = $derived(
		Boolean(parsedConfig && hasPersistablePlaintextSecrets(parsedConfig.requestSettings)),
	);
	const hasAlreadyEncryptedSecrets = $derived(
		Boolean(parsedConfig && hasClientEncryptedSecrets(parsedConfig.requestSettings)),
	);
</script>

<Dialog
	bind:open
	onOpenChange={(nextOpen) => {
		if (!nextOpen) {
			resetForm();
		}
	}}
>
	<DialogContent class="max-w-xl">
		<DialogHeader>
			<DialogTitle>Upload Config</DialogTitle>
			<DialogDescription>
				Import a Server Config JSON file (exported from Settings &rarr; Persist or authored manually) as a new saved workspace.
			</DialogDescription>
		</DialogHeader>

		<div class="flex flex-col gap-4" data-testid="upload-config-form">
			<Tabs bind:value={inputMode}>
				<TabsList class="w-full sm:w-auto">
					<TabsTrigger value="file" class="flex-1 sm:flex-initial">JSON File</TabsTrigger>
					<TabsTrigger value="paste" class="flex-1 sm:flex-initial">Paste JSON</TabsTrigger>
				</TabsList>

				<TabsContent value="file" class="pt-2">
					<div
						role="region"
						aria-label="Config JSON file drop zone"
						ondragover={(e) => {
							e.preventDefault();
							dragging = true;
						}}
						ondragleave={() => {
							dragging = false;
						}}
						ondrop={onFileDrop}
						class="flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors {dragging ? 'border-primary bg-accent/50' : 'border-border bg-muted/20'}"
					>
						<Upload class="size-5 text-muted-foreground" />
						<div class="text-xs font-medium text-foreground">
							Drop a `.json` config file here
						</div>
						<input
							bind:this={fileInput}
							type="file"
							accept=".json,application/json"
							onchange={onFileChange}
							data-testid="upload-config-file-input"
							class="hidden"
						/>
						<Button variant="outline" size="sm" onclick={() => fileInput?.click()}>
							Choose JSON file
						</Button>
						{#if selectedFileName}
							<div class="inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1 font-mono text-xs text-foreground">
								<FileJson class="size-3.5 text-muted-foreground" />
								<span>{selectedFileName}</span>
							</div>
						{/if}
					</div>
				</TabsContent>

				<TabsContent value="paste" class="pt-2">
					<Textarea
						id="upload-config-json-textarea"
						bind:value={rawJsonText}
						oninput={onPasteChange}
						rows={8}
						placeholder={'{"serverName": "My API", "openApiUrl": "https://api.example.com/openapi.json"}'}
						class="font-mono text-xs"
						data-testid="upload-config-json-textarea"
					/>
				</TabsContent>
			</Tabs>

			{#if parseError}
				<p class="m-0 text-xs text-destructive" role="alert">{parseError}</p>
			{/if}

			{#if parsedConfig}
				<div class="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-3">
					<div class="flex items-center gap-1.5 text-xs font-medium text-foreground">
						<CheckCircle2 class="size-4 text-emerald-600 dark:text-emerald-400" />
						<span>Valid configuration</span>
					</div>

					<div class="flex flex-col gap-1">
						<label for="upload-config-server-name" class="text-xs font-medium text-foreground">
							Server Name<span class="ml-0.5 text-destructive">*</span>
						</label>
						<Input
							id="upload-config-server-name"
							bind:value={serverName}
							placeholder="My API Workspace"
							class="text-xs"
						/>
					</div>

					<div class="flex flex-col gap-1.5 text-xs">
						<div class="flex flex-col gap-0.5">
							<span class="text-[11px] font-medium text-muted-foreground">
								{isInlineOpenApiSource(parsedConfig) ? "Inline OpenAPI Document" : "OpenAPI URL"}
							</span>
							<span class="break-all font-mono text-[11px] text-foreground">
								{getOpenApiSourceDisplay(parsedConfig)}
							</span>
						</div>

						{#if parsedConfig.requestSettings.basePath}
							<div class="flex flex-col gap-0.5">
								<span class="text-[11px] font-medium text-muted-foreground">Base Path</span>
								<span class="break-all font-mono text-[11px] text-foreground">
									{parsedConfig.requestSettings.basePath}
								</span>
							</div>
						{/if}

						<div class="flex flex-wrap gap-1.5 pt-1">
							<Badge variant="outline" class="font-mono text-[10px]">
								Proxy: {parsedConfig.requestSettings.useProxy ? "ON" : "OFF"}
							</Badge>
							<Badge variant="outline" class="font-mono text-[10px]">
								Headers: {parsedConfig.requestSettings.headers.length}
							</Badge>
							{#if parsedConfig.requestSettings.security?.bearer}
								<Badge variant="outline" class="font-mono text-[10px]">Bearer</Badge>
							{/if}
							{#if parsedConfig.requestSettings.security?.apiKeys?.length}
								<Badge variant="outline" class="font-mono text-[10px]">
									API Keys: {parsedConfig.requestSettings.security.apiKeys.length}
								</Badge>
							{/if}
							{#if parsedConfig.requestSettings.security?.oauth2Pkce}
								<Badge variant="outline" class="font-mono text-[10px]">OAuth2</Badge>
							{/if}
							{#if parsedConfig.linkMappings?.length}
								<Badge variant="outline" class="font-mono text-[10px]">
									Links: {parsedConfig.linkMappings.length}
								</Badge>
							{/if}
							{#if parsedConfig.favorites?.length}
								<Badge variant="outline" class="font-mono text-[10px]">
									Favorites: {parsedConfig.favorites.length}
								</Badge>
							{/if}
						</div>
					</div>

					{#if hasPlaintextSecretsToEncrypt}
						<div class="flex items-start gap-2 rounded-md border border-border bg-background/60 p-2.5 text-[11px] text-muted-foreground">
							<Lock class="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
							<span>
								{#if $encryptionKey}
									Persisted secrets will be encrypted in your browser with your saved encryption key before uploading.
								{:else}
									Persisted secrets detected. You will be prompted to set an encryption passphrase before uploading.
								{/if}
							</span>
						</div>
					{:else if hasAlreadyEncryptedSecrets}
						<div class="flex items-start gap-2 rounded-md border border-border bg-background/60 p-2.5 text-[11px] text-muted-foreground">
							<Lock class="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
							<span>
								Secrets in this file are already client-side encrypted (E2EE) and will be uploaded as-is.
							</span>
						</div>
					{/if}

					{#if warnings.length > 0}
						<div class="flex flex-col gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-foreground">
							<div class="flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-400">
								<AlertTriangle class="size-3.5 shrink-0" />
								<span>Server persistence notice</span>
							</div>
							{#each warnings as warning (warning)}
								<p class="m-0 text-muted-foreground">{warning}</p>
							{/each}
						</div>
					{/if}
				</div>
			{/if}

			{#if submitError}
				<p class="m-0 text-xs text-destructive" role="alert">{submitError}</p>
			{/if}
		</div>

		<DialogFooter>
			<Button variant="outline" onclick={() => (open = false)} disabled={submitting}>
				Cancel
			</Button>
			<Button
				onclick={handleSubmit}
				disabled={!canSubmit}
				data-testid="upload-config-submit"
			>
				{submitting ? "Uploading..." : "Upload & Open"}
			</Button>
		</DialogFooter>
	</DialogContent>
</Dialog>
