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
		result
	}: {
		connection: PageProps['data']['anaf'];
		result?: NonNullable<PageProps['form']>['anafResult'];
	} = $props();
	let pending = $state(false);
	const account = resolve('/account');
	const statusText = {
		connected: m.anaf_connected,
		disconnected: m.anaf_disconnected,
		expired: m.anaf_expired,
		unconfigured: m.anaf_unconfigured
	};
	const callbackText = {
		cancelled: m.anaf_cancelled,
		failed: m.anaf_connection_failed,
		invalid: m.anaf_flow_invalid
	};
	const errorText = {
		forbidden: m.anaf_forbidden,
		invalid_cif: m.anaf_invalid_cif,
		rate_limit: m.anaf_rate_limit,
		response: m.anaf_response_error,
		token_rejected: m.anaf_token_rejected,
		unavailable: m.anaf_unavailable
	};

	function check({ cancel }: Parameters<SubmitFunction>[0]): ReturnType<SubmitFunction> {
		if (pending) {
			cancel();
			return;
		}
		pending = true;
		return async ({ update }) => {
			try {
				await update({ reset: false });
			} finally {
				pending = false;
			}
		};
	}
</script>

<Card.Root class="mt-4 max-w-lg">
	<Card.Header>
		<Card.Title>{m.anaf_title()}</Card.Title>
		<Card.Description>{statusText[connection.status]()}</Card.Description>
	</Card.Header>
	{#if connection.status !== 'unconfigured'}
		<Card.Content class="flex flex-col gap-4">
			{#if connection.callback && connection.callback !== 'connected' && !result}
				<p role="status" class="text-sm">{callbackText[connection.callback]()}</p>
			{/if}
			<div class="flex flex-wrap gap-2">
				<form method="post" action={`${account}?/connectAnaf`}>
					<Button
						type="submit"
						variant={connection.status === 'connected' ? 'outline' : 'default'}
						disabled={pending}
					>
						{connection.status === 'disconnected' ? m.anaf_connect() : m.anaf_reconnect()}
					</Button>
				</form>
				{#if connection.status === 'connected'}
					<form method="post" action={`${account}?/testAnaf`} use:enhance={check}>
						<Button type="submit" disabled={pending} variant="outline">{m.anaf_test()}</Button>
					</form>
				{/if}
			</div>
			{#if connection.status === 'connected'}
				<form
					method="post"
					action={`${account}?/listAnaf`}
					use:enhance={check}
					class="flex flex-col gap-2"
				>
					<label for="anaf-cif" class="text-sm font-medium">{m.anaf_cif()}</label>
					<div class="flex flex-wrap gap-2">
						<Input
							id="anaf-cif"
							name="cif"
							autocomplete="off"
							maxlength={16}
							class="w-auto flex-1"
							value={result?.kind === 'messages' ? result.cif : undefined}
							aria-invalid={result?.kind === 'error' && result.reason === 'invalid_cif'}
							aria-describedby="anaf-list-description"
							required
						/>
						<Button type="submit" disabled={pending}>{m.anaf_list()}</Button>
					</div>
					<p class="text-xs text-muted-foreground" id="anaf-list-description">
						{m.anaf_list_description()}
					</p>
				</form>
			{/if}
			{#if pending}
				<p role="status" class="text-sm">{m.anaf_loading()}</p>
			{:else if result?.kind === 'error'}
				<p role="status" class="text-sm">{errorText[result.reason]()}</p>
			{:else if result?.kind === 'reachable'}
				<p role="status" class="text-sm">{m.anaf_reachable()}</p>
			{:else if result?.kind === 'messages'}
				{#if result.messages.length}
					<p role="status" class="text-sm">
						{m.anaf_message_count({ count: result.messages.length })}
					</p>
					<ul class="divide-y rounded-md border">
						{#each result.messages as message (message.id)}
							<li class="flex flex-col gap-1 p-3 text-sm break-words">
								<p class="font-medium">{message.tip || message.id}</p>
								{#if message.data_creare}<p class="text-muted-foreground">
										{message.data_creare}
									</p>{/if}
								{#if message.detalii}<p>{message.detalii}</p>{/if}
							</li>
						{/each}
					</ul>
				{:else}
					<p role="status" class="text-sm">{m.anaf_empty()}</p>
				{/if}
			{/if}
		</Card.Content>
	{/if}
</Card.Root>
