<script lang="ts">
	import { Eye, EyeOff, KeyRound, Loader2, Trash2 } from "@lucide/svelte";
	import {
		cancelEncryptionKeyDialog,
		clearEncryptionKey,
		encryptionKey,
		encryptionKeyDialog,
		submitEncryptionKeyDialog,
	} from "$lib/stores/encryptionKey";
	import { authState } from "$lib/stores/auth";
	import { notifyMessage } from "$lib/stores/ui";
	import { isServerBuildMode } from "$lib/utils/build-mode";
	import { withAppBase } from "$lib/utils/app-base";
	import {
		rotateSavedConfigsEncryptionKey,
		type KeyRotationProgress,
	} from "$lib/restful/crypto/keyRotation";
	import {
		Dialog,
		DialogContent,
		DialogDescription,
		DialogFooter,
		DialogHeader,
		DialogTitle,
	} from "$lib/components/ui/dialog";
	import { Button } from "$lib/components/ui/button";
	import { Input } from "$lib/components/ui/input";
	import { Badge } from "$lib/components/ui/badge";

	let inputValue = $state("");
	let confirmValue = $state("");
	let showValue = $state(false);
	let localError = $state("");
	let isRotating = $state(false);
	let progressMessage = $state("");
	let wasOpen = false;

	const isChangingExistingKey = $derived(
		Boolean($encryptionKey) &&
			inputValue.trim().length > 0 &&
			inputValue !== $encryptionKey,
	);

	const canRotateServerConfigs = $derived(
		isServerBuildMode() && (!$authState.authEnabled || Boolean($authState.user)),
	);

	const confirmMismatch = $derived(
		isChangingExistingKey &&
			confirmValue.length > 0 &&
			confirmValue !== inputValue,
	);

	const canSubmit = $derived(
		!isRotating &&
			inputValue.trim().length > 0 &&
			(!isChangingExistingKey || confirmValue === inputValue),
	);

	$effect(() => {
		const isOpen = $encryptionKeyDialog.open;
		if (isOpen && !wasOpen) {
			inputValue = $encryptionKey;
			confirmValue = "";
			showValue = false;
			localError = $encryptionKeyDialog.error;
			isRotating = false;
			progressMessage = "";
		}
		wasOpen = isOpen;
	});

	function formatProgress(progress: KeyRotationProgress): string {
		switch (progress.phase) {
			case "fetching":
				return "Checking saved configurations...";
			case "reencrypting":
				return `Re-encrypting ${progress.current} / ${progress.total}${progress.serverName ? ` (${progress.serverName})` : ""}...`;
			case "saving":
				return `Saving ${progress.current} / ${progress.total}${progress.serverName ? ` (${progress.serverName})` : ""}...`;
			case "rolling_back":
				return `Rolling back ${progress.current} / ${progress.total}${progress.serverName ? ` (${progress.serverName})` : ""}...`;
		}
	}

	function pluralizeConfigs(count: number): string {
		return count === 1 ? "1 configuration" : `${count} configurations`;
	}

	async function handleSave() {
		if (isRotating) {
			return;
		}
		if (!inputValue.trim()) {
			localError = "Encryption key cannot be empty";
			return;
		}

		const previousKey = $encryptionKey;
		const nextKey = inputValue;

		if (previousKey && nextKey !== previousKey && confirmValue !== nextKey) {
			localError = "New encryption passphrases do not match";
			return;
		}

		localError = "";

		if (!previousKey || nextKey === previousKey || !canRotateServerConfigs) {
			submitEncryptionKeyDialog(nextKey);
			notifyMessage.notify("Saved encryption key in browser localStorage");
			return;
		}

		isRotating = true;
		progressMessage = "Checking saved configurations...";
		try {
			const result = await rotateSavedConfigsEncryptionKey({
				oldPassphrase: previousKey,
				newPassphrase: nextKey,
				configsEndpoint: withAppBase("/api/configs"),
				onProgress: (progress) => {
					progressMessage = formatProgress(progress);
				},
			});

			if (result.status === "rotated") {
				submitEncryptionKeyDialog(nextKey);
				const skippedSuffix =
					result.skipped.length > 0
						? ` (${result.skipped.length} skipped)`
						: "";
				notifyMessage.notify(
					`Rotated encryption key and re-encrypted ${pluralizeConfigs(result.rotatedCount)}${skippedSuffix}`,
				);
				return;
			}

			if (result.status === "local_only") {
				submitEncryptionKeyDialog(nextKey);
				const matchedCount = result.skipped.filter((s) => s.matchesNewKey).length;
				if (matchedCount > 0) {
					notifyMessage.notify(
						`Updated encryption key in browser (matched ${pluralizeConfigs(matchedCount)})`,
					);
				} else if (result.skipped.length > 0) {
					notifyMessage.notify(
						`Updated encryption key in browser (${pluralizeConfigs(result.skipped.length)} use a different key)`,
					);
				} else {
					notifyMessage.notify("Saved encryption key in browser localStorage");
				}
				return;
			}

			if (result.status === "rolled_back") {
				const failed = result.failedSaves[0];
				localError = `Failed to save "${failed?.serverName ?? "configuration"}" (${failed?.reason ?? "unknown error"}). Changes were rolled back and your existing encryption key was kept.`;
				return;
			}

			const failedList = result.failedSaves
				.map((f) => `${f.serverName} (${f.reason})`)
				.join(", ");
			const updatedList = result.leftRotatedNames.join(", ");
			localError = `Key rotation stopped due to a save error and rollback did not fully complete. Saved with new key: ${updatedList || "none"}. Failed: ${failedList}.`;
		} catch (error) {
			localError =
				error instanceof Error
					? error.message
					: "Failed to rotate encryption key";
		} finally {
			isRotating = false;
			progressMessage = "";
		}
	}

	function handleClear() {
		if (isRotating) {
			return;
		}
		clearEncryptionKey();
		inputValue = "";
		confirmValue = "";
		localError = "";
		notifyMessage.notify("Cleared encryption key from this browser");
		cancelEncryptionKeyDialog();
	}

	function handleOpenChange(nextOpen: boolean) {
		if (!nextOpen && !isRotating) {
			cancelEncryptionKeyDialog();
		}
	}
</script>

<Dialog open={$encryptionKeyDialog.open} onOpenChange={handleOpenChange}>
	<DialogContent class="max-w-md">
		<DialogHeader>
			<div class="flex items-center justify-between gap-2 pr-6">
				<DialogTitle class="flex items-center gap-2">
					<KeyRound class="size-4 text-muted-foreground" />
					<span>{$encryptionKeyDialog.title}</span>
				</DialogTitle>
				<Badge variant={$encryptionKey ? "default" : "secondary"} class="text-[10px]">
					{$encryptionKey ? "Key Set" : "Not Set"}
				</Badge>
			</div>
			<DialogDescription>
				{$encryptionKeyDialog.description}
			</DialogDescription>
		</DialogHeader>

		<div class="flex flex-col gap-3" data-testid="encryption-key-dialog">
			<div class="flex flex-col gap-1.5">
				<label for="vault-encryption-key-input" class="text-xs font-medium text-foreground">
					{isChangingExistingKey ? "New Encryption Passphrase" : "Encryption Passphrase"}
				</label>
				<div class="flex items-center gap-1.5">
					<Input
						id="vault-encryption-key-input"
						type={showValue ? "text" : "password"}
						bind:value={inputValue}
						placeholder="Enter a passphrase to encrypt/decrypt secrets"
						class="font-mono text-xs"
						autocomplete="off"
						disabled={isRotating}
						onkeydown={(e) => {
							if (e.key === "Enter") {
								e.preventDefault();
								if (canSubmit) {
									void handleSave();
								}
							}
						}}
					/>
					<Button
						variant="ghost"
						size="icon-sm"
						disabled={isRotating}
						onclick={() => (showValue = !showValue)}
						aria-label={showValue ? "Hide encryption key" : "Show encryption key"}
					>
						{#if showValue}
							<EyeOff class="size-4" />
						{:else}
							<Eye class="size-4" />
						{/if}
					</Button>
				</div>
				<p class="m-0 text-[11px] text-muted-foreground">
					{#if $encryptionKey && canRotateServerConfigs}
						Changing your passphrase will automatically re-encrypt saved configurations encrypted with the current key.
					{:else}
						Secrets marked as Persist are encrypted in your browser (AES-256-GCM) before saving. Use the same passphrase on another device to decrypt them.
					{/if}
				</p>
			</div>

			{#if isChangingExistingKey}
				<div class="flex flex-col gap-1.5">
					<label for="vault-encryption-key-confirm" class="text-xs font-medium text-foreground">
						Confirm New Passphrase
					</label>
					<Input
						id="vault-encryption-key-confirm"
						type={showValue ? "text" : "password"}
						bind:value={confirmValue}
						placeholder="Re-enter the new passphrase"
						class="font-mono text-xs"
						autocomplete="off"
						disabled={isRotating}
						data-testid="confirm-encryption-key-input"
						onkeydown={(e) => {
							if (e.key === "Enter") {
								e.preventDefault();
								if (canSubmit) {
									void handleSave();
								}
							}
						}}
					/>
					{#if confirmMismatch}
						<p class="m-0 text-[11px] text-destructive">
							Passphrases do not match.
						</p>
					{/if}
				</div>
			{/if}

			{#if isRotating && progressMessage}
				<div
					class="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground"
					role="status"
					aria-live="polite"
					data-testid="encryption-key-rotation-progress"
				>
					<Loader2 class="size-3.5 shrink-0 animate-spin" />
					<span class="truncate">{progressMessage}</span>
				</div>
			{/if}

			{#if localError}
				<p class="m-0 text-xs text-destructive" role="alert">{localError}</p>
			{/if}
		</div>

		<DialogFooter class="flex-wrap justify-between gap-2">
			<div>
				{#if $encryptionKey}
					<Button
						variant="outline"
						size="sm"
						onclick={handleClear}
						disabled={isRotating}
						class="text-destructive hover:text-destructive"
						data-testid="clear-encryption-key-button"
					>
						<Trash2 class="size-3.5" />
						<span>Clear Key</span>
					</Button>
				{/if}
			</div>
			<div class="flex items-center gap-2">
				<Button
					variant="outline"
					size="sm"
					disabled={isRotating}
					onclick={cancelEncryptionKeyDialog}
				>
					Cancel
				</Button>
				<Button
					size="sm"
					onclick={() => void handleSave()}
					disabled={!canSubmit}
					data-testid="save-encryption-key-button"
				>
					{#if isRotating}
						<Loader2 class="size-3.5 animate-spin" />
						<span>Rotating...</span>
					{:else if isChangingExistingKey && canRotateServerConfigs}
						<span>Rotate &amp; Save Key</span>
					{:else}
						<span>Save Key</span>
					{/if}
				</Button>
			</div>
		</DialogFooter>
	</DialogContent>
</Dialog>
