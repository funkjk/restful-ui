<script lang="ts">
	import { onMount } from "svelte";
	import type { OpenAPI } from "openapi-types";
	import {
		ChevronDown,
		ExternalLink,
		Home,
		Menu,
		PanelLeftClose,
		PanelLeftOpen,
		RefreshCw,
		Search,
		Settings as SettingsIcon,
		Terminal,
	} from "@lucide/svelte";
	import Operation from "$lib/components/restful/base/Operation.svelte";
	import PathTreeView from "./PathTreeView.svelte";
	import Settings from "./Settings.svelte";
	import FavoritesList from "./FavoritesList.svelte";
	import ApiTopDashboard from "./ApiTopDashboard.svelte";
	import QuickJumpDialog from "./QuickJumpDialog.svelte";
	import ThemeToggle from "$lib/components/app/ThemeToggle.svelte";
	import EncryptionKeyControl from "$lib/components/app/EncryptionKeyControl.svelte";
	import AuthControls from "$lib/components/app/AuthControls.svelte";
	import { createRestfulOperation } from "$lib/restful/RestfulOperation";
	import { CachedRestfulPlugin } from "$lib/restful/BuiltInPlugins";
	import {
		RuningMode,
		type ConfigLoaderComponentConfig,
		type RestfulComponentConfig,
	} from "$lib/restful/RestfulInterfaces";
	import { SvelteCacheStore } from "$lib/adapters/svelte/RestfulSvelteAdapter";
	import { PathTree } from "$lib/restful/PathTree";
	import { AUTO_EXECUTE_QUERY_KEY } from "$lib/restful/favorite";
	import { logMessages, logPanelOpen } from "$lib/stores/ui";
	import { PAGE } from "$lib/utils/utils";
	import { Button } from "$lib/components/ui/button";
	import { Badge } from "$lib/components/ui/badge";
	import { Separator } from "$lib/components/ui/separator";
	import {
		Sheet,
		SheetContent,
		SheetHeader,
		SheetTitle,
	} from "$lib/components/ui/sheet";
	import {
		Popover,
		PopoverContent,
		PopoverTrigger,
	} from "$lib/components/ui/popover";

	let {
		config,
		searchParams,
		document,
		drawerOpen = true,
	}: {
		config: RestfulComponentConfig;
		searchParams: URLSearchParams;
		document: OpenAPI.Document;
		drawerOpen?: boolean;
	} = $props();

	let desktopSidebarOpen = $state(true);
	let mobileDrawerOpen = $state(false);
	let quickJumpOpen = $state(false);
	let specInfoOpen = $state(false);

	$effect(() => {
		desktopSidebarOpen = drawerOpen;
	});

	let restApiPage = $derived(searchParams.get("*page"));
	let autoExecute = $derived(searchParams.get(AUTO_EXECUTE_QUERY_KEY) === "1");

	const cacheStore = $derived(
		new SvelteCacheStore(
			config.storage.responses,
			config.storage.parameterHistories,
		),
	);
	const plugins = $derived([
		new CachedRestfulPlugin(cacheStore),
		...config.additionalPlugins,
	]);

	const currentOperation = $derived.by(() => {
		const opSearchParam = new URLSearchParams(searchParams.toString());
		opSearchParam.delete("*page");
		opSearchParam.delete(AUTO_EXECUTE_QUERY_KEY);
		return createRestfulOperation(opSearchParam, document, plugins);
	});

	const operationRenderKey = $derived(
		`${currentOperation.method ?? ""}:${currentOperation.path ?? ""}:${JSON.stringify(currentOperation.parameters)}`,
	);

	const rootTree = $derived.by(() => {
		return new PathTree(document).pathTree;
	});

	const isConfigLoader = $derived(config.runningMode === RuningMode.LOAD_CONFIG);
	const loaderConfig = $derived(
		isConfigLoader ? (config as ConfigLoaderComponentConfig) : null,
	);
	const apiDisplayName = $derived(
		loaderConfig?.config.serverName ||
			document.info?.title ||
			config.documentLabel ||
			"RESTful UI",
	);
	const sourceDisplay = $derived(
		config.documentUrl || config.documentLabel || "Inline OpenAPI Spec",
	);

	onMount(() => {
		const onKeydown = (event: KeyboardEvent) => {
			if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
				event.preventDefault();
				quickJumpOpen = !quickJumpOpen;
			}
		};
		window.addEventListener("keydown", onKeydown);
		return () => {
			window.removeEventListener("keydown", onKeydown);
		};
	});

	function closeMobileDrawer() {
		mobileDrawerOpen = false;
	}

	function handleChangeSpec() {
		specInfoOpen = false;
		config.onChangeSpec?.();
	}
</script>

<div class="flex min-h-dvh flex-col bg-background text-foreground">
	<!-- Unified Minimal TopBar -->
	<header
		class="sticky top-0 z-30 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border bg-card/95 px-2.5 backdrop-blur supports-[backdrop-filter]:bg-card/80 sm:px-4"
		style="padding-top: env(safe-area-inset-top);"
	>
		<!-- Left: Menu + Spec Switcher -->
		<div class="flex min-w-0 items-center gap-1.5">
			<Button
				variant="ghost"
				size="icon-sm"
				class="lg:hidden h-9 w-9 shrink-0"
				onclick={() => (mobileDrawerOpen = true)}
				aria-label="Open navigation menu"
				data-testid="mobile-menu-button"
			>
				<Menu class="size-4" />
			</Button>

			<Button
				variant="ghost"
				size="icon-sm"
				class="hidden lg:inline-flex h-8 w-8 shrink-0"
				onclick={() => (desktopSidebarOpen = !desktopSidebarOpen)}
				aria-label={desktopSidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
				title={desktopSidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
			>
				{#if desktopSidebarOpen}
					<PanelLeftClose class="size-4 text-muted-foreground" />
				{:else}
					<PanelLeftOpen class="size-4 text-muted-foreground" />
				{/if}
			</Button>

			<Popover bind:open={specInfoOpen}>
				<PopoverTrigger>
					{#snippet child({ props })}
						<button
							type="button"
							{...props}
							class="inline-flex min-w-0 max-w-[11rem] sm:max-w-[18rem] items-center gap-1.5 rounded-md px-2 py-1 text-sm font-semibold text-foreground transition-colors hover:bg-accent cursor-pointer"
							data-testid="spec-info-trigger"
						>
							<span class="truncate">{apiDisplayName}</span>
							<ChevronDown class="size-3.5 shrink-0 text-muted-foreground" />
						</button>
					{/snippet}
				</PopoverTrigger>
				<PopoverContent align="start" class="w-80 p-3.5">
					<div class="flex flex-col gap-2.5 text-xs">
						<div class="flex items-center justify-between gap-2">
							<span class="font-semibold text-foreground">{apiDisplayName}</span>
							{#if document.info?.version}
								<Badge variant="outline" class="font-mono text-[10px]">
									{document.info.version}
								</Badge>
							{/if}
						</div>

						{#if loaderConfig}
							<div class="rounded-md bg-muted/60 px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground break-all">
								ID: {loaderConfig.configurationId}
							</div>
						{/if}

						<div class="flex flex-col gap-1">
							<span class="text-[11px] text-muted-foreground">Source</span>
							{#if config.documentUrl}
								<a
									href={config.documentUrl}
									target="_blank"
									rel="noopener noreferrer"
									class="inline-flex items-start gap-1 font-mono text-[11px] text-foreground underline underline-offset-2 break-all"
								>
									<span>{config.documentUrl}</span>
									<ExternalLink class="size-3 shrink-0 mt-0.5" />
								</a>
							{:else}
								<span class="font-mono text-[11px] text-foreground break-all">
									{sourceDisplay}
								</span>
							{/if}
						</div>

						{#if config.onChangeSpec}
							<Separator />
							<Button
								variant="outline"
								size="sm"
								onclick={handleChangeSpec}
								class="w-full justify-center"
								data-testid="change-spec-button"
							>
								<RefreshCw class="size-3.5" />
								<span>Switch / Clear Spec</span>
							</Button>
						{/if}
					</div>
				</PopoverContent>
			</Popover>
		</div>

		<!-- Center: Quick Jump -->
		<div class="hidden md:flex flex-1 justify-center max-w-md px-2">
			<button
				type="button"
				onclick={() => (quickJumpOpen = true)}
				class="flex h-8 w-full items-center justify-between gap-2 rounded-md border border-border bg-background/80 px-2.5 text-xs text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground cursor-pointer"
				data-testid="quick-jump-trigger"
			>
				<span class="inline-flex items-center gap-2 truncate">
					<Search class="size-3.5 shrink-0" />
					<span>Jump to favorite or endpoint...</span>
				</span>
				<kbd class="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px]">
					⌘K
				</kbd>
			</button>
		</div>

		<!-- Right: Search (mobile), Logs, Settings, Theme, Auth -->
		<div class="flex items-center gap-1">
			<Button
				variant="ghost"
				size="icon-sm"
				class="md:hidden h-9 w-9"
				onclick={() => (quickJumpOpen = true)}
				aria-label="Quick jump search"
			>
				<Search class="size-4" />
			</Button>

			<Button
				variant="ghost"
				size="sm"
				class="h-8 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
				onclick={() => logPanelOpen.update((v) => !v)}
				aria-label="Toggle request logs"
				data-testid="logs-toggle-button"
			>
				<Terminal class="size-4" />
				<span class="hidden sm:inline">Logs</span>
				{#if $logMessages.length > 0}
					<Badge variant="secondary" class="px-1.5 py-0 font-mono text-[10px]">
						{$logMessages.length}
					</Badge>
				{/if}
			</Button>

			<Button
				variant={restApiPage === PAGE.SETTING ? "secondary" : "ghost"}
				size="icon-sm"
				href={config.linkSupport.createLink({ page: PAGE.SETTING })}
				class="h-9 w-9 sm:h-8 sm:w-8"
				aria-label="Settings"
				title="Settings"
				data-testid="topbar-settings-link"
			>
				<SettingsIcon class="size-4" />
			</Button>

			<EncryptionKeyControl class="h-9 w-9 sm:h-8 sm:w-8" />
			<ThemeToggle class="h-9 w-9 sm:h-8 sm:w-8" />
			<AuthControls />
		</div>
	</header>

	<!-- Body: Desktop Sidebar + Main Content -->
	<div class="flex flex-1 min-h-0 min-w-0">
		{#if desktopSidebarOpen}
			<aside
				class="hidden lg:flex w-72 shrink-0 flex-col border-r border-border bg-card/50"
				aria-label="API Navigation"
			>
				<div class="sticky top-12 flex max-h-[calc(100dvh-3rem)] flex-col gap-3 overflow-y-auto p-3">
					<nav class="flex flex-col gap-0.5">
						<a
							href={config.linkSupport.createLink({ page: PAGE.TOP })}
							class="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium no-underline transition-colors {!restApiPage || restApiPage === PAGE.TOP ? 'bg-accent text-foreground' : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'}"
						>
							<Home class="size-3.5" />
							<span>API Overview</span>
						</a>
						<a
							href={config.linkSupport.createLink({ page: PAGE.SETTING })}
							class="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium no-underline transition-colors {restApiPage === PAGE.SETTING ? 'bg-accent text-foreground' : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'}"
						>
							<SettingsIcon class="size-3.5" />
							<span>Settings</span>
						</a>
					</nav>

					<FavoritesList {config} variant="sidebar" />

					<Separator />

					<div class="flex flex-col gap-1.5">
						<div class="px-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
							Endpoints
						</div>
						<PathTreeView {currentOperation} {rootTree} {config} />
					</div>
				</div>
			</aside>
		{/if}

		<!-- Mobile Navigation Drawer -->
		<Sheet bind:open={mobileDrawerOpen}>
			<SheetContent side="left" class="p-3.5 gap-3">
				<SheetHeader>
					<SheetTitle class="truncate text-sm">{apiDisplayName}</SheetTitle>
				</SheetHeader>

				<nav class="flex flex-col gap-1">
					<a
						href={config.linkSupport.createLink({ page: PAGE.TOP })}
						onclick={closeMobileDrawer}
						class="flex min-h-10 items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium no-underline transition-colors {!restApiPage || restApiPage === PAGE.TOP ? 'bg-accent text-foreground' : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'}"
					>
						<Home class="size-4" />
						<span>API Overview</span>
					</a>
					<a
						href={config.linkSupport.createLink({ page: PAGE.SETTING })}
						onclick={closeMobileDrawer}
						class="flex min-h-10 items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium no-underline transition-colors {restApiPage === PAGE.SETTING ? 'bg-accent text-foreground' : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'}"
					>
						<SettingsIcon class="size-4" />
						<span>Settings</span>
					</a>
				</nav>

				<FavoritesList {config} variant="sidebar" onNavigate={closeMobileDrawer} />

				<Separator />

				<div class="flex flex-col gap-2">
					<div class="px-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
						Endpoints
					</div>
					<PathTreeView
						{currentOperation}
						{rootTree}
						{config}
						onNavigate={closeMobileDrawer}
					/>
				</div>
			</SheetContent>
		</Sheet>

		<!-- Main Workspace -->
		<main class="flex-1 min-w-0 p-3 sm:p-5 lg:p-6">
			{#if restApiPage === PAGE.OPERATION}
				{#if currentOperation && currentOperation.exist()}
					{#key operationRenderKey}
						<Operation
							{currentOperation}
							{config}
							{cacheStore}
							{autoExecute}
						/>
					{/key}
				{:else}
					<div class="mx-auto max-w-lg rounded-lg border border-border bg-card p-6 text-center">
						<p class="text-sm font-medium text-foreground">Operation not found</p>
						<p class="mt-1 font-mono text-xs text-muted-foreground">
							{currentOperation.method?.toUpperCase()} {currentOperation.path}
						</p>
					</div>
				{/if}
			{:else if restApiPage === PAGE.SETTING}
				<div class="mx-auto max-w-4xl">
					<Settings {config} {document} />
				</div>
			{:else}
				<ApiTopDashboard {document} {config} />
			{/if}
		</main>
	</div>

	<QuickJumpDialog bind:open={quickJumpOpen} {document} {config} />
</div>
