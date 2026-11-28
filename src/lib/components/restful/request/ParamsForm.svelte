<script lang="ts">
	import LayoutGrid, { Cell } from "@smui/layout-grid";
	import Textfield from "@smui/textfield";
	import HelperText from "@smui/textfield/helper-text";
	import Checkbox from "@smui/checkbox";
	import FormField from "@smui/form-field";
	import BodyEditor from "../../common/BodyEditor.svelte";
	import FormBodyEditor from "../request/FormBodyEditor.svelte";
	import ParameterHistoriesMenu from "./ParameterHistoriesMenu.svelte";
	import Button, { Icon, Label } from "@smui/button";
	import Select, { Option } from "@smui/select";
	import { RequestBodyType, type RestfulOperation } from "$lib/restful/RestfulOperation";
	import type { CacheBodyParameter } from "$lib/restful/BuiltInPlugins";
	import { notifyMessage } from "$lib/stores/ui";

	let {
		currentOperation,
		value = $bindable({} as any),
		histories = [],
		requestBodyType = $bindable<RequestBodyType | undefined>(undefined)
	}: {
		currentOperation: RestfulOperation;
		value?: any;
		histories?: CacheBodyParameter[];
		requestBodyType?: RequestBodyType;
	} = $props();

	let bodyParamName = $derived(currentOperation.getBodyValueName());
	let operation = $derived(currentOperation.getOperation());

	let params = $derived((operation.parameters as any[]) || []);

	const requestBodyTypes = $derived(currentOperation.getBodyTypes());
	let requestBodyTypeInitialized = $derived(requestBodyType ?? requestBodyTypes[0]);
	$effect(() => {
		if (requestBodyType === undefined) {
			requestBodyType = requestBodyTypes[0];
		}
	});
	let bodyDefinition = $derived(currentOperation.getBodyDefinition(requestBodyTypeInitialized));
	function selectHistory(bodyParameter: any) {
		value[bodyParamName!] = bodyParameter;
	}

	let canCallGet = $derived(
		bodyParamName !== null &&
		currentOperation.getPathItem()?.get !== undefined
	);

	async function callGet() {
		let getOperation = currentOperation.copy(currentOperation.path, "get");
		const response = await getOperation.execute(value);
		if (response.ok) {
			value[bodyParamName!] = JSON.stringify(response.responseBody);
		} else {
			notifyMessage.notify("Failed to get. " + response.status);
		}
	}

	function getParameterEnum(param: any): string[] | undefined {
		return (
			param.enum ??
			param.items?.enum ??
			param.schema?.enum ??
			param.schema?.items?.enum
		);
	}
</script>

<h3>parameters</h3>

<div>
	<LayoutGrid>
		{#if params}
			{#each params as param (param.name)}
				{@const enumValues = getParameterEnum(param)}
				<Cell span={3}>
					{#if param.in == "body"}
						<!-- skip to render inside grid -->
					{:else if param.type == "boolean"}
						<FormField>
							<Checkbox bind:checked={value[param.name]} />
							<span slot="label"
								>{param.name +
									(param.required ? "*" : "")}</span
							>
						</FormField>
					{:else if param.type == "integer"}
						<Textfield
							bind:value={value[param.name]}
							label={param.name + (param.required ? "*" : "")}
							type="number"
						>
							<HelperText slot="helper"
								>"used in "{param.in}</HelperText
							>
						</Textfield>
					{:else if enumValues}
						<Select
							label={param.name + (param.required ? "*" : "")}
							bind:value={value[param.name]}
						>
							{#each enumValues as e, index (index)}
								<Option value={e}>{e}</Option>
							{/each}
						</Select>
					{:else}
						<Textfield
							bind:value={value[param.name]}
							label={param.name + (param.required ? "*" : "")}
						>
							<HelperText slot="helper"
								>"used in "{param.in}</HelperText
							>
						</Textfield>
					{/if}
				</Cell>
			{/each}
		{:else}
			none
		{/if}
	</LayoutGrid>
	{#if bodyParamName}
		<div class="body-param-header">
			{#if requestBodyTypes.length === 1}
				{requestBodyTypes[0]}
			{:else}
				<Select bind:value={requestBodyType}>
					{#each requestBodyTypes as type (type)}
						<Option value={type}>{type}</Option>
					{/each}
				</Select>
			{/if}
			{#if canCallGet}
				<Button onclick={callGet} class="call-get-button"
					><Icon class="material-icons">arrow_circle_down</Icon><Label
						>call get</Label
					></Button
				>
			{/if}
			<ParameterHistoriesMenu
				{histories}
				onselect={selectHistory}
				{currentOperation}
				{value}
			></ParameterHistoriesMenu>
		</div>
		<!-- render body outside grid -->
		{#if requestBodyTypeInitialized === RequestBodyType.JSON}
			<BodyEditor bind:value={value[bodyParamName]} />
		{:else if requestBodyTypeInitialized === RequestBodyType.FORM_DATA && bodyDefinition}
			<FormBodyEditor definition={bodyDefinition} bind:value={value[bodyParamName]}/>
		{/if}
	{/if}
</div>

<style>
	.body-param-header {
		display: flex;
		justify-content: flex-end;
	}
</style>
