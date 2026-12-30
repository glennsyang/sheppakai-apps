import { toast } from 'svelte-sonner';

export async function copyText(text: string, failure: string) {
	try {
		await navigator.clipboard.writeText(text);
		toast.success('Copied to clipboard.');
	} catch {
		toast.error(failure);
	}
}
