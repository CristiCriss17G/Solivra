<script lang="ts">
	import { asset } from '$app/paths';
	import { page } from '$app/state';

	import appleTouchIcon from '#lib/assets/apple-touch-icon.png';
	import favicon96 from '#lib/assets/favicon-96x96.png';
	import favicon from '#lib/assets/logo.svg';
	import AppSidebar from '#lib/components/AppSidebar.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Sidebar from '#lib/components/ui/sidebar/index.js';
	import * as m from '#lib/paraglide/messages.js';
	import { getLocale, setLocale } from '#lib/paraglide/runtime.js';

	import type { LayoutProps } from './$types';

	import './layout.css';

	let { children, data }: LayoutProps = $props();
	let section = $derived(activeSection(page.route.id));
	const sectionTitles = { account: m.account, home: m.home, invoices: m.invoices };

	function activeSection(route: null | string): keyof typeof sectionTitles {
		if (route === '/account') return 'account';
		if (route?.startsWith('/invoices')) return 'invoices';
		return 'home';
	}
</script>

<svelte:head>
	<title>Solivra</title>
	<meta name="theme-color" content="#f5f5ec" />
	<link rel="icon" href={favicon} type="image/svg+xml" />
	<link rel="apple-touch-icon" href={appleTouchIcon} />
	<link rel="manifest" href={asset('manifest.webmanifest')} />
	<link rel="shortcut icon" href={asset('favicon.ico')} />
	<link rel="icon" type="image/png" href={favicon96} sizes="96x96" />
</svelte:head>

<Sidebar.Provider open={data.sidebarOpen}>
	<AppSidebar {section} />
	<Sidebar.Inset>
		<header class="flex h-16 items-center gap-3 border-b px-4 sm:px-7">
			<Sidebar.Trigger aria-label={m.toggle_nav()} />
			<span class="text-sm font-medium">{sectionTitles[section]()}</span>
			<div class="ms-auto flex gap-1" role="group" aria-label={m.language()}>
				<Button
					aria-label="Română"
					aria-pressed={getLocale() === 'ro'}
					variant={getLocale() === 'ro' ? 'secondary' : 'ghost'}
					size="sm"
					onclick={() => void setLocale('ro')}>RO</Button
				>
				<Button
					aria-label="English"
					aria-pressed={getLocale() === 'en'}
					variant={getLocale() === 'en' ? 'secondary' : 'ghost'}
					size="sm"
					onclick={() => void setLocale('en')}>EN</Button
				>
			</div>
		</header>
		<div class="w-full max-w-4xl p-4 sm:p-8 lg:p-12">
			{@render children()}
		</div>
	</Sidebar.Inset>
</Sidebar.Provider>
