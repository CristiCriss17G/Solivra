<script lang="ts">
	import type { SubmitFunction } from '$app/forms';

	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';

	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import * as m from '#lib/paraglide/messages.js';

	import type { PageProps } from './$types';

	import AnafMessageList from './AnafMessageList.svelte';

	let {
		connection,
		result
	}: {
		connection: PageProps['data']['anaf'];
		result?: NonNullable<PageProps['form']>['anafResult'];
	} = $props();
	let pending = $state(false);
	let canQuery = $derived(connection.status === 'connected' || connection.status === 'refreshable');
	const account = resolve('/account');
	const environmentText = { prod: m.anaf_environment_prod, test: m.anaf_environment_test };
	const statusText = {
		connected: m.anaf_connected,
		disconnected: m.anaf_disconnected,
		expired: m.anaf_expired,
		refreshable: m.anaf_refreshable,
		unconfigured: m.anaf_unconfigured
	};
	const callbackText = {
		cancelled: m.anaf_cancelled,
		failed: m.anaf_connection_failed,
		invalid: m.anaf_flow_invalid
	};
	const errorText = {
		document_expired: m.anaf_document_expired,
		entity_required: m.anaf_entity_required,
		forbidden: m.anaf_forbidden,
		invalid_batch: () => m.anaf_batch_limit({ count: connection.batchLimit }),
		invalid_cif: m.anaf_invalid_cif,
		rate_limit: m.anaf_rate_limit,
		relist: m.anaf_download_relist,
		response: m.anaf_response_error,
		token_rejected: m.anaf_token_rejected,
		unavailable: m.anaf_unavailable
	};
	const downloadErrorText = {
		...errorText,
		forbidden: m.anaf_download_forbidden,
		response: m.anaf_download_error
	};

	function check({ cancel }: Parameters<SubmitFunction>[0]): ReturnType<SubmitFunction> {
		if (pending) {
			cancel();
			return;
		}
		pending = true;
		return async ({ update }) => {
			try {
				await update({ navigate: false, refreshAll: true, reset: false });
			} finally {
				pending = false;
			}
		};
	}
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>{m.anaf_title()}</Card.Title>
		<Card.Description>{statusText[connection.status]()}</Card.Description>
	</Card.Header>
	{#if connection.status !== 'unconfigured'}
		<Card.Content class="flex flex-col gap-4">
			{#if connection.environment}
				<p class="text-sm font-medium">{environmentText[connection.environment]()}</p>
			{/if}
			{#if connection.callback && connection.callback !== 'connected' && !result}
				<p role="status" class="text-sm">{callbackText[connection.callback]()}</p>
			{/if}
			{#if connection.downloadError && !result}
				<p role="status" class="text-sm">{downloadErrorText[connection.downloadError]()}</p>
			{/if}
			<div class="flex flex-wrap gap-2">
				<form method="post" action={`${account}?/connectAnaf`}>
					<Button type="submit" variant={canQuery ? 'outline' : 'default'} disabled={pending}>
						{connection.status === 'disconnected' ? m.anaf_connect() : m.anaf_reconnect()}
					</Button>
				</form>
				{#if canQuery}
					<form method="post" action={`${account}?/testAnaf`} use:enhance={check}>
						<Button type="submit" disabled={pending} variant="outline">{m.anaf_test()}</Button>
					</form>
				{/if}
			</div>
			{#if canQuery}
				<form
					method="post"
					action={`${account}?/listAnaf`}
					use:enhance={check}
					class="grid gap-2 border-t pt-4"
				>
					<label for="anaf-cif" class="text-sm font-medium">{m.anaf_cif()}</label>
					<div class="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
						<Input
							id="anaf-cif"
							name="cif"
							autocomplete="off"
							spellcheck={false}
							maxlength={16}
							value={result?.kind === 'messages' ? result.cif : undefined}
							aria-invalid={result?.kind === 'error' && result.reason === 'invalid_cif'}
							aria-describedby="anaf-list-description"
							required
						/>
						<Button type="submit" disabled={pending}>{m.anaf_list()}</Button>
					</div>
					<p class="text-xs text-muted-foreground" id="anaf-list-description">
						{m.anaf_list_description({ days: connection.days })}
					</p>
				</form>
			{/if}
			{#if pending}
				<p role="status" class="text-sm">{m.anaf_loading()}</p>
			{/if}
			{#if result?.kind === 'messages'}
				{#key `${result.environment}/${result.cif}`}
					<AnafMessageList
						{result}
						{pending}
						{check}
						days={connection.days}
						batchLimit={connection.batchLimit}
					/>
				{/key}
			{:else if !pending && result?.kind === 'error'}
				<p role="status" class="text-sm">{errorText[result.reason]()}</p>
			{:else if !pending && result?.kind === 'reachable'}
				<p role="status" class="text-sm">{m.anaf_reachable()}</p>
			{/if}
		</Card.Content>
	{/if}
</Card.Root>
