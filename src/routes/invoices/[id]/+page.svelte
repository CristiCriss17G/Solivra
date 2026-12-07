<script lang="ts">
	import { resolve } from '$app/paths';

	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { invoiceUnitLabel } from '#lib/invoices/units.js';
	import * as m from '#lib/paraglide/messages.js';

	import type { PageProps } from './$types';

	import InvoiceParties from '../InvoiceParties.svelte';

	let { data, form }: PageProps = $props();
	let invoice = $derived(data.invoice);
	const errors = {
		archive_limit: m.invoice_archive_limit,
		archive_missing: m.invoice_archive_missing,
		import_storage: m.invoice_import_storage,
		unsupported_invoice: m.invoice_unsupported
	};
</script>

<div class="flex flex-col gap-5">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h1 class="text-3xl font-semibold tracking-tight">
			{m.invoice_number({ number: invoice.number })}
		</h1>
		<Button href={resolve('/invoices')} variant="outline">{m.invoices()}</Button>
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
			<Button
				href={resolve('/api/anaf/invoices/[id]/archive', { id: invoice.id })}
				data-sveltekit-reload
				variant="outline"
				size="sm">{m.anaf_download()}</Button
			>
		</Card.Footer>
	</Card.Root>
	<section class="flex flex-col gap-3" aria-labelledby="invoice-items">
		<h2 class="text-xl font-semibold" id="invoice-items">{m.invoice_items()}</h2>
		{#if form?.reason}<p role="status" class="text-sm">{errors[form.reason]()}</p>{/if}
		{#if form?.imported}<p role="status" class="text-sm">{m.invoice_items_imported()}</p>{/if}
		{#if invoice.itemCount === null}
			<form method="post" action="?/importItems">
				<Button type="submit">{m.invoice_items_import()}</Button>
			</form>
		{:else if data.items.length === 0}
			<p class="text-sm text-muted-foreground">{m.invoice_items_empty()}</p>
		{:else}
			<div class="overflow-x-auto rounded-md border">
				<table class="w-full text-start text-sm">
					<thead class="border-b bg-muted/40">
						<tr>
							<th scope="col" class="p-3 text-start">{m.invoice_item_name()}</th>
							<th scope="col" class="p-3 text-end">{m.invoice_item_quantity()}</th>
							<th scope="col" class="p-3 text-end">{m.invoice_item_price()}</th>
							<th scope="col" class="p-3 text-end">{m.invoice_item_net()}</th>
							<th scope="col" class="p-3 text-end">{m.invoice_item_vat()}</th>
						</tr>
					</thead>
					<tbody class="divide-y">
						{#each data.items as item (item.position)}
							<tr>
								<td class="min-w-40 p-3">
									<p class="font-medium">
										{item.lineId || item.position}. {item.name || item.description || '—'}
									</p>
									{#if item.description && item.name && item.description !== item.name}<p
											class="text-muted-foreground"
										>
											{item.description}
										</p>{/if}
									{#if item.sellerCode}<p class="text-muted-foreground">
											{m.invoice_item_code({ code: item.sellerCode })}
										</p>{/if}
								</td>
								<td class="p-3 text-end whitespace-nowrap tabular-nums">
									{item.quantity ?? '—'}
									{#if item.unit}<p class="text-xs text-muted-foreground">
											{invoiceUnitLabel(item.unit)}
										</p>{/if}
								</td>
								<td class="p-3 text-end whitespace-nowrap tabular-nums">
									{#if item.unitPrice}
										{item.unitPrice}
										{invoice.currency}{#if item.priceBaseQuantity}
											/ {item.priceBaseQuantity}{/if}
									{:else}—{/if}
								</td>
								<td class="p-3 text-end whitespace-nowrap tabular-nums"
									>{item.netAmount ? `${item.netAmount} ${invoice.currency}` : '—'}</td
								>
								<td class="p-3 text-end whitespace-nowrap tabular-nums"
									>{item.vatRate ? `${item.vatRate}%` : '—'}</td
								>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>
</div>
