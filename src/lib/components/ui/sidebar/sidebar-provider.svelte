<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';

	import * as Tooltip from '#lib/components/ui/tooltip/index.js';
	import { cn, type WithElementRef } from '#lib/utils.js';

	import {
		SIDEBAR_COOKIE_MAX_AGE,
		SIDEBAR_COOKIE_NAME,
		SIDEBAR_WIDTH,
		SIDEBAR_WIDTH_ICON
	} from './constants.js';
	import { setSidebar } from './context.svelte.js';

	let {
		children,
		class: className,
		onOpenChange = () => {},
		open = $bindable(true),
		ref = $bindable(null),
		style,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLDivElement>> & {
		onOpenChange?: (open: boolean) => void;
		open?: boolean;
	} = $props();

	const sidebar = setSidebar({
		open: () => open,
		setOpen: (value: boolean) => {
			open = value;
			onOpenChange(value);

			// This sets the cookie to keep the sidebar state.
			document.cookie = `${SIDEBAR_COOKIE_NAME}=${open}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}`;
		}
	});

	function attachRef(element: NonNullable<typeof ref>) {
		ref = element;
		return function detachRef() {
			if (ref === element) ref = null;
		};
	}
</script>

<svelte:window onkeydown={sidebar.handleShortcutKeydown} />

<Tooltip.Provider delayDuration={0}>
	<div
		data-slot="sidebar-wrapper"
		style="--sidebar-width: {SIDEBAR_WIDTH}; --sidebar-width-icon: {SIDEBAR_WIDTH_ICON}; {style}"
		class={cn(
			'group/sidebar-wrapper flex min-h-svh w-full has-data-[variant=inset]:bg-sidebar',
			className
		)}
		{@attach attachRef}
		{...restProps}
	>
		{@render children?.()}
	</div>
</Tooltip.Provider>
