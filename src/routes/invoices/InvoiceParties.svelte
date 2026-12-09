<script lang="ts">
	import * as m from '#lib/paraglide/messages.js';

	type Party = { cif: null | string; name: null | string };
	let { customer, supplier }: { customer: Party; supplier: Party } = $props();
</script>

{#snippet party(label: string, value: Party)}
	<div class="flex min-w-0 flex-col gap-1">
		<dt class="text-muted-foreground">{label}</dt>
		<dd class="font-medium wrap-break-word">{value.name || '—'}</dd>
		{#if value.cif}<dd class="text-muted-foreground">CUI {value.cif}</dd>{/if}
	</div>
{/snippet}

<dl class="grid gap-4 text-sm sm:grid-cols-2">
	{@render party(m.invoice_supplier(), supplier)}
	{@render party(m.invoice_customer(), customer)}
</dl>
