<script lang="ts">
	import type { SubmitFunction } from '$app/forms';

	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Button } from '@repo/svelte-components/button';
	import { untrack } from 'svelte';

	import * as m from '#lib/paraglide/messages.js';

	import type { PageProps } from './$types';

	type Result = Extract<
		NonNullable<NonNullable<PageProps['form']>['anafResult']>,
		{ kind: 'messages' }
	>;
	let {
		batchLimit,
		check,
		days,
		pending,
		result
	}: {
		batchLimit: number;
		check: SubmitFunction;
		days: number;
		pending: boolean;
		result: Result;
	} = $props();
	let selected = $state(
		untrack(() =>
			result.batch.flatMap((outcome) => (outcome.status === 'failed' ? [outcome.id] : []))
		)
	);
	let invalidSelection = $state(false);
	const account = resolve('/account');
	const download = resolve('/api/anaf/download');
	const preview = resolve('/invoices/import');
	let selectable = $derived(
		result.messages.filter((message) => message.canImport && !message.imported)
	);
	let selectedCount = $derived(selectable.filter(({ id }) => selected.includes(id)).length);
	const failureText = {
		archive_limit: m.invoice_archive_limit,
		document_expired: m.anaf_document_expired,
		forbidden: m.anaf_download_forbidden,
		import_storage: m.invoice_import_storage,
		invoice_not_listed: m.invoice_not_listed,
		rate_limit: m.anaf_rate_limit,
		response: m.anaf_download_error,
		token_rejected: m.anaf_token_rejected,
		unavailable: m.anaf_unavailable,
		unsupported_invoice: m.invoice_unsupported
	};
	const successText = { existing: m.invoice_existing, imported: m.invoice_imported };

	function submitBatch(args: Parameters<SubmitFunction>[0]) {
		invalidSelection = selectedCount < 1 || selectedCount > batchLimit;
		if (invalidSelection) {
			args.cancel();
			return;
		}
		return check(args);
	}
</script>

{#if result.batch.length}
	<section class="flex flex-col gap-2 text-sm" aria-labelledby="batch-results">
		<h2 class="font-medium" id="batch-results">{m.anaf_batch_results()}</h2>
		<ul class="flex flex-col gap-1">
			{#each result.batch as outcome (outcome.id)}
				<li>
					{m.anaf_batch_entry({ id: outcome.id })} · {outcome.status === 'failed'
						? failureText[outcome.reason]()
						: successText[outcome.status]()}
				</li>
			{/each}
		</ul>
		<Button href={resolve('/invoices')} variant="outline" size="sm" class="self-start">
			{m.invoices()}
		</Button>
	</section>
{/if}

{#if result.messages.length}
	<p role="status" class="text-sm">
		{m.anaf_message_count({ count: result.messages.length, cif: result.cif })}
	</p>
	{#if selectable.length}
		<form
			id="anaf-batch"
			method="post"
			action={`${account}?/importAnafBatch`}
			use:enhance={submitBatch}
			class="flex flex-wrap items-center gap-2"
		>
			<input type="hidden" name="environment" value={result.environment} />
			<input type="hidden" name="cif" value={result.cif} />
			<Button type="submit" size="sm" disabled={pending}>{m.anaf_batch_submit()}</Button>
			<p class="text-xs text-muted-foreground">
				{m.anaf_batch_selection({ count: selectedCount, limit: batchLimit })}
			</p>
		</form>
		{#if invalidSelection}<p role="status" class="text-sm">
				{m.anaf_batch_limit({ count: batchLimit })}
			</p>{/if}
	{/if}
	<ul class="divide-y rounded-md border">
		{#each result.messages as message (message.id)}
			<li class="flex flex-col gap-1 p-3 text-sm wrap-break-word">
				<div class="flex items-center gap-2">
					{#if message.canImport && !message.imported}
						<input
							type="checkbox"
							form="anaf-batch"
							name="ids"
							value={message.id}
							bind:group={selected}
							aria-label={m.anaf_batch_select({ id: message.id })}
							disabled={pending || (selectedCount >= batchLimit && !selected.includes(message.id))}
						/>
					{/if}
					<p class="font-medium">{message.tip || message.id}</p>
				</div>
				{#if message.imported}<p class="text-muted-foreground">{m.invoice_existing()}</p>{/if}
				{#if message.data_creare}<p class="text-muted-foreground">{message.data_creare}</p>{/if}
				{#if message.detalii}<p>{message.detalii}</p>{/if}
				<div class="mt-1 flex flex-wrap gap-2">
					{#if message.canImport && !message.imported}
						<form method="post" action={`${preview}?/preview`}>
							<input type="hidden" name="environment" value={result.environment} />
							<input type="hidden" name="cif" value={result.cif} />
							<Button type="submit" name="id" value={message.id} disabled={pending} size="sm">
								{m.invoice_preview()}
							</Button>
						</form>
					{/if}
					<form method="post" action={download}>
						<input type="hidden" name="environment" value={result.environment} />
						<Button
							type="submit"
							name="id"
							value={message.id}
							size="sm"
							variant="outline"
							disabled={pending}
						>
							{m.anaf_download()}
						</Button>
					</form>
				</div>
			</li>
		{/each}
	</ul>
{:else}
	<p role="status" class="text-sm">{m.anaf_empty({ days })}</p>
{/if}
