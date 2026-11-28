<script lang="ts">
    import type { RequestBodyDefinition } from "$lib/restful/RestfulOperation";
    import LayoutGrid, { Cell } from "@smui/layout-grid";
    import Select, { Option } from "@smui/select";
    import Textfield from "@smui/textfield";
    import Tooltip, { Wrapper } from "@smui/tooltip";

    let {
		value = $bindable(""),
		definition
	}: {
		value?: string;
		definition: RequestBodyDefinition;
	} = $props();

    let properties = $derived(definition.properties);
    let required = $derived(definition.required ?? []);

    function initFormValue() {
        const val = {} as Record<string, any>;
        const valueObject = fromFormUrlEncoded(value);
        for (const name in definition.properties) {
            const def = definition.properties[name]
            val[name] = valueObject[name] ?? def.default ?? "";
        }
        return val;
    }
    let formValue = $state(initFormValue());
    $effect(() => {
        value = toFormUrlEncoded(formValue);
    });
    export function toFormUrlEncoded(object: Record<string, any>) {
        return Object.entries(object)
            .map(
                ([key, value]) =>
                    `${encodeURIComponent(key)}=${encodeURIComponent(value)}`,
            )
            .join("&");
    }
    export function fromFormUrlEncoded(value: string): Record<string, any> {
        const result = {} as Record<string, any>;
        if (!value || value.trim() === "{}") {
            return result;
        }
        const pairs = value.split("&");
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
</script>

<div>
    <LayoutGrid>
        {#each Object.entries(properties) as [name, property] (name)}
            <Cell span={3}>
                <Wrapper>
                    {#if property.enum}
                        <Select
                            bind:value={formValue[name]}
                            label={name + (required.includes(name) ? "*" : "")}
                        >
                            {#each property.enum as enumValue (enumValue)}
                                <Option value={enumValue}>{enumValue}</Option>
                            {/each}
                        </Select>
                    {:else}
                        <Textfield
                            bind:value={formValue[name]}
                            label={name + (required.includes(name) ? "*" : "")}
                        ></Textfield>
                    {/if}
                    {#if property.description}
                        <Tooltip>
                            {property.description}
                        </Tooltip>
                    {/if}
                </Wrapper>
            </Cell>
        {/each}
    </LayoutGrid>
</div>
