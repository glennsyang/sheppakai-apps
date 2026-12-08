<script lang="ts">
	// The wordmark, set like a timetable cover: condensed caps, "Invest" a step quieter.
	// Inherits its colour, so it sits on the paper ground or the rail-green band.
	let { href = '/' }: { href?: string } = $props();
</script>

<a
	{href}
	class="focus-visible:ring-ring/50 inline-flex items-baseline gap-1.5 rounded-sm leading-none uppercase outline-none focus-visible:ring-[3px]"
>
	<span class="text-[1.375rem] font-extrabold tracking-[0.02em] [font-stretch:62%]">Sheppakai</span>
	<span class="text-[1.375rem] font-normal tracking-[0.02em] [font-stretch:62%] opacity-70">
		Invest
	</span>
</a>
