<script lang="ts">
	import { onMount } from 'svelte';

	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as m from '#lib/paraglide/messages.js';
	import { changePushDevice, vapidKey } from '#lib/push/browser.js';

	let { publicKey }: { publicKey?: string } = $props();
	let registration = $state.raw<ServiceWorkerRegistration>();
	let subscription: null | PushSubscription = null;
	let active = $state(false);
	let busy = $state(false);
	let status = $state<'blocked' | 'checking' | 'error' | 'ready' | 'unavailable' | 'worker'>(
		'checking'
	);

	onMount(() => {
		void initialize();
	});

	async function initialize() {
		if (!publicKey) return;
		if (
			!window.isSecureContext ||
			!('serviceWorker' in navigator) ||
			!('PushManager' in window) ||
			!('Notification' in window)
		) {
			status = 'unavailable';
			return;
		}
		if (Notification.permission === 'denied') {
			status = 'blocked';
			return;
		}
		const timeout = setTimeout(() => {
			if (!registration) status = 'worker';
		}, 6000);
		try {
			registration = await navigator.serviceWorker.ready;
			subscription = await registration.pushManager.getSubscription();
			if (subscription && matchesKey(subscription, publicKey)) {
				const response = await changePushDevice({
					action: 'status',
					endpoint: subscription.endpoint
				});
				const state = await response.json();
				active =
					typeof state === 'object' && state !== null && 'active' in state && state.active === true;
			}
			status = 'ready';
		} catch {
			status = 'error';
		} finally {
			clearTimeout(timeout);
		}
	}

	function matchesKey(subscription: PushSubscription, key: string) {
		const stored = subscription.options.applicationServerKey;
		if (!stored) return true;
		const expected = vapidKey(key);
		const bytes = new Uint8Array(stored);
		return (
			bytes.length === expected.length && bytes.every((byte, index) => byte === expected[index])
		);
	}

	async function toggle() {
		if (!registration || !publicKey || busy) return;
		busy = true;
		try {
			const manager = registration.pushManager;
			if (active) {
				if (subscription) {
					await changePushDevice({ action: 'disable', endpoint: subscription.endpoint });
					active = false;
					await subscription.unsubscribe();
					subscription = null;
				}
				active = false;
			} else {
				if (subscription && !matchesKey(subscription, publicKey)) {
					await changePushDevice({ action: 'disable', endpoint: subscription.endpoint });
					await subscription.unsubscribe();
					subscription = null;
				}
				subscription ??= await manager.subscribe({
					applicationServerKey: vapidKey(publicKey),
					userVisibleOnly: true
				});
				await changePushDevice({ action: 'enable', subscription: subscription.toJSON() });
				active = true;
			}
			status = 'ready';
		} catch {
			status = Notification.permission === 'denied' ? 'blocked' : 'error';
		} finally {
			busy = false;
		}
	}

	const hints = {
		blocked: m.push_blocked,
		checking: m.push_checking,
		error: m.push_error,
		unavailable: m.push_unavailable,
		worker: m.push_worker_unavailable
	};
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>{m.push_title()}</Card.Title>
		<Card.Description>{m.push_description()}</Card.Description>
	</Card.Header>
	<Card.Content class="grid gap-3">
		{#if !publicKey}
			<p class="text-sm text-muted-foreground">{m.push_unconfigured()}</p>
		{:else}
			<p role="status" class="text-sm text-muted-foreground">
				{#if status === 'ready'}
					{active ? m.push_active() : m.push_inactive()}
				{:else}
					{hints[status]()}
				{/if}
			</p>
			{#if status === 'ready' || status === 'error'}
				<div>
					<Button
						onclick={toggle}
						disabled={busy || !registration}
						variant={active ? 'outline' : 'default'}
					>
						{active ? m.push_disable() : m.push_enable()}
					</Button>
				</div>
			{/if}
		{/if}
	</Card.Content>
</Card.Root>
