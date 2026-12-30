<script lang="ts">
	import XIcon from '@lucide/svelte/icons/x';
	import { Dialog } from 'bits-ui';
	import type { Snippet } from 'svelte';

	interface Props {
		open: boolean;
		title: string;
		description: string;
		children: Snippet;
	}

	let { open = $bindable(), title, description, children }: Props = $props();
</script>

<Dialog.Root bind:open>
	<Dialog.Portal>
		<Dialog.Overlay
			class="data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/50"
		/>
		<!-- A bottom sheet on phones, for thumb reach; a centred dialog from `sm` up. -->
		<Dialog.Content
			class={[
				'bg-popover text-popover-foreground border-border data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 fixed z-50 grid w-full gap-4 shadow-md duration-200 outline-none',
				'data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto rounded-t-2xl border-t p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]',
				'sm:data-[state=closed]:slide-out-to-bottom-0 sm:data-[state=closed]:zoom-out-95 sm:data-[state=open]:slide-in-from-bottom-0 sm:data-[state=open]:zoom-in-95 sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border sm:p-6'
			]}
		>
			<div class="flex flex-col gap-2 pe-8">
				<Dialog.Title class="text-base leading-snug font-semibold tracking-tight">
					{title}
				</Dialog.Title>
				<Dialog.Description class="text-muted-foreground text-sm break-words">
					{description}
				</Dialog.Description>
			</div>
			{@render children()}
			<Dialog.Close
				aria-label="Close"
				class="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 absolute top-2 right-2 flex size-11 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-[3px] sm:top-4 sm:right-4 sm:size-8"
			>
				<XIcon class="size-4" />
			</Dialog.Close>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
