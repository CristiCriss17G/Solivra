<script lang="ts">
	import { resolve } from '$app/paths';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ListFilter from '@lucide/svelte/icons/list-filter';

	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import * as m from '#lib/paraglide/messages.js';

	import type { PageProps } from './$types';

	import InvoiceParties from './InvoiceParties.svelte';

	let { data }: PageProps = $props();
</script>

<div class="flex flex-col gap-6">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">{m.invoices()}</h1>
		<Button href={resolve('/entities')} variant="outline">{m.entities()}</Button>
	</div>
	<form
		method="get"
		action={resolve('/invoices')}
		class="grid max-w-3xl gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_auto] sm:items-end sm:gap-4"
	>
		{#if data.environment}<input type="hidden" name="environment" value={data.environment} />{/if}
		<div class="grid min-w-0 gap-2">
			<label class="text-sm font-medium" for="invoice-cif">{m.anaf_cif()}</label>
			<Input
				id="invoice-cif"
				name="cif"
				value={data.cif}
				autocomplete="off"
				maxlength={16}
				aria-invalid={data.invalidCif}
				aria-describedby={data.invalidCif ? 'invoice-cif-error' : undefined}
			/>
		</div>
		<div class="grid min-w-0 gap-2">
			<label class="text-sm font-medium" for="invoice-direction">{m.invoice_direction()}</label>
			<div class="relative">
				<select
					id="invoice-direction"
					name="direction"
					class="h-11 w-full appearance-none rounded-md border border-input bg-card bg-none ps-3 pe-9 text-base outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 sm:h-10 sm:text-sm"
					value={data.direction ?? ''}
				>
					<option value="">{m.invoice_all()}</option>
					<option value="received">{m.invoices_received()}</option>
					<option value="sent">{m.invoices_sent()}</option>
				</select>
				<ChevronDown
					class="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
					aria-hidden="true"
				/>
			</div>
		</div>
		<Button type="submit"
			><ListFilter data-icon="inline-start" aria-hidden="true" />{m.invoice_filter()}</Button
		>
	</form>
	{#if data.status}<p role="status" class="text-sm">
			{data.status === 'imported' ? m.invoice_imported() : m.invoice_existing()}
		</p>{/if}
	{#if data.invalidCif}
		<p id="invoice-cif-error" role="status" class="text-sm text-destructive">
			{m.anaf_invalid_cif()}
		</p>
	{:else if data.invoices.length === 0}
		<Card.Root
			><Card.Content
				><p role="status" class="text-muted-foreground">{m.invoice_none()}</p></Card.Content
			></Card.Root
		>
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
								<Button href={resolve('/invoices/[id]', { id: invoice.id })}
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
