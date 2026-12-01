<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import House from '@lucide/svelte/icons/house';
	import KeyRound from '@lucide/svelte/icons/key-round';
	import Leaf from '@lucide/svelte/icons/leaf';

	import * as Sidebar from '#lib/components/ui/sidebar/index.js';
	import * as m from '#lib/paraglide/messages.js';

	let { accountPage }: { accountPage: boolean } = $props();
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
			<span class="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground">
				<Leaf size={18} aria-hidden="true" />
			</span>
			Solivra
		</a>
	</Sidebar.Header>
	<Sidebar.Content class="px-3">
		<nav aria-label={m.navigation()}>
			<Sidebar.Menu>
				<Sidebar.MenuItem>
					<Sidebar.MenuButton isActive={!accountPage}>
						{#snippet child({ props })}
							<a
								{...props}
								href={resolve('/')}
								onclick={closeMobile}
								aria-current={!accountPage ? 'page' : undefined}
							>
								<House aria-hidden="true" />
								{m.home()}
							</a>
						{/snippet}
					</Sidebar.MenuButton>
				</Sidebar.MenuItem>
				<Sidebar.MenuItem>
					<Sidebar.MenuButton isActive={accountPage}>
						{#snippet child({ props })}
							<a
								{...props}
								href={resolve('/account')}
								onclick={closeMobile}
								aria-current={accountPage ? 'page' : undefined}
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
