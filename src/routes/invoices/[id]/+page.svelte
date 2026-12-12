<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { resolve } from '$app/paths';
	import FileDownIcon from '@lucide/svelte/icons/file-down';

	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { formatInvoiceDate } from '#lib/invoices/dates.js';
	import { invoiceUnitLabel } from '#lib/invoices/units.js';
	import * as m from '#lib/paraglide/messages.js';

	import type { PageProps } from './$types';

	import InvoiceParties from '../InvoiceParties.svelte';

	let { data, form }: PageProps = $props();
	let invoice = $derived(data.invoice);
	let submitting = $state(false);
	const filters = $derived(data.filters ? `&${data.filters}` : '');

	function submit({ cancel }: Parameters<SubmitFunction>[0]): ReturnType<SubmitFunction> {
		if (submitting) {
			cancel();
			return;
		}
		submitting = true;
		return async ({ update }) => {
			try {
				await update();
			} finally {
				submitting = false;
			}
		};
	}
	const errors = {
		archive_limit: m.invoice_archive_limit,
		archive_missing: m.invoice_archive_missing,
		import_storage: m.invoice_import_storage,
		unsupported_invoice: m.invoice_unsupported
	};
</script>

<div class="flex flex-col gap-5">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h1 class="text-3xl font-semibold tracking-tight wrap-anywhere">
			{m.invoice_number({ number: invoice.number })}
		</h1>
		<Button href={data.returnUrl} variant="outline"
			>{data.view === 'archive' ? m.invoice_archive() : m.invoice_review()}</Button
		>
	</div>
	<Card.Root>
		<Card.Header>
			<Card.Title
				>{invoice.direction === 'received' ? m.invoice_received() : m.invoice_sent()}</Card.Title
			>
			<Card.Description
				>{invoice.issueDate} · CUI {invoice.cif} · {invoice.environment === 'prod'
					? m.anaf_environment_prod()
					: m.anaf_environment_test()}</Card.Description
			>
		</Card.Header>
		<Card.Content>
			<InvoiceParties
				customer={{ cif: invoice.customerCif, name: invoice.customerName }}
				supplier={{ cif: invoice.supplierCif, name: invoice.supplierName }}
			/>
		</Card.Content>
		<Card.Footer class="flex flex-wrap justify-between gap-2">
			<p class="text-sm font-medium">{m.invoice_total()} {invoice.total} {invoice.currency}</p>
			<div class="flex w-full flex-wrap gap-2 sm:w-auto">
				<Button
					href={resolve('/api/anaf/invoices/[id]/pdf', { id: invoice.id })}
					data-sveltekit-reload
					variant="outline"
					class="flex-1 sm:flex-none"
				>
					<FileDownIcon data-icon="inline-start" />
					{m.invoice_pdf_download()}
				</Button>
				<Button
					href={resolve('/api/anaf/invoices/[id]/archive', { id: invoice.id })}
					data-sveltekit-reload
					variant="outline"
					class="flex-1 sm:flex-none">{m.anaf_download()}</Button
				>
			</div>
		</Card.Footer>
	</Card.Root>

	{#if invoice.acceptedAt !== null}
		<p role={form?.accepted ? 'status' : undefined} class="text-sm font-medium text-primary">
			{m.invoice_accepted_on({ date: formatInvoiceDate(invoice.acceptedAt) })}
		</p>
	{:else if invoice.expiresAt !== null}
		<section
			class="grid gap-3 rounded-xl border bg-card p-4 sm:p-5"
			aria-label={m.invoice_review()}
		>
			<p class="text-sm font-medium">
				{m.invoice_expires({ date: formatInvoiceDate(invoice.expiresAt) })}
			</p>
			<div class="grid gap-2 sm:flex sm:flex-wrap sm:items-start">
				<form method="post" action={`?/accept${filters}`} use:enhance={submit}>
					<Button class="w-full sm:w-auto" type="submit" disabled={submitting}
						>{m.invoice_accept()}</Button
					>
				</form>
				<details class="min-w-0">
					<summary
						class={buttonVariants({
							variant: 'outline',
							class: 'w-full cursor-pointer list-none sm:w-auto [&::-webkit-details-marker]:hidden'
						})}
					>
						{m.invoice_reject()}
					</summary>
					<p class="mt-3 max-w-prose text-sm text-muted-foreground">
						{m.invoice_reject_confirmation()}
					</p>
					<form method="post" action={`?/reject${filters}`} use:enhance={submit} class="mt-3">
						<Button
							class="w-full sm:w-auto"
							type="submit"
							variant="destructive"
							disabled={submitting}>{m.invoice_reject_confirm()}</Button
						>
					</form>
				</details>
			</div>
		</section>
	{/if}
	<section class="flex flex-col gap-3" aria-labelledby="invoice-items">
		<h2 class="text-xl font-semibold" id="invoice-items">{m.invoice_items()}</h2>
		{#if form?.reason}<p role="status" class="text-sm">{errors[form.reason]()}</p>{/if}
		{#if form?.imported}<p role="status" class="text-sm">{m.invoice_items_imported()}</p>{/if}
		{#if invoice.itemCount === null}
			<form method="post" action={`?/importItems${filters}`} use:enhance={submit}>
				<Button type="submit" disabled={submitting}>{m.invoice_items_import()}</Button>
			</form>
		{:else if data.items.length === 0}
			<p class="text-sm text-muted-foreground">{m.invoice_items_empty()}</p>
		{:else}
			<ul class="divide-y rounded-xl border bg-card">
				{#each data.items as item (item.position)}
					<li class="grid gap-3 p-4 md:grid-cols-[minmax(0,1.3fr)_minmax(0,2fr)] md:gap-6">
						<div class="min-w-0 text-sm wrap-anywhere">
							<p class="font-medium">
								{item.lineId || item.position}. {item.name || item.description || '—'}
							</p>
							{#if item.description && item.name && item.description !== item.name}
								<p class="text-muted-foreground">{item.description}</p>
							{/if}
							{#if item.sellerCode}<p class="text-muted-foreground">
									{m.invoice_item_code({ code: item.sellerCode })}
								</p>{/if}
						</div>
						<dl
							class="grid min-w-0 grid-cols-2 gap-3 text-sm wrap-anywhere tabular-nums lg:grid-cols-4"
						>
							<div>
								<dt class="text-xs text-muted-foreground">{m.invoice_item_quantity()}</dt>
								<dd>
									{item.quantity ?? '—'}{#if item.unit}<p class="text-xs text-muted-foreground">
											{invoiceUnitLabel(item.unit)}
										</p>{/if}
								</dd>
							</div>
							<div>
								<dt class="text-xs text-muted-foreground">{m.invoice_item_price()}</dt>
								<dd>
									{#if item.unitPrice}{item.unitPrice}
										{invoice.currency}{#if item.priceBaseQuantity}
											/ {item.priceBaseQuantity}{/if}{:else}—{/if}
								</dd>
							</div>
							<div>
								<dt class="text-xs text-muted-foreground">{m.invoice_item_net()}</dt>
								<dd>{item.netAmount ? `${item.netAmount} ${invoice.currency}` : '—'}</dd>
							</div>
							<div>
								<dt class="text-xs text-muted-foreground">{m.invoice_item_vat()}</dt>
								<dd>{item.vatRate ? `${item.vatRate}%` : '—'}</dd>
							</div>
						</dl>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</div>
