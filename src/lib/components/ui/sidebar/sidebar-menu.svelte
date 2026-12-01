<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';

	import { cn, type WithElementRef } from '#lib/utils.js';

	let {
		children,
		class: className,
		ref = $bindable(null),
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLUListElement>, HTMLUListElement> = $props();

	function attachRef(element: NonNullable<typeof ref>) {
		ref = element;
		return function detachRef() {
			if (ref === element) ref = null;
		};
	}
</script>

<ul
	{@attach attachRef}
	data-slot="sidebar-menu"
	data-sidebar="menu"
	class={cn('flex w-full min-w-0 flex-col gap-0.5', className)}
	{...restProps}
>
	{@render children?.()}
</ul>
