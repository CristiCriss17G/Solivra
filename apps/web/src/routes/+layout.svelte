<script lang="ts">
	import { asset } from '$app/paths';
	import { page } from '$app/state';
	import { Button } from '@repo/svelte-components/button';
	import * as Sidebar from '@repo/svelte-components/sidebar';

	import appleTouchIcon from '#lib/assets/apple-touch-icon.png';
	import favicon96 from '#lib/assets/favicon-96x96.png';
	import favicon from '#lib/assets/logo.svg';
	import AppSidebar from '#lib/components/AppSidebar.svelte';
	import * as m from '#lib/paraglide/messages.js';
	import { getLocale, setLocale } from '#lib/paraglide/runtime.js';

	import type { LayoutProps } from './$types';

	import './layout.css';

	let { children, data }: LayoutProps = $props();
	let section = $derived(activeSection(page.route.id, page.data.view === 'archive'));
	const sectionTitles = {
		account: m.account,
		archive: m.invoice_archive,
		entities: m.entities,
		home: m.home,
		integrations: m.integrations,
		invoices: m.invoice_review,
		users: m.users
	};

	function activeSection(route: null | string, archived: boolean): keyof typeof sectionTitles {
		if (route === '/account') return 'account';
		if (route === '/entities') return 'entities';
		if (route === '/integrations') return 'integrations';
		if (route?.startsWith('/invoices')) return archived ? 'archive' : 'invoices';
		if (route === '/users') return 'users';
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
	<AppSidebar {section} canAccessApp={data.canAccessApp} canManageUsers={data.canManageUsers} />
	<Sidebar.Inset class="min-w-0">
		<header class="flex h-16 items-center gap-3 border-b bg-background px-4 sm:px-6">
			<Sidebar.Trigger class="size-11 sm:size-10" aria-label={m.toggle_nav()} />
			<span class="text-sm font-medium">{sectionTitles[section]()}</span>
			<div class="ms-auto flex gap-1" role="group" aria-label={m.language()}>
				<Button
					aria-label="Română"
					aria-pressed={getLocale() === 'ro'}
					variant={getLocale() === 'ro' ? 'secondary' : 'ghost'}
					class="min-w-11"
					onclick={() => void setLocale('ro')}
				>
					RO
				</Button>
				<Button
					aria-label="English"
					aria-pressed={getLocale() === 'en'}
					variant={getLocale() === 'en' ? 'secondary' : 'ghost'}
					class="min-w-11"
					onclick={() => void setLocale('en')}
				>
					EN
				</Button>
			</div>
		</header>
		<div class="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-9 lg:px-10 lg:py-11">
			{@render children()}
		</div>
	</Sidebar.Inset>
</Sidebar.Provider>
