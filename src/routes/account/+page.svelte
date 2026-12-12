<script lang="ts">
	import { enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';

	import { authClient } from '#lib/auth/client.js';
	import { magicLinkAction } from '#lib/auth/constants.js';
	import Turnstile from '#lib/components/auth/Turnstile.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import * as m from '#lib/paraglide/messages.js';
	import { disablePushOnSignOut } from '#lib/push/browser.js';

	import type { PageProps } from './$types';

	import AnafConnection from './AnafConnection.svelte';
	import PushPreferences from './PushPreferences.svelte';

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
			if (data.user) {
				try {
					await disablePushOnSignOut();
				} catch {
					// The browser may already have removed the subscription.
				}
			}
			const result = await authClient.signOut();
			if (result.error) notice = m.auth_error();
			else await refreshAll();
		});
	}
</script>

<h1 class="mb-6 text-3xl font-semibold tracking-tight sm:text-4xl">{m.account()}</h1>
<div
	class={[
		'grid items-start gap-5',
		data.canManageUsers ? 'xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]' : 'max-w-xl'
	]}
>
	<div class="grid gap-5">
		<Card.Root>
			<Card.Header>
				{#if data.user}
					<Card.Title>{m.signed_in()}</Card.Title>
					<Card.Description class="wrap-anywhere">{data.user.email}</Card.Description>
				{:else}
					<Card.Title>{m.sign_in()}</Card.Title>
					<Card.Description>{m.sign_in_description()}</Card.Description>
				{/if}
			</Card.Header>
			<Card.Content class="grid gap-4">
				{#if data.user}
					{#if !data.canAccessApp}
						<div
							role="status"
							class="grid gap-1 rounded-lg bg-accent px-4 py-3 text-accent-foreground"
						>
							<p class="font-medium">{m.account_approval_pending()}</p>
							<p class="text-sm text-muted-foreground">{m.account_approval_description()}</p>
						</div>
					{/if}
					{#if data.canAccessApp && data.oauthQuery}
						<Button href={continuation}>{m.oauth_continue()}</Button>
					{/if}
					<div class="flex flex-wrap gap-3">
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
					<form class="grid gap-4" method="post" onsubmit={requestLink}>
						<div class="grid gap-2">
							<label class="text-sm font-medium" for="email">{m.email_address()}</label>
							<Input id="email" type="email" autocomplete="email" bind:value={email} required />
						</div>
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
					<div class="grid gap-2 border-t pt-4 sm:auto-cols-fr sm:grid-flow-col">
						<Button onclick={signInWithPasskey} disabled={pending} variant="outline">
							{m.use_passkey()}
						</Button>
						{#if data.google}
							<Button onclick={signInWithGoogle} disabled={pending} variant="outline">
								{m.use_google()}
							</Button>
						{/if}
					</div>
				{/if}
				{#if notice || data.linkError}
					<p role="status" class="text-sm">{notice || m.auth_error()}</p>
				{/if}
			</Card.Content>
		</Card.Root>
		{#if data.canAccessApp && !data.oauthQuery}
			<PushPreferences publicKey={data.pushKey} />
			<Card.Root>
				<Card.Header>
					<Card.Title>{m.invoice_email_title()}</Card.Title>
					<Card.Description>{m.invoice_email_description()}</Card.Description>
				</Card.Header>
				<Card.Content class="grid gap-3">
					<p class="text-sm text-muted-foreground">
						{data.emailNotifications ? m.invoice_email_active() : m.invoice_email_inactive()}
					</p>
					{#if form?.emailNotificationsSaved}
						<p role="status" class="text-sm text-primary">{m.invoice_email_saved()}</p>
					{:else if form?.emailNotificationsError}
						<p role="alert" class="text-sm text-destructive">{m.invoice_email_failed()}</p>
					{/if}
					<form method="post" action="?/emailNotifications" use:enhance>
						<input type="hidden" name="enabled" value={data.emailNotifications ? 'off' : 'on'} />
						<Button type="submit" variant={data.emailNotifications ? 'outline' : 'default'}>
							{data.emailNotifications ? m.invoice_email_disable() : m.invoice_email_enable()}
						</Button>
					</form>
				</Card.Content>
			</Card.Root>
		{/if}
	</div>
	{#if data.canManageUsers}
		<AnafConnection connection={data.anaf} result={form?.anafResult} />
	{/if}
</div>
