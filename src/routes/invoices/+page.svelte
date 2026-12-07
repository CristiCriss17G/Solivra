<script lang="ts">
	import { resolve } from '$app/paths';

	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import * as m from '#lib/paraglide/messages.js';

	import type { PageProps } from './$types';

	import InvoiceParties from './InvoiceParties.svelte';

	let { data }: PageProps = $props();
</script>

<div class="flex flex-col gap-5">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h1 class="text-3xl font-semibold tracking-tight">{m.invoices()}</h1>
		<Button href={resolve('/account')} variant="outline">{m.invoice_back_to_anaf()}</Button>
	</div>
	<form method="get" action={resolve('/invoices')} class="flex flex-wrap items-end gap-3">
		<label class="flex flex-col gap-1 text-sm font-medium" for="invoice-cif">
			{m.anaf_cif()}
			<Input
				id="invoice-cif"
				name="cif"
				value={data.cif}
				maxlength={16}
				aria-invalid={data.invalidCif}
			/>
		</label>
		<label class="flex flex-col gap-1 text-sm font-medium" for="invoice-direction">
			{m.invoice_direction()}
			<select
				id="invoice-direction"
				name="direction"
				class="h-9 rounded-md border border-input bg-background px-2 text-sm"
				value={data.direction ?? ''}
			>
				<option value="">{m.invoice_all()}</option>
				<option value="received">{m.invoices_received()}</option>
				<option value="sent">{m.invoices_sent()}</option>
			</select>
		</label>
		<Button type="submit" variant="outline">{m.invoice_filter()}</Button>
	</form>
	{#if data.status}<p role="status" class="text-sm">
			{data.status === 'imported' ? m.invoice_imported() : m.invoice_existing()}
		</p>{/if}
	{#if data.invalidCif}
		<p role="status" class="text-sm">{m.anaf_invalid_cif()}</p>
	{:else if data.invoices.length === 0}
		<p role="status" class="text-sm text-muted-foreground">{m.invoice_none()}</p>
	{:else}
		<ul class="grid gap-3">
			{#each data.invoices as invoice (invoice.id)}
				<li>
					<Card.Root>
						<Card.Header>
							<Card.Title>{m.invoice_number({ number: invoice.number })}</Card.Title>
							<Card.Description>
								{invoice.direction === 'received' ? m.invoice_received() : m.invoice_sent()} ·
								{invoice.issueDate} · CUI {invoice.cif} ·
								{invoice.environment === 'prod'
									? m.anaf_environment_prod()
									: m.anaf_environment_test()}
							</Card.Description>
						</Card.Header>
						<Card.Content>
							<InvoiceParties
								customer={{ cif: invoice.customerCif, name: invoice.customerName }}
								supplier={{ cif: invoice.supplierCif, name: invoice.supplierName }}
							/>
						</Card.Content>
						<Card.Footer class="flex flex-wrap justify-between gap-2">
							<p class="text-sm font-medium">
								{m.invoice_total()}
								{invoice.total}
								{invoice.currency}
							</p>
							<div class="flex flex-wrap gap-2">
								<Button href={resolve('/invoices/[id]', { id: invoice.id })} size="sm"
									>{m.invoice_details()}</Button
								>
								<Button
									href={resolve('/api/anaf/invoices/[id]/archive', { id: invoice.id })}
									data-sveltekit-reload
									variant="outline"
									size="sm">{m.anaf_download()}</Button
								>
							</div>
						</Card.Footer>
					</Card.Root>
				</li>
			{/each}
		</ul>
	{/if}
</div>
