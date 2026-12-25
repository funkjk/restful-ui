<script lang="ts">
	import { LogIn, LogOut } from "@lucide/svelte";
	import { isServerBuildMode } from "$lib/utils/build-mode";
	import {
		authState,
		buildLoginUrl,
		buildLogoutUrl,
		getUserDisplayName,
		getUserInitials,
	} from "$lib/stores/auth";
	import {
		DropdownMenu,
		DropdownMenuContent,
		DropdownMenuItem,
		DropdownMenuLabel,
		DropdownMenuSeparator,
		DropdownMenuTrigger,
	} from "$lib/components/ui/dropdown-menu";

	let avatarLoadFailed = $state(false);

	$effect(() => {
		void $authState.user?.picture;
		avatarLoadFailed = false;
	});

	function handleSignOut() {
		window.location.href = buildLogoutUrl();
	}
</script>

{#if isServerBuildMode() && $authState.initialized && $authState.authEnabled}
	<div class="flex items-center gap-1.5">
		{#if $authState.user}
			{@const user = $authState.user}
			<DropdownMenu>
				<DropdownMenuTrigger
					class="inline-flex size-7 items-center justify-center overflow-hidden rounded-full border border-border bg-muted text-[11px] font-medium text-foreground transition-colors hover:border-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
					aria-label="Account menu"
					data-testid="auth-user-menu-trigger"
				>
					{#if user.picture && !avatarLoadFailed}
						<img
							src={user.picture}
							alt={getUserDisplayName(user)}
							referrerpolicy="no-referrer"
							class="size-full object-cover"
							onerror={() => (avatarLoadFailed = true)}
						/>
					{:else}
						<span>{getUserInitials(user)}</span>
					{/if}
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" class="w-56">
					<DropdownMenuLabel class="flex flex-col gap-0.5 font-normal">
						<span class="truncate text-xs font-medium text-foreground">
							{getUserDisplayName(user)}
						</span>
						{#if user.email}
							<span class="truncate text-[11px] text-muted-foreground">
								{user.email}
							</span>
						{/if}
					</DropdownMenuLabel>
					<DropdownMenuSeparator />
					<DropdownMenuItem
						onSelect={handleSignOut}
						class="gap-2 text-xs cursor-pointer"
					>
						<LogOut class="size-3.5" />
						<span data-testid="auth-sign-out-button">Sign out</span>
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
		{:else}
			<a
				href={buildLoginUrl()}
				class="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
				data-testid="auth-sign-in-button"
			>
				<LogIn class="size-3.5" />
				<span>Sign in</span>
			</a>
		{/if}
	</div>
{/if}
