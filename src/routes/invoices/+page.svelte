<script lang="ts">
	import { resolve } from '$app/paths';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ListFilter from '@lucide/svelte/icons/list-filter';
	import { SvelteURLSearchParams } from 'svelte/reactivity';

	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { formatInvoiceDate } from '#lib/invoices/dates.js';
	import * as m from '#lib/paraglide/messages.js';

	import type { PageProps } from './$types';

	import InvoiceParties from './InvoiceParties.svelte';

	let { data }: PageProps = $props();
	const feedback = {
		existing: m.invoice_existing,
		expired: m.invoice_expired,
		imported: m.invoice_imported,
		rejected: m.invoice_rejected
	};
	const selectClass =
		'h-11 w-full appearance-none rounded-md border border-input bg-card bg-none ps-3 pe-9 text-base outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 sm:h-10 sm:text-sm';
	const filters = $derived.by(() => {
		const search = new SvelteURLSearchParams();
		if (data.entityId) search.set('entity', data.entityId);
		if (data.direction) search.set('direction', data.direction);
		return search.toString();
	});
	const filterSuffix = $derived(filters ? `?${filters}` : '');
	const archiveSuffix = $derived(filters ? `?view=archive&${filters}` : '?view=archive');
</script>

{#snippet chevron()}
	<ChevronDown
		class="pointer-events-none absolute inset-e-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
		aria-hidden="true"
	/>
{/snippet}

<div class="flex flex-col gap-6">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">
			{data.view === 'archive' ? m.invoice_archive() : m.invoice_review()}
		</h1>
		<Button href={resolve('/entities')} variant="outline">{m.entities()}</Button>
	</div>
	<nav aria-label={m.invoices()} class="flex flex-wrap gap-2 md:hidden">
		<Button
			href={resolve('/invoices') + filterSuffix}
			aria-current={data.view === 'review' ? 'page' : undefined}
			variant={data.view === 'review' ? 'secondary' : 'ghost'}>{m.invoice_review()}</Button
		>
		<Button
			href={resolve('/invoices') + archiveSuffix}
			aria-current={data.view === 'archive' ? 'page' : undefined}
			variant={data.view === 'archive' ? 'secondary' : 'ghost'}>{m.invoice_archive()}</Button
		>
	</nav>
	<form
		method="get"
		action={resolve('/invoices')}
		class="grid max-w-3xl gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] sm:items-end sm:gap-4"
	>
		{#if data.view === 'archive'}<input type="hidden" name="view" value="archive" />{/if}
		<div class="grid min-w-0 gap-2">
			<label class="text-sm font-medium" for="invoice-company">{m.invoice_company()}</label>
			<div class="relative">
				<select id="invoice-company" name="entity" class={selectClass} value={data.entityId ?? ''}>
					<option value="">{m.invoice_company_all()}</option>
					{#each data.entities as entity (entity.id)}
						<option value={entity.id}>
							{entity.name} · CUI {entity.cif}{entity.environment === 'test'
								? ` · ${m.invoice_test_label()}`
								: ''}
						</option>
					{/each}
				</select>
				{@render chevron()}
			</div>
		</div>
		<div class="grid min-w-0 gap-2">
			<label class="text-sm font-medium" for="invoice-direction">{m.invoice_direction()}</label>
			<div class="relative">
				<select
					id="invoice-direction"
					name="direction"
					class={selectClass}
					value={data.direction ?? ''}
				>
					<option value="">{m.invoice_all()}</option>
					<option value="received">{m.invoices_received()}</option>
					<option value="sent">{m.invoices_sent()}</option>
				</select>
				{@render chevron()}
			</div>
		</div>
		<Button type="submit"
			><ListFilter data-icon="inline-start" aria-hidden="true" />{m.invoice_filter()}</Button
		>
	</form>
	{#if data.status}<p role="status" class="text-sm">{feedback[data.status]()}</p>{/if}
	{#if data.invalidFilter}
		<p role="status" class="text-sm text-destructive">{m.invoice_company_invalid()}</p>
	{:else if data.invoices.length === 0}
		<Card.Root>
			<Card.Content>
				<p role="status" class="text-muted-foreground">
					{#if data.entityId || data.direction}
						{m.invoice_none()}
					{:else if data.view === 'archive'}
						{m.invoice_archive_empty()}
					{:else}
						{m.invoice_review_empty()}
					{/if}
				</p>
			</Card.Content>
		</Card.Root>
	{:else}
		<ul class="grid gap-4">
			{#each data.invoices as invoice (invoice.id)}
				<li>
					<Card.Root>
						<Card.Header>
							<Card.Title class="wrap-anywhere"
								>{m.invoice_number({ number: invoice.number })}</Card.Title
							>
							<Card.Description class="tabular-nums">
								<strong class="font-medium text-primary"
									>{invoice.direction === 'received'
										? m.invoice_received()
										: m.invoice_sent()}</strong
								>
								·
								{invoice.issueDate} · CUI {invoice.cif} ·
								{invoice.environment === 'prod'
									? m.anaf_environment_prod()
									: m.anaf_environment_test()}
							</Card.Description>
							{#if invoice.expiresAt !== null}
								<p class="text-sm text-muted-foreground">
									{m.invoice_expires({ date: formatInvoiceDate(invoice.expiresAt) })}
								</p>
							{/if}
						</Card.Header>
						<Card.Content>
							<InvoiceParties
								customer={{ cif: invoice.customerCif, name: invoice.customerName }}
								supplier={{ cif: invoice.supplierCif, name: invoice.supplierName }}
							/>
						</Card.Content>
						<Card.Footer class="flex-wrap justify-between gap-3 border-t">
							<p class="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
								<span class="text-muted-foreground">{m.invoice_total()}</span>
								<strong class="text-base font-semibold tabular-nums"
									>{invoice.total} {invoice.currency}</strong
								>
							</p>
							<div class="flex flex-wrap gap-2">
								<Button href={resolve('/invoices/[id]', { id: invoice.id }) + filterSuffix}
									>{m.invoice_details()}</Button
								>
								<Button
									href={resolve('/api/anaf/invoices/[id]/archive', { id: invoice.id })}
									data-sveltekit-reload
									variant="outline">{m.anaf_download()}</Button
								>
							</div>
						</Card.Footer>
					</Card.Root>
				</li>
			{/each}
		</ul>
	{/if}
</div>
