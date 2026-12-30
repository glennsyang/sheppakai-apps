import { toast } from 'svelte-sonner';

/** superForm options for a form in a user's dialog: close it once saved, and say what happened. */
export function userFormOptions(failure: string, onclose: () => void) {
	return {
		onUpdate: ({ form }: { form: { message?: App.Superforms.Message } }) => {
			// `$message` is still cleared at this point; read form.message.
			if (form.message?.type === 'success') {
				onclose();
				toast.success(form.message.text);
			} else if (form.message) {
				toast.error(form.message.text);
			}
		},
		onError: () => {
			toast.error(failure);
		}
	};
}
