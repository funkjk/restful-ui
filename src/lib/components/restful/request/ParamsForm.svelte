<script lang="ts">
	import { ArrowDownToLine } from "@lucide/svelte";
	import BodyEditor from "../../common/BodyEditor.svelte";
	import FormBodyEditor from "../request/FormBodyEditor.svelte";
	import ParameterHistoriesMenu from "./ParameterHistoriesMenu.svelte";
	import {
		RequestBodyType,
		resolvePrimarySchemaType,
		type RestfulOperation,
	} from "$lib/restful/RestfulOperation";
	import type { CacheBodyParameter } from "$lib/restful/BuiltInPlugins";
	import { notifyMessage } from "$lib/stores/ui";
	import { Button } from "$lib/components/ui/button";
	import { Input } from "$lib/components/ui/input";
	import { Select } from "$lib/components/ui/select";
	import { Checkbox } from "$lib/components/ui/checkbox";
	import { Badge } from "$lib/components/ui/badge";

	let {
		currentOperation,
		value = $bindable({} as any),
		histories = [],
		requestBodyType = $bindable<RequestBodyType | undefined>(undefined),
	}: {
		currentOperation: RestfulOperation;
		value?: any;
		histories?: CacheBodyParameter[];
		requestBodyType?: RequestBodyType;
	} = $props();

	const bodyParamName = $derived(currentOperation.getBodyValueName());
	const nonBodyParams = $derived(
		currentOperation.getParameters().filter((p) => p?.in !== "body"),
	);

	const requestBodyTypes = $derived(currentOperation.getBodyTypes());
	const requestBodyTypeInitialized = $derived(
		requestBodyType ?? requestBodyTypes[0],
	);

	$effect(() => {
		if (requestBodyType === undefined && requestBodyTypes.length > 0) {
			requestBodyType = requestBodyTypes[0];
		}
	});

	const bodyDefinition = $derived(
		requestBodyTypeInitialized
			? currentOperation.getBodyDefinition(requestBodyTypeInitialized)
			: null,
	);

	function selectHistory(bodyParameter: any) {
		if (!bodyParamName) return;
		value[bodyParamName] = bodyParameter;
	}

	const canCallGet = $derived(
		bodyParamName !== null &&
			currentOperation.getPathItem()?.get !== undefined,
	);

	async function callGet() {
		const getOperation = currentOperation.copy(currentOperation.path, "get");
		const response = await getOperation.execute(value);
		if (response.ok) {
			value[bodyParamName!] = JSON.stringify(response.responseBody, null, 2);
			notifyMessage.notify("Loaded current resource from GET");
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

	function getParameterType(param: any): string | undefined {
		return resolvePrimarySchemaType(param.type ?? param.schema?.type);
	}
</script>

<div class="flex flex-col gap-4">
	{#if nonBodyParams.length > 0}
		<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
			{#each nonBodyParams as param (`${param.in ?? ""}:${param.name}`)}
				{@const enumValues = getParameterEnum(param)}
				{@const paramType = getParameterType(param)}
				<div class="flex flex-col gap-1">
					<div class="flex items-center justify-between gap-2">
						<label
							for={`param-${param.name}`}
							class="text-xs font-medium text-foreground truncate"
						>
							{param.name}{#if param.required}<span class="ml-0.5 text-destructive">*</span>{/if}
						</label>
						<Badge variant="outline" class="px-1.5 py-0 font-mono text-[10px] text-muted-foreground">
							{param.in}
						</Badge>
					</div>

					{#if paramType === "boolean"}
						<div class="flex h-9 items-center">
							<Checkbox
								id={`param-${param.name}`}
								bind:checked={value[param.name]}
								label={param.name}
							/>
						</div>
					{:else if enumValues}
						<Select id={`param-${param.name}`} bind:value={value[param.name]}>
							<option value="">-- select --</option>
							{#each enumValues as e, idx (idx)}
								<option value={e}>{e}</option>
							{/each}
						</Select>
					{:else if paramType === "integer" || paramType === "number"}
						<Input
							id={`param-${param.name}`}
							type="number"
							bind:value={value[param.name]}
							placeholder={param.description || param.name}
						/>
					{:else}
						<Input
							id={`param-${param.name}`}
							bind:value={value[param.name]}
							placeholder={param.description || param.name}
						/>
					{/if}
				</div>
			{/each}
		</div>
	{/if}

	{#if bodyParamName}
		<div class="flex flex-col gap-2">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<div class="flex items-center gap-2">
					<span class="text-xs font-semibold text-foreground">Request Body</span>
					{#if requestBodyTypes.length === 1}
						<Badge variant="secondary" class="font-mono text-[10px]">
							{requestBodyTypes[0]}
						</Badge>
					{:else if requestBodyTypes.length > 1}
						<div class="w-44">
							<Select bind:value={requestBodyType} class="h-8 text-xs">
								{#each requestBodyTypes as type (type)}
									<option value={type}>{type}</option>
								{/each}
							</Select>
						</div>
					{/if}
				</div>

				<div class="flex flex-wrap items-center gap-1.5">
					{#if canCallGet}
						<Button
							variant="outline"
							size="sm"
							onclick={callGet}
							class="h-8 gap-1.5 text-xs call-get-button"
							data-testid="load-from-get-button"
						>
							<ArrowDownToLine class="size-3.5" />
							<span>Load from GET</span>
						</Button>
					{/if}
					<ParameterHistoriesMenu
						{histories}
						onselect={selectHistory}
						{currentOperation}
						{value}
					/>
				</div>
			</div>

			{#if requestBodyTypeInitialized === RequestBodyType.JSON}
				<BodyEditor bind:value={value[bodyParamName]} />
			{:else if requestBodyTypeInitialized === RequestBodyType.FORM_DATA && bodyDefinition}
				<FormBodyEditor
					definition={bodyDefinition}
					bind:value={value[bodyParamName]}
				/>
			{/if}
		</div>
	{/if}
</div>
