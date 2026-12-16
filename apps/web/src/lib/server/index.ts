import { and, lte } from 'drizzle-orm';

import { finishEntityDeletions } from './anaf/entity-deletion.js';
import { expireInvoices } from './anaf/invoice-disposal.js';
import { readAnafSyncConfig } from './anaf/sync-config.js';
import { runScheduledSync } from './anaf/sync.js';
import { createDatabaseAccessor } from './db/database.js';
import { accountInvitation } from './db/engagement.schema.js';
import { deliverInvoiceEmails } from './email/invoice-notifications.js';
import { readEmailConfig } from './email/transactional.js';
import { readPushConfig } from './push/config.js';
import { deliverInvoicePush, pruneInvoicePushEvents } from './push/deliver.js';
import { anafSyncCron, invoiceExpiryCron } from './schedules.js';

const getDb = createDatabaseAccessor({ logger: false });

export default {
	async scheduled(controller: ScheduledController, env: Env) {
		const time = {
			executedAt: new Date().toISOString(),
			scheduledAt: new Date(controller.scheduledTime).toISOString()
		};
		switch (controller.cron) {
			case anafSyncCron: {
				controller.noRetry();
				console.info('Cron de sincronizare SPV pornit', time);
				const config = readAnafSyncConfig(env);
				const db = getDb(env.DB);
				if (config) {
					const result = await runScheduledSync(db, env.FILES, config);
					console.info(`${result.imported} facturi preluate din SPV`, { ...time, ...result });
				} else console.warn('Sincronizarea SPV nu are configurația necesară', time);
				const push = readPushConfig(env);
				const email = readEmailConfig(env);
				const deliveries = await Promise.allSettled([
					push ? deliverInvoicePush(db, push) : undefined,
					email ? deliverInvoiceEmails(db, { ...email, binding: env.EMAIL }) : 0
				]);
				const [pushResult, emailResult] = deliveries;
				if (pushResult?.status === 'rejected')
					console.warn('Trimiterea notificărilor push va fi reluată', time);
				if (emailResult?.status === 'fulfilled')
					console.info(`${emailResult.value} notificări trimise prin e-mail`, time);
				else console.warn('Trimiterea notificărilor prin e-mail va fi reluată', time);
				break;
			}
			case invoiceExpiryCron: {
				console.info('Cron de curățare a facturilor pornit', time);
				const db = getDb(env.DB);
				const expiry = await expireInvoices(db, env.FILES);
				console.info(`${expiry.expired} facturi expirate șterse`, { ...time, ...expiry });
				const removal = await finishEntityDeletions(db, env.FILES);
				console.info(`${removal.entities} entități și ${removal.invoices} facturi șterse`, {
					...time,
					...removal
				});
				await pruneInvoicePushEvents(db);
				const now = Date.now();
				await db
					.delete(accountInvitation)
					.where(
						and(lte(accountInvitation.expiresAt, now), lte(accountInvitation.sentAt, now - 60_000))
					);
				break;
			}
		}
	}
};
