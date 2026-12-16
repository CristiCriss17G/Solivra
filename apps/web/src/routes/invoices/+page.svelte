<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { resolve } from '$app/paths';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ListFilter from '@lucide/svelte/icons/list-filter';
	import { Button } from '@repo/svelte-components/button';
	import * as Card from '@repo/svelte-components/card';
	import { Input } from '@repo/svelte-components/input';
	import { SvelteURLSearchParams } from 'svelte/reactivity';

	import { formatInvoiceDate } from '#lib/invoices/dates.js';
	import * as m from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';

	import type { PageProps } from './$types';

	import InvoiceParties from './InvoiceParties.svelte';

	let { data, form }: PageProps = $props();
	let selected = $state<string[]>([]);
	let submitting = $state(false);
	let confirmingRejection = $state(false);
	const selectedIds = $derived(new Set(selected));
	const selectedCount = $derived(
		data.invoices.filter((invoice) => selectedIds.has(invoice.id)).length
	);
	const allSelected = $derived(data.invoices.length > 0 && selectedCount === data.invoices.length);
	const months = $derived.by(() => {
		const format = new Intl.DateTimeFormat(getLocale(), { month: 'long', timeZone: 'UTC' });
		return Array.from({ length: 12 }, (_, month) => ({
			label: format.format(Date.UTC(2020, month)),
			value: String(month + 1).padStart(2, '0')
		}));
	});

	function submit({ cancel }: Parameters<SubmitFunction>[0]): ReturnType<SubmitFunction> {
		if (submitting) return cancel();
		submitting = true;
		return async ({ result, update }) => {
			try {
				await update();
				if (result.type === 'success') {
					selected = [];
					confirmingRejection = false;
				}
			} finally {
				submitting = false;
			}
		};
	}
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
	const archiveSuffix = $derived.by(() => {
		const search = new SvelteURLSearchParams(filters);
		search.set('view', 'archive');
		if (data.month) search.set('month', data.month);
		if (data.year) search.set('year', data.year);
		return `?${search}`;
	});
	const detailSuffix = $derived(data.view === 'archive' ? archiveSuffix : filterSuffix);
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
			variant={data.view === 'review' ? 'secondary' : 'ghost'}
		>
			{m.invoice_review()}
		</Button>
		<Button
			href={resolve('/invoices') + archiveSuffix}
			aria-current={data.view === 'archive' ? 'page' : undefined}
			variant={data.view === 'archive' ? 'secondary' : 'ghost'}
		>
			{m.invoice_archive()}
		</Button>
	</nav>
	<form
		method="get"
		action={resolve('/invoices')}
		class="grid max-w-3xl gap-3 sm:grid-cols-2 sm:items-end sm:gap-4"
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
		{#if data.view === 'archive'}
			<div class="grid min-w-0 gap-2">
				<label class="text-sm font-medium" for="invoice-month">{m.invoice_month()}</label>
				<div class="relative">
					<select id="invoice-month" name="month" class={selectClass} value={data.month ?? ''}>
						<option value="">{m.invoice_all_months()}</option>
						{#each months as month (month.value)}
							<option value={month.value}>{month.label}</option>
						{/each}
					</select>
					{@render chevron()}
				</div>
			</div>
			<div class="grid min-w-0 gap-2">
				<label class="text-sm font-medium" for="invoice-year">{m.invoice_year()}</label>
				<Input
					id="invoice-year"
					name="year"
					type="number"
					min={1000}
					max={9999}
					value={data.year}
					placeholder={m.invoice_all_years()}
				/>
			</div>
		{/if}
		<Button type="submit" class="sm:col-span-2 sm:justify-self-start">
			<ListFilter data-icon="inline-start" aria-hidden="true" />{m.invoice_filter()}
		</Button>
	</form>
	{#if data.status}<p role="status" class="text-sm">{feedback[data.status]()}</p>{/if}
	{#if form?.decision}
		<p role="status" class="text-sm">
			{form.decision === 'accepted'
				? m.invoice_bulk_accepted({ count: form.changed })
				: m.invoice_bulk_rejected({ count: form.changed })}
			{#if form.skipped}{m.invoice_bulk_skipped({ count: form.skipped })}{/if}
		</p>
	{:else if form?.invalidSelection}
		<p role="alert" class="text-sm text-destructive">{m.invoice_bulk_select_first()}</p>
	{/if}
	{#if data.invalidFilter}
		<p role="status" class="text-sm text-destructive">{m.invoice_company_invalid()}</p>
	{:else if data.invoices.length === 0}
		<Card.Root>
			<Card.Content>
				<p role="status" class="text-muted-foreground">
					{#if data.entityId || data.direction || data.month || data.year}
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
		{#if data.view === 'review'}
			<form
				id="invoice-bulk"
				method="post"
				action={`?/review${filters ? `&${filters}` : ''}`}
				use:enhance={submit}
				class="grid gap-3 rounded-xl border bg-card p-4 sm:flex sm:flex-wrap sm:items-center"
			>
				<label class="flex min-h-11 items-center gap-2 text-sm font-medium">
					<input
						type="checkbox"
						class="size-4 accent-primary"
						checked={allSelected}
						indeterminate={selectedCount > 0 && !allSelected}
						disabled={submitting}
						onchange={() => {
							selected = allSelected ? [] : data.invoices.map((invoice) => invoice.id);
							confirmingRejection = false;
						}}
					/>
					{m.invoice_bulk_select_all()}
				</label>
				<p class="text-sm text-muted-foreground" aria-live="polite">
					{m.invoice_bulk_selected({ count: selectedCount })}
				</p>
				<div class="flex flex-wrap gap-2 sm:ms-auto">
					<Button
						type="submit"
						name="decision"
						value="accepted"
						disabled={submitting || !selectedCount}
					>
						{m.invoice_bulk_accept()}
					</Button>
					<Button
						type="button"
						variant="outline"
						aria-expanded={confirmingRejection}
						disabled={submitting || !selectedCount}
						onclick={() => (confirmingRejection = !confirmingRejection)}
					>
						{m.invoice_bulk_reject()}
					</Button>
				</div>
				{#if confirmingRejection && selectedCount}
					<div class="flex w-full flex-wrap items-center justify-between gap-2 border-t pt-3">
						<p class="text-sm">{m.invoice_bulk_confirm({ count: selectedCount })}</p>
						<Button
							type="submit"
							variant="destructive"
							name="decision"
							value="rejected"
							disabled={submitting}
						>
							{m.invoice_reject_confirm()}
						</Button>
					</div>
				{/if}
			</form>
		{/if}
		<ul class="grid gap-4">
			{#each data.invoices as invoice (invoice.id)}
				<li>
					<Card.Root>
						<Card.Header>
							{#if data.view === 'review'}
								<label class="flex min-h-10 items-center gap-2 text-sm text-muted-foreground">
									<input
										type="checkbox"
										form="invoice-bulk"
										name="id"
										value={invoice.id}
										bind:group={selected}
										class="size-4 accent-primary"
									/>
									{m.invoice_bulk_select_invoice({ number: invoice.number })}
								</label>
							{/if}
							<Card.Title class="wrap-anywhere">
								{m.invoice_number({ number: invoice.number })}
							</Card.Title>
							<Card.Description class="tabular-nums">
								<strong class="font-medium text-primary">
									{invoice.direction === 'received' ? m.invoice_received() : m.invoice_sent()}
								</strong>
								·
								{invoice.issueDate} · CUI {invoice.cif}{#if invoice.environment === 'test'}
									· {m.anaf_environment_test()}{/if}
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
								<strong class="text-base font-semibold tabular-nums">
									{invoice.total}
									{invoice.currency}
								</strong>
							</p>
							<div class="flex flex-wrap gap-2">
								<Button href={resolve('/invoices/[id]', { id: invoice.id }) + detailSuffix}>
									{m.invoice_details()}
								</Button>
								<Button
									href={resolve('/api/anaf/invoices/[id]/archive', { id: invoice.id })}
									data-sveltekit-reload
									variant="outline"
								>
									{m.anaf_download()}
								</Button>
							</div>
						</Card.Footer>
					</Card.Root>
				</li>
			{/each}
		</ul>
	{/if}
</div>
