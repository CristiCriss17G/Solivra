<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
</script>

<main class="mx-auto max-w-xl p-6">
	<Card.Root>
		<Card.Header>
			<h1 class="text-xl font-semibold">Solivra components</h1>
		</Card.Header>
		<Card.Content class="grid gap-2">
			<label for="preview-input" class="text-sm font-medium">Text input</label>
			<Input id="preview-input" />
		</Card.Content>
		<Card.Footer class="flex-wrap gap-2">
			<Button>Default</Button>
			<Button variant="outline">Outline</Button>
			<Button disabled>Disabled</Button>
		</Card.Footer>
	</Card.Root>
</main>
