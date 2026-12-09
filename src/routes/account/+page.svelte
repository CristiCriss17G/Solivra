<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';

	import { authClient } from '#lib/auth/client.js';
	import { magicLinkAction } from '#lib/auth/constants.js';
	import Turnstile from '#lib/components/auth/Turnstile.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import * as m from '#lib/paraglide/messages.js';

	import type { PageProps } from './$types';

	import AnafConnection from './AnafConnection.svelte';
	import AnafSync from './AnafSync.svelte';

	let { data, form }: PageProps = $props();
	let email = $state('');
	let token = $state('');
	let widget = $state<ReturnType<typeof Turnstile>>();
	let pending = $state(false);
	let notice = $state('');
	const account = resolve('/account');
	const continuation = $derived(
		data.oauthQuery ? resolve(`/oauth/continue?${data.oauthQuery}`) : account
	);

	async function addPasskey() {
		await run(async () => {
			const result = await authClient.passkey.addPasskey();
			notice = result.error ? m.auth_error() : m.passkey_added();
		});
	}

	async function requestLink(event: SubmitEvent) {
		event.preventDefault();
		await run(async () => {
			try {
				const result = await authClient.signIn.magicLink(
					{
						callbackURL: continuation,
						email,
						errorCallbackURL: account
					},
					data.siteKey ? { headers: { 'x-captcha-response': token } } : undefined
				);
				notice = result.error ? m.auth_error() : m.check_email();
			} finally {
				widget?.reset();
			}
		});
	}

	async function run(operation: () => Promise<void>) {
		pending = true;
		notice = '';
		try {
			await operation();
		} catch {
			notice = m.auth_error();
		} finally {
			pending = false;
		}
	}

	function showTurnstileError() {
		notice = m.turnstile_error();
	}

	async function signInWithGoogle() {
		await run(async () => {
			const result = await authClient.signIn.social({
				callbackURL: continuation,
				provider: 'google'
			});
			if (result.error) notice = m.auth_error();
		});
	}

	async function signInWithPasskey() {
		await run(async () => {
			const result = await authClient.signIn.passkey();
			if (result.error) notice = m.auth_error();
			else if (data.oauthQuery) window.location.assign(continuation);
			else await refreshAll();
		});
	}

	async function signOut() {
		await run(async () => {
			const result = await authClient.signOut();
			if (result.error) notice = m.auth_error();
			else await refreshAll();
		});
	}
</script>

<h1 class="mb-6 text-3xl font-semibold tracking-tight">{m.account()}</h1>
<Card.Root class="max-w-lg">
	<Card.Header>
		{#if data.user}
			<Card.Title>{m.signed_in()}</Card.Title>
			<Card.Description>{data.user.email}</Card.Description>
		{:else}
			<Card.Title>{m.sign_in()}</Card.Title>
			<Card.Description>{m.sign_in_description()}</Card.Description>
		{/if}
	</Card.Header>
	<Card.Content class="grid gap-4">
		{#if data.user}
			{#if !data.canAccessApp}
				<div role="status" class="grid gap-1">
					<p class="font-medium">{m.account_approval_pending()}</p>
					<p class="text-sm text-muted-foreground">{m.account_approval_description()}</p>
				</div>
			{/if}
			{#if data.canAccessApp && data.oauthQuery}
				<Button href={continuation}>{m.oauth_continue()}</Button>
			{/if}
			<div class="flex flex-wrap gap-2">
				{#if data.canAccessApp}
					<Button onclick={addPasskey} disabled={pending}>{m.add_passkey()}</Button>
				{:else}
					<Button onclick={() => run(() => refreshAll())} disabled={pending}>
						{m.account_check_approval()}
					</Button>
				{/if}
				<Button onclick={signOut} disabled={pending} variant="outline">
					{m.sign_out()}
				</Button>
			</div>
		{:else}
			<form class="grid gap-3" method="post" onsubmit={requestLink}>
				<label class="text-sm font-medium" for="email">
					{m.email_address()}
				</label>
				<Input id="email" type="email" autocomplete="email" bind:value={email} required />
				{#if data.siteKey}
					<Turnstile
						bind:this={widget}
						bind:token
						siteKey={data.siteKey}
						action={magicLinkAction}
						onError={showTurnstileError}
					/>
				{/if}
				<Button type="submit" disabled={pending || Boolean(data.siteKey && !token)}>
					{m.send_link()}
				</Button>
			</form>
			<Button onclick={signInWithPasskey} disabled={pending} variant="outline">
				{m.use_passkey()}
			</Button>
			{#if data.google}
				<Button onclick={signInWithGoogle} disabled={pending} variant="outline">
					{m.use_google()}
				</Button>
			{/if}
		{/if}
		{#if notice || data.linkError}
			<p role="status" class="text-sm">{notice || m.auth_error()}</p>
		{/if}
	</Card.Content>
</Card.Root>
{#if data.canManageUsers}
	<AnafConnection connection={data.anaf} result={form?.anafResult} />
	{#if data.anaf.environment}
		<AnafSync
			connection={data.anaf.status}
			environment={data.anaf.environment}
			watches={data.watches}
			result={form?.watchResult}
		/>
	{/if}
{/if}
