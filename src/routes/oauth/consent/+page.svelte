<script lang="ts">
	import { enhance } from '$app/forms';

	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as m from '#lib/paraglide/messages.js';

	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let pending = $state(false);
</script>

<h1 class="mb-6 text-3xl font-semibold tracking-tight">{m.oauth_consent_title()}</h1>
<Card.Root class="max-w-lg">
	<Card.Header>
		<Card.Title>{data.clientName}</Card.Title>
		<Card.Description>{m.oauth_consent_request()}</Card.Description>
	</Card.Header>
	<Card.Content>
		<ul class="list-disc space-y-2 pl-5 text-sm">
			{#each data.scopes as scope (scope)}
				{#if scope === 'account:read'}
					<li>{m.oauth_consent_read()}</li>
				{:else if scope === 'invoices:read'}
					<li>{m.oauth_consent_invoices()}</li>
				{:else if scope === 'offline_access'}
					<li>{m.oauth_consent_offline()}</li>
				{/if}
			{/each}
		</ul>
	</Card.Content>
	<Card.Footer>
		<form
			method="post"
			class="flex w-full flex-wrap gap-2"
			use:enhance={() => {
				pending = true;
				return async ({ update }) => {
					try {
						await update();
					} finally {
						pending = false;
					}
				};
			}}
		>
			<input name="oauthQuery" type="hidden" value={data.oauthQuery} />
			<Button name="decision" value="allow" type="submit" disabled={pending}>
				{m.oauth_consent_allow()}
			</Button>
			<Button name="decision" value="deny" type="submit" variant="outline" disabled={pending}>
				{m.oauth_consent_deny()}
			</Button>
			{#if form?.consentError}
				<p class="w-full text-sm text-destructive" role="alert">{m.oauth_consent_error()}</p>
			{/if}
		</form>
	</Card.Footer>
</Card.Root>
