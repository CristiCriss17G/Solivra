<script lang="ts">
	import type { TurnstileObject } from 'turnstile-types';

	let {
		action,
		onError,
		siteKey,
		token = $bindable('')
	}: { action: string; onError?: () => void; siteKey: string; token?: string } = $props();

	let api: TurnstileObject | undefined;
	let widget: string | undefined;

	export function reset() {
		token = '';
		if (widget !== undefined) api?.reset(widget);
	}

	function mount(container: HTMLDivElement) {
		const existing = document.querySelector<HTMLScriptElement>('script[data-solivra-turnstile]');
		const script = existing ?? document.createElement('script');

		function render() {
			if (!window.turnstile || widget !== undefined) return;
			api = window.turnstile;
			widget = api.render(container, {
				action,
				callback: (value) => {
					token = value;
				},
				'error-callback': fail,
				'expired-callback': clear,
				'response-field': false,
				sitekey: siteKey,
				size: 'flexible',
				'timeout-callback': clear
			});
		}

		function clear() {
			token = '';
		}

		function fail() {
			clear();
			onError?.();
		}

		script.addEventListener('load', render);
		script.addEventListener('error', fail);
		if (window.turnstile) render();
		else if (!existing) {
			script.async = true;
			script.defer = true;
			script.dataset.solivraTurnstile = '';
			script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
			document.head.appendChild(script);
		}

		return () => {
			script.removeEventListener('load', render);
			script.removeEventListener('error', fail);
			if (widget !== undefined) api?.remove(widget);
			widget = undefined;
			api = undefined;
		};
	}
</script>

<div {@attach mount} class="min-h-16"></div>
