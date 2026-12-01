<script lang="ts">
	import { asset, resolve } from '$app/paths';
	import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
	import Boxes from '@lucide/svelte/icons/boxes';

	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as m from '#lib/paraglide/messages.js';
</script>

<h1 class="mb-6 text-3xl font-semibold tracking-tight sm:text-4xl">{m.welcome()}</h1>

<Card.Root class="gap-5 p-6 sm:p-8">
	<Card.Header class="gap-3 px-0">
		<span class="grid size-12 place-items-center rounded-xl bg-accent text-accent-foreground">
			<Boxes size={23} aria-hidden="true" />
		</span>
		<Card.Title class="text-lg">{m.starter_title()}</Card.Title>
		<Card.Description class="max-w-prose text-sm leading-6">{m.starter_body()}</Card.Description>
	</Card.Header>
	<Card.Footer class="flex flex-wrap gap-2 px-0">
		<Button href={resolve('/account')}
			>{m.open_account()} <ArrowUpRight aria-hidden="true" /></Button
		>
		<Button href={asset('manifest.webmanifest')} variant="outline">{m.pwa_manifest()}</Button>
	</Card.Footer>
</Card.Root>
