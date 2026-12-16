<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { Button } from '@repo/svelte-components/button';
	import * as Card from '@repo/svelte-components/card';
	import { Input } from '@repo/svelte-components/input';

	import * as m from '#lib/paraglide/messages.js';

	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let submitting = $state(false);
	const tokenExample = $derived(
		[
			`curl --request POST '${data.token}'`,
			'  --user "$CLIENT_ID:$CLIENT_SECRET"',
			'  --data "grant_type=client_credentials"',
			'  --data "scope=invoices:read"',
			`  --data-urlencode 'resource=${data.api}'`
		].join(' \\\n')
	);
	const readExample = $derived(
		['curl -H "Authorization: Bearer $ACCESS_TOKEN"', `  '${data.api}/invoices?limit=50'`].join(
			' \\\n'
		)
	);
	const tools = [
		{ description: m.integrations_list_entities, method: 'GET /entities', name: 'list_entities' },
		{ description: m.integrations_list_invoices, method: 'GET /invoices', name: 'list_invoices' },
		{ description: m.integrations_get_invoice, method: 'GET /invoices/{id}', name: 'get_invoice' }
	];
	const issues = {
		create_failed: m.integrations_create_failed,
		entities: m.integrations_entities_changed,
		invalid: m.integrations_invalid,
		missing: m.integrations_missing
	};

	function submit({ cancel }: Parameters<SubmitFunction>[0]): ReturnType<SubmitFunction> {
		if (submitting) return cancel();
		submitting = true;
		return async ({ update }) => {
			try {
				await update();
			} finally {
				submitting = false;
			}
		};
	}
</script>

{#snippet entityPicker(ids: string[])}
	<fieldset class="grid gap-2">
		<legend class="mb-1 text-sm font-medium">{m.integrations_entity_permissions()}</legend>
		{#each data.managed?.entities ?? [] as entity (entity.id)}
			<label class="flex min-h-10 items-center gap-2 rounded-md border px-3 py-2 text-sm">
				<input
					type="checkbox"
					class="size-4 shrink-0 accent-primary"
					name="entityId"
					value={entity.id}
					checked={ids.includes(entity.id)}
				/>
				<span class="wrap-anywhere">
					{entity.name} · CUI {entity.cif}{#if entity.environment === 'test'}
						· {m.invoice_test_label()}{/if}
				</span>
			</label>
		{:else}
			<p class="text-sm text-muted-foreground">{m.entity_none()}</p>
		{/each}
	</fieldset>
{/snippet}

<div class="grid gap-6">
	<div class="grid gap-2">
		<h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">{m.integrations()}</h1>
		<p class="max-w-prose text-sm text-muted-foreground">{m.integrations_description()}</p>
	</div>

	{#if form?.issue}
		<p role="alert" class="text-sm text-destructive">{issues[form.issue]()}</p>
	{:else if form?.status === 'saved'}
		<p role="status" class="text-sm text-primary">{m.integrations_saved()}</p>
	{:else if form?.status === 'disabled'}
		<p role="status" class="text-sm text-primary">{m.integrations_disabled()}</p>
	{/if}

	{#if form?.credentials}
		<Card.Root>
			<Card.Header>
				<Card.Title role="heading" aria-level={2}>{m.integrations_credentials()}</Card.Title>
				<Card.Description>{m.integrations_secret_once()}</Card.Description>
			</Card.Header>
			<Card.Content>
				<dl class="grid gap-3 text-sm">
					<div>
						<dt class="font-medium">Client ID</dt>
						<dd class="font-mono wrap-anywhere">{form.credentials.clientId}</dd>
					</div>
					<div>
						<dt class="font-medium">Client secret</dt>
						<dd class="font-mono wrap-anywhere">{form.credentials.clientSecret}</dd>
					</div>
				</dl>
			</Card.Content>
		</Card.Root>
	{/if}

	<section class="grid gap-4" aria-labelledby="invoice-api-guide">
		<h2 id="invoice-api-guide" class="text-xl font-semibold">{m.integrations_api()}</h2>
		{#if data.managed}
			<Card.Root>
				<Card.Header><Card.Title>{m.integrations_create_client()}</Card.Title></Card.Header>
				<Card.Content>
					<form method="post" action="?/create" use:enhance={submit} class="grid max-w-lg gap-4">
						<label class="grid gap-2 text-sm font-medium" for="client-name">
							{m.integrations_client_name()}
							<Input id="client-name" name="name" maxlength={80} required />
						</label>
						{@render entityPicker([])}
						<Button
							type="submit"
							class="justify-self-start"
							disabled={submitting || !data.managed.entities.length}
						>
							{m.integrations_create_client()}
						</Button>
					</form>
				</Card.Content>
			</Card.Root>
			{#each data.managed.api as client (client.clientId)}
				<Card.Root>
					<Card.Header>
						<Card.Title class="wrap-anywhere">{client.name ?? client.clientId}</Card.Title>
						<Card.Description class="wrap-anywhere">
							<code>{client.clientId}</code>
						</Card.Description>
					</Card.Header>
					<Card.Content class="grid gap-4">
						<form method="post" action="?/saveApi" use:enhance={submit} class="grid max-w-lg gap-3">
							<input type="hidden" name="clientId" value={client.clientId} />
							{@render entityPicker(client.entityIds)}
							<Button
								type="submit"
								variant="outline"
								class="justify-self-start"
								disabled={submitting}
							>
								{m.integrations_save()}
							</Button>
						</form>
						<details class="border-t pt-3">
							<summary class="w-fit cursor-pointer py-2 text-sm font-medium text-destructive">
								{m.integrations_disable()}
							</summary>
							<form
								method="post"
								action="?/disable"
								use:enhance={submit}
								class="grid justify-items-start gap-2"
							>
								<p class="text-sm text-muted-foreground">{m.integrations_disable_description()}</p>
								<input type="hidden" name="clientId" value={client.clientId} />
								<Button type="submit" variant="destructive" disabled={submitting}>
									{m.integrations_disable_confirm()}
								</Button>
							</form>
						</details>
					</Card.Content>
				</Card.Root>
			{/each}
		{/if}
		<Card.Root>
			<Card.Header>
				<Card.Title role="heading" aria-level={3}>{m.integrations_api_guide()}</Card.Title>
				<Card.Description>{m.integrations_api_intro()}</Card.Description>
			</Card.Header>
			<Card.Content class="grid gap-4 text-sm">
				<ol class="grid list-decimal gap-3 ps-5">
					<li class="grid gap-2">
						<p>{m.integrations_api_token()}</p>
						<pre class="overflow-x-auto rounded-md bg-muted p-3 text-xs"><code>{tokenExample}</code
							></pre>
					</li>
					<li class="grid gap-2">
						<p>{m.integrations_api_bearer()}</p>
						<pre class="overflow-x-auto rounded-md bg-muted p-3 text-xs"><code>{readExample}</code
							></pre>
					</li>
				</ol>
				<dl class="grid gap-3">
					{#each tools as tool (tool.name)}
						<div class="grid gap-1">
							<dt>
								<code>{tool.method}</code>
							</dt>
							<dd class="text-muted-foreground">{tool.description()}</dd>
						</div>
					{/each}
				</dl>
				<p class="wrap-anywhere">
					{m.integrations_api_filters()}
					<code>entityId, dateFrom, dateTo, direction, limit, cursor</code>.
				</p>
				<p>{m.integrations_pagination()}</p>
			</Card.Content>
		</Card.Root>
	</section>

	<section class="grid gap-4" aria-labelledby="invoice-mcp-guide">
		<h2 id="invoice-mcp-guide" class="text-xl font-semibold">MCP</h2>
		<Card.Root>
			<Card.Header>
				<Card.Title role="heading" aria-level={3}>{m.integrations_mcp_guide()}</Card.Title>
				<Card.Description>{m.integrations_mcp_intro()}</Card.Description>
			</Card.Header>
			<Card.Content class="grid gap-4 text-sm">
				<p><code class="wrap-anywhere">{data.mcp}</code></p>
				<ol class="grid list-decimal gap-2 ps-5">
					<li>{m.integrations_mcp_connect()}</li>
					<li>{m.integrations_mcp_authorize()}</li>
					<li>{m.integrations_mcp_grant()}</li>
				</ol>
				<dl class="grid gap-3">
					{#each tools as tool (tool.name)}
						<div class="grid gap-1">
							<dt><code>{tool.name}</code></dt>
							<dd class="text-muted-foreground">{tool.description()}</dd>
						</div>
					{/each}
				</dl>
			</Card.Content>
		</Card.Root>
		{#if data.managed}
			{#each data.managed.mcp as connection (JSON.stringify( [connection.clientId, connection.userId] ))}
				<Card.Root>
					<Card.Header>
						<Card.Title class="wrap-anywhere">{connection.name ?? connection.clientId}</Card.Title>
						<Card.Description class="wrap-anywhere">
							{connection.email} · {connection.clientId}
						</Card.Description>
					</Card.Header>
					<Card.Content>
						<form method="post" action="?/saveMcp" use:enhance={submit} class="grid max-w-lg gap-3">
							<input type="hidden" name="clientId" value={connection.clientId} />
							<input type="hidden" name="userId" value={connection.userId} />
							{@render entityPicker(connection.entityIds)}
							<Button
								type="submit"
								variant="outline"
								class="justify-self-start"
								disabled={submitting}
							>
								{m.integrations_save()}
							</Button>
						</form>
					</Card.Content>
				</Card.Root>
			{:else}
				<p class="text-sm text-muted-foreground">{m.integrations_mcp_empty()}</p>
			{/each}
		{/if}
	</section>
</div>
