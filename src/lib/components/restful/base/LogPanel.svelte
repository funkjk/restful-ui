<script lang="ts">
	import { LogMessage } from "$lib/restful/BuiltInPlugins";
	import dayjs from "dayjs";
	import { type Writable } from "svelte/store";
	import {
		Copy,
		Download,
		Lock,
		LockOpen,
		Terminal,
		Trash2,
		Check,
	} from "@lucide/svelte";
	import {
		Sheet,
		SheetContent,
		SheetHeader,
		SheetTitle,
	} from "$lib/components/ui/sheet";
	import { Button } from "$lib/components/ui/button";
	import { Badge } from "$lib/components/ui/badge";
	import { notifyMessage } from "$lib/stores/ui";

	let {
		logs,
		open = $bindable(false),
	}: {
		logs: Writable<LogMessage[]>;
		open?: boolean;
	} = $props();

	let consoleElement = $state<HTMLElement | null>(null);
	let keep = $state(false);
	let selectedIndex = $state(-1);
	let copied = $state(false);
	const LOG_MESSAGE_MAX_LENGTH = 240;

	$effect(() => {
		if (open && consoleElement && $logs && !keep) {
			queueMicrotask(() => {
				if (consoleElement) {
					consoleElement.scrollTo({
						top: consoleElement.scrollHeight,
						behavior: "smooth",
					});
				}
			});
		}
	});

	function formatLogMessage(message: string): string {
		if (message.length <= LOG_MESSAGE_MAX_LENGTH) {
			return message;
		}
		return message.slice(0, LOG_MESSAGE_MAX_LENGTH) + "...";
	}

	function save() {
		let downloadText = "";
		for (const log of $logs) {
			for (let idx = 0; idx < log.messages.length; idx++) {
				downloadText += idx === 0 ? log.date.toISOString() + "\t" : "\t";
				downloadText += log.messages[idx] + "\n";
			}
		}

		const link = document.createElement("a");
		link.download = `restfulapi_log_${dayjs().format("YYYYMMDD_HHmmss")}.tsv`;
		link.href = "data:text/tab-separated-values;charset=utf-8," + encodeURIComponent(downloadText);
		link.click();
	}

	async function copySelected() {
		if (selectedIndex < 0 || selectedIndex >= $logs.length) {
			return;
		}
		const text = $logs[selectedIndex].messages.join("\n");
		await navigator.clipboard.writeText(text);
		copied = true;
		notifyMessage.notify("Log entry copied");
		setTimeout(() => {
			copied = false;
		}, 1500);
	}

	function clearLogs() {
		logs.set([]);
		selectedIndex = -1;
	}
</script>

<Sheet bind:open>
	<SheetContent side="bottom" class="h-[65dvh] sm:h-[55dvh] p-0 flex flex-col gap-0">
		<div class="flex items-center justify-between gap-2 border-b border-border px-4 py-3 pr-12">
			<SheetHeader class="pr-0">
				<SheetTitle class="flex items-center gap-2 text-sm">
					<Terminal class="size-4 text-muted-foreground" />
					<span>Request Logs</span>
					<Badge variant="secondary" class="font-mono text-[11px]">{$logs.length}</Badge>
				</SheetTitle>
			</SheetHeader>
			<div class="flex items-center gap-1">
				<Button
					variant="ghost"
					size="icon-sm"
					onclick={() => (keep = !keep)}
					title={keep ? "Unlock auto-scroll" : "Lock scroll position"}
					aria-label={keep ? "Unlock auto-scroll" : "Lock scroll position"}
				>
					{#if keep}
						<Lock class="size-4 text-foreground" />
					{:else}
						<LockOpen class="size-4 text-muted-foreground" />
					{/if}
				</Button>
				<Button
					variant="ghost"
					size="icon-sm"
					disabled={selectedIndex < 0 || selectedIndex >= $logs.length}
					onclick={copySelected}
					title="Copy selected log"
					aria-label="Copy selected log"
				>
					{#if copied}
						<Check class="size-4 text-emerald-600" />
					{:else}
						<Copy class="size-4" />
					{/if}
				</Button>
				<Button
					variant="ghost"
					size="icon-sm"
					disabled={$logs.length === 0}
					onclick={save}
					title="Download logs as TSV"
					aria-label="Download logs as TSV"
				>
					<Download class="size-4" />
				</Button>
				<Button
					variant="ghost"
					size="icon-sm"
					disabled={$logs.length === 0}
					onclick={clearLogs}
					title="Clear logs"
					aria-label="Clear logs"
				>
					<Trash2 class="size-4" />
				</Button>
			</div>
		</div>

		<div
			class="flex-1 overflow-auto bg-background/60 font-mono text-xs"
			bind:this={consoleElement}
		>
			{#if $logs.length === 0}
				<div class="flex h-full items-center justify-center p-6 text-muted-foreground">
					No request logs yet. Execute an operation to inspect traffic.
				</div>
			{:else}
				<div class="divide-y divide-border/60">
					{#each $logs as log, logIndex (logIndex)}
						<button
							type="button"
							onclick={() => (selectedIndex = logIndex)}
							class="w-full text-left px-4 py-2 transition-colors hover:bg-muted/60 cursor-pointer flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-3 {logIndex === selectedIndex ? 'bg-accent' : ''}"
						>
							<span class="shrink-0 text-[11px] text-muted-foreground tabular-nums">
								{dayjs(log.date).format("HH:mm:ss.SSS")}
							</span>
							<div class="min-w-0 flex-1 space-y-0.5 break-all text-foreground">
								{#each log.messages as message, idx (idx)}
									<div>{formatLogMessage(message)}</div>
								{/each}
							</div>
						</button>
					{/each}
				</div>
			{/if}
		</div>
	</SheetContent>
</Sheet>
