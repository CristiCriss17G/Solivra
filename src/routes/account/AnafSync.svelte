<script lang="ts">
	import type { SubmitFunction } from '$app/forms';

	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';

	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import * as m from '#lib/paraglide/messages.js';

	import type { PageProps } from './$types';

	let {
		connection,
		environment,
		result,
		watches
	}: {
		connection: PageProps['data']['anaf']['status'];
		environment: 'prod' | 'test';
		result?: NonNullable<PageProps['form']>['watchResult'];
		watches: PageProps['data']['watches'];
	} = $props();
	let pending = $state(false);
	let canQuery = $derived(connection === 'connected' || connection === 'refreshable');
	const account = resolve('/account');
	const errors = {
		archive_limit: m.invoice_archive_limit,
		document_expired: m.anaf_document_expired,
		forbidden: m.anaf_forbidden,
		import_storage: m.invoice_import_storage,
		invalid_cif: m.anaf_invalid_cif,
		invoice_not_listed: m.invoice_not_listed,
		rate_limit: m.anaf_rate_limit,
		response: m.anaf_response_error,
		sync_busy: m.anaf_sync_busy,
		sync_environment: m.anaf_sync_environment,
		sync_missing: m.anaf_sync_missing,
		token_rejected: m.anaf_token_rejected,
		unavailable: m.anaf_unavailable,
		unsupported_invoice: m.invoice_unsupported
	};

	function submit({ cancel }: Parameters<SubmitFunction>[0]): ReturnType<SubmitFunction> {
		if (pending) {
			cancel();
			return;
		}
		pending = true;
		return async ({ update }) => {
			try {
				await update({ navigate: false, refreshAll: true });
			} finally {
				pending = false;
			}
		};
	}
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>{m.anaf_sync_title()}</Card.Title>
		{#if !canQuery}<Card.Description>{m.anaf_sync_connect()}</Card.Description>{/if}
	</Card.Header>
	<Card.Content class="flex flex-col gap-4">
		{#if canQuery}
			<form
				method="post"
				action={`${account}?/watchAnafCif`}
				use:enhance={submit}
				class="flex flex-col gap-2"
			>
				<input type="hidden" name="environment" value={environment} />
				<label for="watch-cif" class="text-sm font-medium">{m.anaf_sync_cif()}</label>
				<div class="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
					<Input
						id="watch-cif"
						name="cif"
						maxlength={16}
						autocomplete="off"
						spellcheck={false}
						required
					/>
					<Button type="submit" disabled={pending}>{m.anaf_sync_follow()}</Button>
				</div>
			</form>
		{/if}
		{#if pending}
			<p role="status" class="text-sm">{m.anaf_loading()}</p>
		{:else if result?.kind === 'error'}
			<p role="status" class="text-sm">{errors[result.reason]()}</p>
		{:else if result?.kind === 'watched'}
			<p role="status" class="text-sm">
				{result.created
					? m.anaf_sync_followed({ cif: result.cif })
					: m.anaf_sync_already_followed({ cif: result.cif })}
			</p>
		{:else if result?.kind === 'removed'}
			<p role="status" class="text-sm">{m.anaf_sync_unfollowed()}</p>
		{:else if result?.kind === 'synchronized'}
			{@const imported = result.outcomes.filter(({ status }) => status === 'imported').length}
			{@const failed = result.outcomes.filter((outcome) => outcome.status === 'failed')}
			<div class="flex flex-col gap-2 text-sm">
				<p role="status">
					{m.anaf_sync_summary({
						cif: result.cif,
						failed: failed.length,
						imported,
						pending: result.pending
					})}
				</p>
				{#if failed.length}
					<ul class="grid gap-1">
						{#each failed as outcome (outcome.id)}
							<li>{m.anaf_batch_entry({ id: outcome.id })} · {errors[outcome.reason]()}</li>
						{/each}
					</ul>
				{/if}
			</div>
		{/if}
		{#if watches.length}
			<ul class="divide-y border-t">
				{#each watches as watch (watch.id)}
					<li class="flex flex-col gap-2 py-4 last:pb-0">
						<p class="text-sm font-semibold">CUI {watch.cif}</p>
						{#if watch.pending}<p class="text-xs text-muted-foreground">
								{m.anaf_sync_pending({ count: watch.pending })}
							</p>{/if}
						{#if watch.scanPage}<p class="text-xs text-muted-foreground">
								{m.anaf_sync_more()}
							</p>{/if}
						<div class="flex flex-wrap gap-2">
							{#if canQuery}
								<form method="post" action={`${account}?/syncAnafCif`} use:enhance={submit}>
									<input type="hidden" name="environment" value={environment} />
									<input type="hidden" name="id" value={watch.id} />
									<Button
										type="submit"
										size="sm"
										disabled={pending}
										aria-label={m.anaf_sync_run_for({ cif: watch.cif })}>{m.anaf_sync_run()}</Button
									>
								</form>
							{/if}
							<form method="post" action={`${account}?/unwatchAnafCif`} use:enhance={submit}>
								<input type="hidden" name="environment" value={environment} />
								<input type="hidden" name="id" value={watch.id} />
								<Button
									type="submit"
									size="sm"
									variant="outline"
									disabled={pending}
									aria-label={m.anaf_sync_unfollow_for({ cif: watch.cif })}
									>{m.anaf_sync_unfollow()}</Button
								>
							</form>
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</Card.Content>
</Card.Root>
