<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Archive from '@lucide/svelte/icons/archive';
	import Building2 from '@lucide/svelte/icons/building-2';
	import House from '@lucide/svelte/icons/house';
	import KeyRound from '@lucide/svelte/icons/key-round';
	import Plug from '@lucide/svelte/icons/plug';
	import ReceiptText from '@lucide/svelte/icons/receipt-text';
	import UsersRound from '@lucide/svelte/icons/users-round';

	import logo from '#lib/assets/logo.svg';
	import * as Sidebar from '#lib/components/ui/sidebar/index.js';
	import * as m from '#lib/paraglide/messages.js';

	let {
		canAccessApp,
		canManageUsers,
		section
	}: {
		canAccessApp: boolean;
		canManageUsers: boolean;
		section: 'account' | 'archive' | 'entities' | 'home' | 'integrations' | 'invoices' | 'users';
	} = $props();
	const sidebar = Sidebar.useSidebar();
	const links = $derived([
		...(canAccessApp
			? [
					{ href: resolve('/'), icon: House, label: m.home, section: 'home' },
					{
						href: resolve('/invoices'),
						icon: ReceiptText,
						label: m.invoice_review,
						section: 'invoices'
					},
					{
						href: resolve('/invoices?view=archive'),
						icon: Archive,
						label: m.invoice_archive,
						section: 'archive'
					},
					{ href: resolve('/entities'), icon: Building2, label: m.entities, section: 'entities' },
					{
						href: resolve('/integrations'),
						icon: Plug,
						label: m.integrations,
						section: 'integrations'
					}
				]
			: []),
		{ href: resolve('/account'), icon: KeyRound, label: m.account, section: 'account' },
		...(canManageUsers
			? [{ href: resolve('/users'), icon: UsersRound, label: m.users, section: 'users' }]
			: [])
	]);

	function closeMobile() {
		sidebar.setOpenMobile(false);
	}

	afterNavigate(closeMobile);
</script>

<Sidebar.Root
	collapsible="icon"
	mobileTitle={m.navigation()}
	mobileDescription={m.nav_description()}
>
	<Sidebar.Header class="px-4 pt-3 pb-5 group-data-[collapsible=icon]:px-0">
		<a
			aria-label="Solivra"
			href={canAccessApp ? resolve('/') : resolve('/account')}
			onclick={closeMobile}
			class="flex min-h-11 items-center gap-3 rounded-lg px-2 font-semibold group-data-[collapsible=icon]:mx-auto group-data-[collapsible=icon]:px-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
		>
			<span class="grid size-9 shrink-0 place-items-center rounded-lg bg-sidebar-accent">
				<img src={logo} alt="" class="size-5" />
			</span>
			<span class="group-data-[collapsible=icon]:hidden">Solivra</span>
		</a>
	</Sidebar.Header>
	<Sidebar.Content class="px-4 group-data-[collapsible=icon]:px-0">
		<nav aria-label={m.navigation()}>
			<Sidebar.Menu
				class="group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:gap-1"
			>
				{#each links as link (link.section)}
					{@const label = link.label()}
					<Sidebar.MenuItem>
						<Sidebar.MenuButton
							isActive={section === link.section}
							tooltipContent={label}
							tooltipContentProps={{ role: 'tooltip', sideOffset: 10 }}
							class="min-h-11 gap-3 px-3 text-sm group-data-[collapsible=icon]:min-h-0 group-data-[collapsible=icon]:justify-center"
						>
							{#snippet child({ props })}
								<a
									{...props}
									href={link.href}
									onclick={closeMobile}
									aria-current={section === link.section ? 'page' : undefined}
									aria-label={label}
								>
									<link.icon aria-hidden="true" />
									<span class="group-data-[collapsible=icon]:hidden">{label}</span>
								</a>
							{/snippet}
						</Sidebar.MenuButton>
					</Sidebar.MenuItem>
				{/each}
			</Sidebar.Menu>
		</nav>
	</Sidebar.Content>
</Sidebar.Root>
