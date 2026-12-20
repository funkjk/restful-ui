<script lang="ts">
	import { Eye, EyeOff, KeyRound, Trash2 } from "@lucide/svelte";
	import {
		cancelEncryptionKeyDialog,
		clearEncryptionKey,
		encryptionKey,
		encryptionKeyDialog,
		submitEncryptionKeyDialog,
	} from "$lib/stores/encryptionKey";
	import { notifyMessage } from "$lib/stores/ui";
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
	let showValue = $state(false);
	let localError = $state("");

	$effect(() => {
		if ($encryptionKeyDialog.open) {
			inputValue = $encryptionKey;
			showValue = false;
			localError = $encryptionKeyDialog.error;
		}
	});

	function handleSave() {
		if (!inputValue.trim()) {
			localError = "Encryption key cannot be empty";
			return;
		}
		localError = "";
		submitEncryptionKeyDialog(inputValue);
		notifyMessage.notify("Saved encryption key in browser localStorage");
	}

	function handleClear() {
		clearEncryptionKey();
		inputValue = "";
		localError = "";
		notifyMessage.notify("Cleared encryption key from this browser");
		cancelEncryptionKeyDialog();
	}

	function handleOpenChange(nextOpen: boolean) {
		if (!nextOpen) {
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
					Encryption Passphrase
				</label>
				<div class="flex items-center gap-1.5">
					<Input
						id="vault-encryption-key-input"
						type={showValue ? "text" : "password"}
						bind:value={inputValue}
						placeholder="Enter a passphrase to encrypt/decrypt secrets"
						class="font-mono text-xs"
						autocomplete="off"
						onkeydown={(e) => {
							if (e.key === "Enter") {
								e.preventDefault();
								handleSave();
							}
						}}
					/>
					<Button
						variant="ghost"
						size="icon-sm"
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
					Secrets marked as Persist are encrypted in your browser (AES-256-GCM) before saving. Use the same passphrase on another device to decrypt them.
				</p>
			</div>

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
						class="text-destructive hover:text-destructive"
						data-testid="clear-encryption-key-button"
					>
						<Trash2 class="size-3.5" />
						<span>Clear Key</span>
					</Button>
				{/if}
			</div>
			<div class="flex items-center gap-2">
				<Button variant="outline" size="sm" onclick={cancelEncryptionKeyDialog}>
					Cancel
				</Button>
				<Button
					size="sm"
					onclick={handleSave}
					disabled={!inputValue.trim()}
					data-testid="save-encryption-key-button"
				>
					Save Key
				</Button>
			</div>
		</DialogFooter>
	</DialogContent>
</Dialog>
