import 'dotenv/config';
import { eq, sql, inArray } from 'drizzle-orm';
import { getDb } from '../src/db';
import { tenders as tendersTable, sources as sourcesTable } from '../src/db/schema';
import { orchestrator } from '../src/scrapers/orchestrator';
import { matchKeywords } from '../src/scrapers/utils';

async function main() {
  const db = getDb();
  console.log('=== 1. Purging fake/unverified/non-cyber rows in Neon ===');

  const existing = await db.select().from(tendersTable);
  const toDeleteIds: string[] = [];

  for (const row of existing) {
    const meta = (row.rawMetadata || {}) as Record<string, any>;
    const src = meta.source || meta.portal || '';
    const refC = String(meta.refConsultation || '');
    const m = matchKeywords(row.title);

    // Delete seeded/fake placeholders, invalid short refConsultation (< 6 digits), or false positives
    const isFakeSeed =
      src === 'pmmp-direct' ||
      src === 'PMMP' ||
      !refC ||
      refC.length < 6 ||
      ['1054321', '1051226', '1048890', '1055002', '1052140', '432026', '882026', '122026'].includes(refC);

    if (isFakeSeed || m.relevanceScore <= 0 || m.matchedKeywords.length === 0) {
      toDeleteIds.push(row.id);
      console.log(`  - Removing invalid/stale row: [${row.externalRef}] refC=${refC || 'none'} | ${row.title.slice(0, 50)}`);
    }
  }

  if (toDeleteIds.length > 0) {
    await db.delete(tendersTable).where(inArray(tendersTable.id, toDeleteIds));
    console.log(`Deleted ${toDeleteIds.length} fake/stale/excluded rows.`);
  }

  console.log('\n=== 2. Running live enriched PMMP scraper & syncing Neon ===');
  const outcome = await orchestrator.runSource('pmmp');
  console.log(`Scraped ${outcome.result.itemsFound} live PMMP tenders in ${outcome.result.durationMs}ms.`);
  console.log(`Upserted ${outcome.newTenders.length} tenders (errors: ${outcome.result.error || 'none'}).`);

  // Also ensure source total count is exact
  const [pmmpSource] = await db.select().from(sourcesTable).where(eq(sourcesTable.slug, 'pmmp')).limit(1);
  if (pmmpSource) {
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)` })
      .from(tendersTable)
      .where(eq(tendersTable.sourceId, pmmpSource.id));
    await db
      .update(sourcesTable)
      .set({ itemsIndexed: Number(count), updatedAt: sql`NOW()` })
      .where(eq(sourcesTable.id, pmmpSource.id));
    console.log(`Final verified PMMP tender count in Neon: ${count}`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Sync failed:', err);
    process.exit(1);
  });
