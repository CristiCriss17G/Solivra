import type { createAuth } from '#lib/server/auth/index.js';

type Auth = ReturnType<typeof createAuth>;
type AuthSession = Auth['$Infer']['Session'];

declare global {
	namespace App {
		interface Locals {
			auth?: Auth;
			session?: AuthSession['session'];
			user?: AuthSession['user'];
		}
	}
}

export {};
