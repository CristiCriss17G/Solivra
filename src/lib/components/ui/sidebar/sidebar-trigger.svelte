<script lang="ts">
	import type { ComponentProps } from 'svelte';

	import PanelLeftIcon from '@lucide/svelte/icons/panel-left';

	import { Button } from '#lib/components/ui/button/index.js';
	import { cn } from '#lib/utils.js';

	import { useSidebar } from './context.svelte.js';

	let {
		class: className,
		label = 'Toggle Sidebar',
		onclick,
		ref = $bindable(null),
		...restProps
	}: ComponentProps<typeof Button> & {
		label?: string;
		onclick?: (e: MouseEvent) => void;
	} = $props();

	const sidebar = useSidebar();
</script>

<Button
	bind:ref
	data-sidebar="trigger"
	data-slot="sidebar-trigger"
	variant="ghost"
	size="icon-sm"
	class={cn(className)}
	type="button"
	aria-label={label}
	onclick={(e) => {
		onclick?.(e);
		sidebar.toggle();
	}}
	{...restProps}
>
	<PanelLeftIcon class="cn-rtl-flip" />
	<span class="sr-only">{label}</span>
</Button>
