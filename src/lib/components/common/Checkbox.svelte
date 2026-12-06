<script lang="ts">
	import { Checkbox as UiCheckbox } from "$lib/components/ui/checkbox";

	let {
		checked = $bindable(false),
		label = "",
		disabled = false,
	}: {
		checked?: boolean;
		label?: string;
		disabled?: boolean;
	} = $props();
</script>

<UiCheckbox bind:checked {label} {disabled} />
