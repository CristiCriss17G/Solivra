import { expireInvoices } from './anaf/invoice-disposal.js';
import { readAnafSyncConfig } from './anaf/sync-config.js';
import { runScheduledSync } from './anaf/sync.js';
import { createDatabaseAccessor } from './db/database.js';
import { readPushConfig } from './push/config.js';
import { deliverInvoicePush, pruneInvoicePushEvents } from './push/deliver.js';
import { anafSyncCron, invoiceExpiryCron } from './schedules.js';

const getDb = createDatabaseAccessor({ logger: false });

export default {
	async scheduled(controller: ScheduledController, env: Env) {
		switch (controller.cron) {
			case anafSyncCron: {
				controller.noRetry();
				const config = readAnafSyncConfig(env);
				const db = getDb(env.DB);
				if (config) await runScheduledSync(db, env.FILES, config);
				else console.warn('Scheduled ANAF sync skipped because its configuration is unavailable');
				const push = readPushConfig(env);
				if (push) await deliverInvoicePush(db, push);
				break;
			}
			case invoiceExpiryCron:
				await expireInvoices(getDb(env.DB), env.FILES);
				await pruneInvoicePushEvents(getDb(env.DB));
				break;
		}
	}
};
