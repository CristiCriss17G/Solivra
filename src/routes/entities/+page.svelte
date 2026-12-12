<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Plus from '@lucide/svelte/icons/plus';
	import RotateCw from '@lucide/svelte/icons/rotate-cw';

	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import * as m from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';

	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let submitting = $state(false);
	let syncRunning = $derived(
		data.entities.some(
			(entity) =>
				entity.running || (entity.deletingAt !== null && Date.now() - entity.deletingAt < 25_000)
		)
	);
	const issues = {
		already_exists: m.entity_exists,
		archive_limit: m.invoice_archive_limit,
		busy: m.anaf_sync_busy,
		cancelled: m.anaf_cancelled,
		connection_required: m.entity_connection_required,
		document_expired: m.anaf_document_expired,
		failed: m.entity_add_failed,
		forbidden: m.anaf_forbidden,
		import_storage: m.invoice_import_storage,
		invalid_cif: m.anaf_invalid_cif,
		missing: m.anaf_sync_missing,
		not_found: m.entity_not_found,
		rate_limit: m.anaf_rate_limit,
		response: m.anaf_response_error,
		token_rejected: m.entity_connection_required,
		unavailable: m.anaf_unavailable,
		unsupported_invoice: m.invoice_unsupported
	};
	const format = $derived(
		new Intl.DateTimeFormat(getLocale(), {
			dateStyle: 'medium',
			timeStyle: 'short',
			timeZone: 'Europe/Bucharest'
		})
	);
	const status = $derived(form?.status ?? data.callback);
	const feedback = $derived(
		form?.issue ??
			(status === 'added' || status === 'started' || status === 'deleting' ? undefined : status)
	);

	function message(reason: string) {
		if (Object.hasOwn(issues, reason)) return issues[reason as keyof typeof issues]();
		return m.entity_sync_failed();
	}

	function submit({ cancel }: Parameters<SubmitFunction>[0]): ReturnType<SubmitFunction> {
		if (submitting) {
			cancel();
			return;
		}
		submitting = true;
		return async ({ result, update }) => {
			try {
				if (result.type === 'redirect') window.location.assign(result.location);
				else await update();
			} finally {
				submitting = false;
			}
		};
	}

	function watchSynchronization() {
		let refreshing = false;
		const interval = setInterval(async () => {
			if (refreshing || submitting) return;
			refreshing = true;
			try {
				await refreshAll();
			} catch {
				// The next poll can retry after a transient connection failure.
			} finally {
				refreshing = false;
			}
		}, 2500);
		return () => clearInterval(interval);
	}
</script>

<div class="grid gap-6" {@attach syncRunning ? watchSynchronization : undefined}>
	<h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">{m.entities()}</h1>
	{#if data.canManageUsers}
		<Card.Root>
			<Card.Header>
				<Card.Title>{m.entity_add()}</Card.Title>
				<Card.Description>{m.entity_add_description()}</Card.Description>
			</Card.Header>
			<Card.Content>
				{#if data.environment}
					<form method="post" action="?/add" use:enhance={submit} class="grid max-w-lg gap-2">
						<label for="entity-cif" class="font-medium">{m.anaf_cif()}</label>
						<div class="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
							<Input
								id="entity-cif"
								name="cif"
								maxlength={16}
								autocomplete="off"
								spellcheck={false}
								aria-invalid={form?.issue === 'invalid_cif'}
								required
							/>
							<Button type="submit" disabled={submitting}
								><Plus data-icon="inline-start" aria-hidden="true" />{m.entity_add_submit()}</Button
							>
						</div>
					</form>
				{:else}
					<p class="text-muted-foreground">{m.anaf_unconfigured()}</p>
				{/if}
			</Card.Content>
		</Card.Root>
	{/if}

	{#if feedback}<p role="alert" class="text-sm text-destructive">{message(feedback)}</p>
	{:else if status === 'added'}<p role="status" class="text-sm text-primary">{m.entity_added()}</p>
	{:else if status === 'deleting'}<p role="status" class="text-sm text-primary">
			{m.entity_delete_started()}
		</p>
	{:else if status === 'started'}<p role="status" class="text-sm text-primary">
			{m.entity_sync_started()}
		</p>{/if}

	{#if data.entities.length}
		<ul class="grid gap-4" aria-label={m.entities()}>
			{#each data.entities as entity (entity.id)}
				<li>
					<Card.Root>
						<Card.Header>
							<Card.Title class="wrap-anywhere">{entity.name}</Card.Title>
							<Card.Description
								>CUI {entity.cif}{#if entity.environment === 'test'}
									· {m.anaf_environment_test()}{/if}</Card.Description
							>
						</Card.Header>
						<Card.Content class="grid gap-1 wrap-anywhere">
							{#if entity.address}<p>{entity.address}</p>{/if}
							{#if entity.registrationNumber}<p class="text-muted-foreground">
									{entity.registrationNumber}
								</p>{/if}
							{#if entity.deletingAt !== null}<p role="status" class="text-primary">
									{m.entity_delete_pending()}
								</p>
							{:else if entity.running}<p role="status" class="text-primary">
									{m.entity_sync_running()}
								</p>
							{:else if entity.syncError}<p class="text-destructive">{message(entity.syncError)}</p>
							{:else if entity.inProgress}<p class="text-muted-foreground">
									{m.entity_sync_incomplete()}
								</p>
							{:else if entity.lastScannedAt}<p class="text-muted-foreground">
									{m.entity_last_scan({ date: format.format(entity.lastScannedAt) })}
								</p>{/if}
							{#if entity.pending}<p class="text-muted-foreground">
									{m.anaf_sync_pending({ count: entity.pending })}
								</p>{/if}
						</Card.Content>
						<Card.Footer class="flex-wrap gap-2 border-t">
							{#if entity.deletingAt === null}
								<Button href={resolve(`/invoices?entity=${entity.id}`)} variant="outline"
									>{m.home_open_invoices()}</Button
								>
								{#if data.canManageUsers && data.environment === entity.environment}
									<form method="post" action="?/sync" use:enhance={submit}>
										<input type="hidden" name="id" value={entity.id} />
										<Button type="submit" disabled={submitting || entity.running}>
											<RotateCw data-icon="inline-start" aria-hidden="true" />
											{entity.inProgress ? m.entity_continue_sync() : m.anaf_sync_run()}
										</Button>
									</form>
									{#if entity.ownsConnection && (entity.syncError === 'token_rejected' || entity.syncError === 'forbidden')}
										<Button href={resolve('/account')} variant="outline"
											>{m.anaf_reconnect()}</Button
										>
									{/if}
								{/if}
							{/if}
							{#if data.canManageUsers && !entity.running}
								<details class="w-full">
									<summary class="w-fit cursor-pointer py-2 text-sm font-medium text-destructive">
										{entity.deletingAt === null ? m.entity_delete() : m.entity_delete_retry()}
									</summary>
									<form
										method="post"
										action="?/remove"
										use:enhance={submit}
										class="grid justify-items-start gap-3 pt-1"
									>
										<p class="max-w-prose text-sm text-muted-foreground">
											{m.entity_delete_description({ name: entity.name })}
										</p>
										<input type="hidden" name="id" value={entity.id} />
										<Button type="submit" disabled={submitting} variant="destructive"
											>{m.entity_delete_confirm()}</Button
										>
									</form>
								</details>
							{/if}
						</Card.Footer>
					</Card.Root>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="text-sm text-muted-foreground">{m.entity_none()}</p>
	{/if}
</div>
