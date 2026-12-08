<script lang="ts">
	import { UserButton, SignedIn, SignedOut, SignInButton } from "svelte-clerk";
	import { isServerBuildMode } from "$lib/utils/build-mode";
</script>

{#if isServerBuildMode()}
	<div class="flex items-center gap-1.5">
		<SignedIn>
			<UserButton />
		</SignedIn>
		<SignedOut>
			<SignInButton mode="modal" />
		</SignedOut>
	</div>
{/if}
