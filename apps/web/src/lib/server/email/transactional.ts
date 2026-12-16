import { z } from 'zod';

const config = z.object({
	EMAIL_FROM_ADDRESS: z.email(),
	ORIGIN: z.httpUrl()
});

export function readEmailConfig(bindings: unknown) {
	const { data } = config.safeParse(bindings);
	if (data) return { from: data.EMAIL_FROM_ADDRESS, origin: data.ORIGIN };
}

export async function sendTextMail(
	binding: Env['EMAIL'],
	message: { from: string; subject: string; text: string; to: string }
) {
	try {
		await binding.send(message);
	} catch {
		throw new Error('Email delivery failed');
	}
}
