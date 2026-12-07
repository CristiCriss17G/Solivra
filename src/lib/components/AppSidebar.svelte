<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import House from '@lucide/svelte/icons/house';
	import KeyRound from '@lucide/svelte/icons/key-round';
	import Leaf from '@lucide/svelte/icons/leaf';
	import ReceiptText from '@lucide/svelte/icons/receipt-text';

	import logo from '#lib/assets/logo.svg';
	import * as Sidebar from '#lib/components/ui/sidebar/index.js';
	import * as m from '#lib/paraglide/messages.js';

	let { section }: { section: 'account' | 'home' | 'invoices' } = $props();
	const sidebar = Sidebar.useSidebar();

	function closeMobile() {
		sidebar.setOpenMobile(false);
	}

	afterNavigate(closeMobile);
</script>

<Sidebar.Root mobileTitle={m.navigation()} mobileDescription={m.nav_description()}>
	<Sidebar.Header class="px-5 py-5">
		<a
			href={resolve('/')}
			onclick={closeMobile}
			class="flex items-center gap-3 font-semibold tracking-tight"
		>
			<span
				class="grid size-9 place-items-center rounded-lg border border-gray-300 bg-gray-100 dark:border-gray-700 dark:bg-gray-800"
			>
				<img src={logo} alt="Solivra" class="h-5 w-5" />
			</span>
			Solivra
		</a>
	</Sidebar.Header>
	<Sidebar.Content class="px-3">
		<nav aria-label={m.navigation()}>
			<Sidebar.Menu>
				<Sidebar.MenuItem>
					<Sidebar.MenuButton isActive={section === 'home'}>
						{#snippet child({ props })}
							<a
								{...props}
								href={resolve('/')}
								onclick={closeMobile}
								aria-current={section === 'home' ? 'page' : undefined}
							>
								<House aria-hidden="true" />
								{m.home()}
							</a>
						{/snippet}
					</Sidebar.MenuButton>
				</Sidebar.MenuItem>
				<Sidebar.MenuItem>
					<Sidebar.MenuButton isActive={section === 'invoices'}>
						{#snippet child({ props })}
							<a
								{...props}
								href={resolve('/invoices')}
								onclick={closeMobile}
								aria-current={section === 'invoices' ? 'page' : undefined}
							>
								<ReceiptText aria-hidden="true" />
								{m.invoices()}
							</a>
						{/snippet}
					</Sidebar.MenuButton>
				</Sidebar.MenuItem>
				<Sidebar.MenuItem>
					<Sidebar.MenuButton isActive={section === 'account'}>
						{#snippet child({ props })}
							<a
								{...props}
								href={resolve('/account')}
								onclick={closeMobile}
								aria-current={section === 'account' ? 'page' : undefined}
							>
								<KeyRound aria-hidden="true" />
								{m.account()}
							</a>
						{/snippet}
					</Sidebar.MenuButton>
				</Sidebar.MenuItem>
			</Sidebar.Menu>
		</nav>
	</Sidebar.Content>
</Sidebar.Root>
