<script lang="ts">
	import type { RequestBodyDefinition } from "$lib/restful/RestfulOperation";
	import { Input } from "$lib/components/ui/input";
	import { Select } from "$lib/components/ui/select";

	let {
		value = $bindable(""),
		definition,
	}: {
		value?: string;
		definition: RequestBodyDefinition;
	} = $props();

	const properties = $derived(definition.properties);
	const required = $derived(definition.required ?? []);

	export function toFormUrlEncoded(object: Record<string, any>) {
		return Object.entries(object)
			.map(
				([key, val]) =>
					`${encodeURIComponent(key)}=${encodeURIComponent(val ?? "")}`,
			)
			.join("&");
	}

	export function fromFormUrlEncoded(raw: string): Record<string, any> {
		const result: Record<string, any> = {};
		if (!raw || raw.trim() === "{}") {
			return result;
		}
		const pairs = raw.split("&");
		for (const pair of pairs) {
			if (!pair) continue;
			const eqIdx = pair.indexOf("=");
			if (eqIdx === -1) {
				result[decodeURIComponent(pair)] = "";
			} else {
				const k = decodeURIComponent(pair.slice(0, eqIdx));
				const v = decodeURIComponent(pair.slice(eqIdx + 1));
				result[k] = v;
			}
		}
		return result;
	}

	function initFormValue() {
		const val: Record<string, any> = {};
		const valueObject = fromFormUrlEncoded(value);
		for (const name in properties) {
			const def = properties[name];
			val[name] = valueObject[name] ?? def.default ?? "";
		}
		return val;
	}

	let formValue = $state<Record<string, any>>(initFormValue());

	$effect(() => {
		value = toFormUrlEncoded(formValue);
	});
</script>

<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
	{#each Object.entries(properties) as [name, property] (name)}
		{@const isRequired = required.includes(name)}
		<div class="flex flex-col gap-1">
			<label for={`form-body-${name}`} class="text-xs font-medium text-foreground">
				{name}{#if isRequired}<span class="ml-0.5 text-destructive">*</span>{/if}
			</label>
			{#if property.enum}
				<Select id={`form-body-${name}`} bind:value={formValue[name]}>
					{#each property.enum as enumValue (enumValue)}
						<option value={enumValue}>{enumValue}</option>
					{/each}
				</Select>
			{:else}
				<Input id={`form-body-${name}`} bind:value={formValue[name]} />
			{/if}
			{#if property.description}
				<p class="m-0 text-[11px] text-muted-foreground">{property.description}</p>
			{/if}
		</div>
	{/each}
</div>
