import { z } from 'zod';

const resultSchema = z.object({
	action: z.string(),
	hostname: z.string(),
	success: z.literal(true)
});

export async function verifyTurnstile(
	token: null | string,
	config: { action: string; hostname: string; secret: string }
) {
	if (!token || token.length > 2048) return false;

	try {
		const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
			body: JSON.stringify({ response: token, secret: config.secret }),
			headers: {
				'Content-Type': 'application/json'
			},
			method: 'POST',
			signal: AbortSignal.timeout(5000)
		});
		if (!response.ok) return false;
		const result = resultSchema.safeParse(await response.json());
		return (
			result.success &&
			result.data.action === config.action &&
			result.data.hostname === config.hostname
		);
	} catch {
		return false;
	}
}
