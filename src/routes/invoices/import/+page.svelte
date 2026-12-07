<script lang="ts">
	import { resolve } from '$app/paths';

	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as m from '#lib/paraglide/messages.js';

	import type { PageProps } from './$types';

	import InvoiceParties from '../InvoiceParties.svelte';

	let { form }: PageProps = $props();
	const errors = {
		archive_limit: m.invoice_archive_limit,
		document_expired: m.anaf_document_expired,
		forbidden: m.anaf_download_forbidden,
		import_storage: m.invoice_import_storage,
		invoice_changed: m.invoice_changed,
		invoice_not_listed: m.invoice_not_listed,
		rate_limit: m.anaf_rate_limit,
		response: m.anaf_download_error,
		token_rejected: m.anaf_token_rejected,
		unavailable: m.anaf_unavailable,
		unsupported_invoice: m.invoice_unsupported
	};
</script>

<h1 class="mb-6 text-3xl font-semibold tracking-tight">{m.invoice_preview()}</h1>
{#if form?.reason}<p class="mb-4 text-sm" role="status">{errors[form.reason]()}</p>{/if}
{#if form?.preview}
	{@const preview = form.preview}
	<Card.Root>
		<Card.Header>
			<Card.Title>{m.invoice_number({ number: preview.document.number })}</Card.Title>
			<Card.Description>
				{preview.direction === 'received' ? m.invoice_received() : m.invoice_sent()} · CUI {preview.cif}
				·
				{preview.environment === 'prod' ? m.anaf_environment_prod() : m.anaf_environment_test()}
			</Card.Description>
		</Card.Header>
		<Card.Content class="flex flex-col gap-5">
			<InvoiceParties customer={preview.document.customer} supplier={preview.document.supplier} />
			<p class="text-sm text-muted-foreground">
				{m.invoice_items_count({ count: preview.itemCount })}
			</p>
			<dl class="grid gap-4 text-sm sm:grid-cols-2">
				<div>
					<dt class="text-muted-foreground">{m.invoice_issue_date()}</dt>
					<dd>{preview.document.issueDate}</dd>
				</div>
				<div>
					<dt class="text-muted-foreground">{m.invoice_total()}</dt>
					<dd>{preview.document.total} {preview.document.currency}</dd>
				</div>
			</dl>
		</Card.Content>
		<Card.Footer class="flex flex-wrap gap-2">
			<form method="post" action="?/confirm">
				<input type="hidden" name="cif" value={preview.cif} />
				<input type="hidden" name="digest" value={preview.digest} />
				<input type="hidden" name="environment" value={preview.environment} />
				<input type="hidden" name="id" value={preview.messageId} />
				<Button type="submit">{m.invoice_confirm()}</Button>
			</form>
			<Button href={resolve('/account')} variant="outline">{m.invoice_back_to_anaf()}</Button>
		</Card.Footer>
	</Card.Root>
{:else}
	<Button href={resolve('/account')} variant="outline">{m.invoice_back_to_anaf()}</Button>
{/if}
