<script lang="ts">
	import { resolve } from '$app/paths';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';

	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as m from '#lib/paraglide/messages.js';
</script>

<div class="grid max-w-3xl gap-6">
	<h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">{m.welcome()}</h1>
	<Card.Root>
		<Card.Header>
			<Card.Title>{m.home_invoices_title()}</Card.Title>
			<Card.Description class="max-w-prose">{m.home_invoices_description()}</Card.Description>
		</Card.Header>
		<Card.Footer class="flex-wrap gap-3">
			<Button href={resolve('/invoices')}>
				{m.home_open_invoices()}
				<ArrowRight data-icon="inline-end" aria-hidden="true" />
			</Button>
			<Button href={resolve('/account')} variant="outline">{m.open_account()}</Button>
		</Card.Footer>
	</Card.Root>
</div>
