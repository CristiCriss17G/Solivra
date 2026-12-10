export default {
	async scheduled(_event: ScheduledEvent, _env: Env, _ctx: ExecutionContext) {
		// Runs when scheduled triggers are configured in cloudflare.config.ts.
		console.log('Scheduled trigger fired at', new Date().toISOString());
	}
};
