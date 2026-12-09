<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';

	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as m from '#lib/paraglide/messages.js';

	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let pending = $state(false);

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
						<form method="POST" use:enhance={submitChange} class="flex shrink-0 flex-wrap gap-2">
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
