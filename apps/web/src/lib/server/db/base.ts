import { sql } from 'drizzle-orm';
import { integer } from 'drizzle-orm/sqlite-core';

/** Five decimal places for persisted ratios and exchange rates. */
export const SCALED_RATE_FACTOR = 100_000;

type ArchivedTimestampColumn = { archivedAt: ReturnType<typeof archivedAt> };

type DeletedTimestampColumn = { deletedAt: ReturnType<typeof deletedAt> };

type StandardTimestampColumns = {
	createdAt: ReturnType<typeof createdAt>;
	updatedAt: ReturnType<typeof updatedAt>;
};
type TimestampOptions = {
	archived?: boolean;
	deleted?: boolean;
};
export function idPrimaryKey() {
	return integer('id').primaryKey({ autoIncrement: true });
}
export function timestamps(): StandardTimestampColumns;
export function timestamps(options: {
	archived: true;
	deleted?: false;
}): ArchivedTimestampColumn & StandardTimestampColumns;
export function timestamps(options: {
	archived?: false;
	deleted: true;
}): DeletedTimestampColumn & StandardTimestampColumns;
export function timestamps(options: {
	archived: true;
	deleted: true;
}): ArchivedTimestampColumn & DeletedTimestampColumn & StandardTimestampColumns;
export function timestamps({ archived = false, deleted = false }: TimestampOptions = {}) {
	return {
		createdAt: createdAt(),
		updatedAt: updatedAt(),
		...(deleted && {
			deletedAt: deletedAt()
		}),
		...(archived && {
			archivedAt: archivedAt()
		})
	};
}
function archivedAt() {
	return integer('archived_at', { mode: 'timestamp_ms' });
}
function createdAt() {
	return integer('created_at', { mode: 'timestamp_ms' })
		.notNull()
		.default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`);
}
function deletedAt() {
	return integer('deleted_at', { mode: 'timestamp_ms' });
}
function updatedAt() {
	return integer('updated_at', { mode: 'timestamp_ms' })
		.notNull()
		.default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
		.$onUpdate(() => new Date());
}
