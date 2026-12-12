<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';

	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { formatInvoiceDate } from '#lib/invoices/dates.js';
	import * as m from '#lib/paraglide/messages.js';

	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let pending = $state(false);
	const invitationFeedback = {
		delivery_failed: m.invite_failed,
		existing: m.invite_existing,
		invalid: m.invite_invalid,
		recent: m.invite_recent,
		sent: m.invite_sent
	};

	function submitChange({ cancel }: Parameters<SubmitFunction>[0]): ReturnType<SubmitFunction> {
		if (pending) {
			cancel();
			return;
		}
		pending = true;
		return async ({ update }) => {
			try {
				await update();
			} finally {
				pending = false;
			}
		};
	}
</script>

<div class="grid gap-6">
	<div class="grid gap-2">
		<h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">{m.users()}</h1>
		<p class="max-w-prose text-sm text-muted-foreground">{m.users_description()}</p>
	</div>
	{#if form?.failed}
		<p role="alert" class="text-sm text-destructive">{m.users_change_failed()}</p>
	{:else if form?.updated}
		<p role="status" class="text-sm text-primary">{m.users_change_saved()}</p>
	{/if}

	<Card.Root>
		<Card.Header>
			<Card.Title>{m.invite_title()}</Card.Title>
			<Card.Description>{m.invite_description()}</Card.Description>
		</Card.Header>
		<Card.Content class="grid gap-4">
			<form
				action="?/invite"
				method="post"
				use:enhance={submitChange}
				class="grid max-w-lg gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
			>
				<div class="grid gap-2">
					<label class="text-sm font-medium" for="invite-email">{m.email_address()}</label>
					<Input id="invite-email" name="email" type="email" maxlength={254} required />
				</div>
				<Button type="submit" disabled={pending}>{m.invite_submit()}</Button>
			</form>
			{#if form?.invite}
				<p
					role={form.invite === 'sent' ? 'status' : 'alert'}
					class={['text-sm', form.invite === 'sent' ? 'text-primary' : 'text-destructive']}
				>
					{invitationFeedback[form.invite]()}
				</p>
			{/if}
			{#if data.invitations.length}
				<div class="grid gap-2 border-t pt-4">
					<h2 class="text-sm font-medium">{m.invite_pending()}</h2>
					<ul class="grid gap-2">
						{#each data.invitations as invitation (invitation.email)}
							<li class="grid gap-1 text-sm sm:flex sm:items-baseline sm:justify-between">
								<span class="wrap-anywhere">{invitation.email}</span>
								<span class="text-muted-foreground"
									>{m.invite_expires({ date: formatInvoiceDate(invitation.expiresAt) })}</span
								>
							</li>
						{/each}
					</ul>
				</div>
			{/if}
		</Card.Content>
	</Card.Root>

	<Card.Root class="py-0">
		<ul class="divide-y" aria-label={m.users()}>
			{#each data.accounts as account (account.id)}
				<li
					class="flex flex-col gap-4 px-5 py-5 sm:px-6 lg:flex-row lg:items-center lg:justify-between"
				>
					<div class="min-w-0 wrap-break-word">
						<p class="text-base font-semibold">{account.name || account.email}</p>
						{#if account.name && account.name !== account.email}
							<p class="text-sm text-muted-foreground">{account.email}</p>
						{/if}
						<p
							class="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm text-muted-foreground"
						>
							<span>{account.admin ? m.users_role_admin() : m.users_role_user()}</span>
							<span aria-hidden="true">·</span>
							<span class={['font-medium', account.approved && 'text-primary']}>
								{account.approved ? m.users_approved() : m.account_approval_pending()}
							</span>
						</p>
					</div>
					{#if !account.current}
						<form
							method="POST"
							action="?/change"
							use:enhance={submitChange}
							class="flex shrink-0 flex-wrap gap-2"
						>
							<input type="hidden" name="userId" value={account.id} />
							{#if account.approved}
								<Button
									disabled={pending}
									type="submit"
									variant="outline"
									name="change"
									value={account.admin ? 'demote' : 'promote'}
								>
									{account.admin ? m.users_demote() : m.users_promote()}
								</Button>
								<Button
									disabled={pending}
									type="submit"
									variant="outline"
									name="change"
									value="revoke"
								>
									{m.users_revoke()}
								</Button>
							{:else}
								<Button disabled={pending} type="submit" name="change" value="approve">
									{m.users_approve()}
								</Button>
							{/if}
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	</Card.Root>
</div>
