import type { Database } from '../db/database.js';
import type { AnafRequest } from './storage.js';

import {
	AnafApiError,
	anafDownloadId,
	downloadMessage,
	invoiceDirection,
	type listMessages
} from './client.js';
import {
	collectInvoiceArchive,
	InvoiceArchiveError,
	parseInvoiceArchive
} from './invoice-archive.js';
import { importedMessageIds, type InvoiceScope, saveInvoice } from './invoice-storage.js';

export const invoiceBatchLimit = 10;

export type BatchFailure =
	| 'import_storage'
	| 'invoice_not_listed'
	| AnafApiError['reason']
	| InvoiceArchiveError['reason'];
export type BatchOutcome =
	| { id: string; reason: BatchFailure; status: 'failed' }
	| { id: string; status: 'existing' | 'imported' };
type Message = Awaited<ReturnType<typeof listMessages>>[number];

export function batchFailure(error: unknown): BatchFailure {
	if (error instanceof AnafApiError || error instanceof InvoiceArchiveError) return error.reason;
	return 'import_storage';
}

export async function importInvoiceBatch(
	db: Database,
	files: R2Bucket,
	scope: InvoiceScope,
	request: AnafRequest,
	ids: string[],
	messages: Message[]
) {
	const imported = await importedMessageIds(db, scope.entityId, [
		...new Set([...messages.map(({ id }) => id), ...ids])
	]);
	const byId = new Map(messages.map((message) => [message.id, message]));
	const outcomes: BatchOutcome[] = [];
	let paused: BatchFailure | undefined;
	for (const id of ids) {
		const direction = invoiceDirection(byId.get(id)?.tip);
		if (imported.has(id)) {
			outcomes.push({ id, status: 'existing' });
			continue;
		}
		if (!direction || paused) {
			outcomes.push({ id, reason: paused ?? 'invoice_not_listed', status: 'failed' });
			continue;
		}
		try {
			const created = await importVerifiedInvoice(db, files, scope, request, id, direction);
			imported.add(id);
			outcomes.push({ id, status: created ? 'imported' : 'existing' });
		} catch (error) {
			const reason = batchFailure(error);
			outcomes.push({ id, reason, status: 'failed' });
			if (reason === 'rate_limit' || reason === 'token_rejected' || reason === 'unavailable')
				paused = reason;
		}
	}
	return { messages: markImported(messages, imported), outcomes };
}

export async function importVerifiedInvoice(
	db: Database,
	files: R2Bucket,
	scope: InvoiceScope,
	request: AnafRequest,
	id: string,
	direction: 'received' | 'sent',
	{ notify = false, timeout }: { notify?: boolean; timeout?: number } = {}
) {
	return saveInvoice(
		db,
		files,
		{ ...scope, messageId: id },
		direction,
		await readInvoiceDocument(request, scope.environment, id, timeout),
		notify
	);
}

export async function listImportableMessages(
	db: Database,
	entityId: string | undefined,
	messages: Message[]
) {
	if (!entityId) {
		return messages.map((message) => ({ ...message, canImport: false, imported: false }));
	}
	return markImported(
		messages,
		await importedMessageIds(
			db,
			entityId,
			messages.map(({ id }) => id)
		)
	);
}

export async function readInvoiceDocument(
	request: AnafRequest,
	environment: InvoiceScope['environment'],
	id: string,
	timeout?: number
) {
	const stream = await request((token) => downloadMessage(token, environment, id, timeout));
	let bytes: Awaited<ReturnType<typeof collectInvoiceArchive>>;
	try {
		bytes = await collectInvoiceArchive(stream);
	} catch (error) {
		if (error instanceof InvoiceArchiveError) throw error;
		throw new AnafApiError('unavailable');
	}
	return { ...parseInvoiceArchive(bytes), bytes };
}

function markImported(messages: Message[], imported: Set<string>) {
	return messages.map((message) => ({
		...message,
		canImport:
			Boolean(invoiceDirection(message.tip)) && anafDownloadId.safeParse(message.id).success,
		imported: imported.has(message.id)
	}));
}
