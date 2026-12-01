import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { tenders as tendersTable } from '@/db/schema';
import { apiSuccess, apiError } from '@/lib/http';
import { evaluateTenderCompatibility } from '@/lib/compatibilityScorer';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id) {
    return apiError('VALIDATION_ERROR', 'Missing tender ID', 400);
  }

  let cpsText = '';
  try {
    const body = await request.json();
    if (typeof body?.cpsText === 'string') {
      cpsText = body.cpsText;
    }
  } catch {
    // Allow empty body to audit using tender title & metadata alone
  }

  const db = getDb();
  const [tender] = await db
    .select()
    .from(tendersTable)
    .where(eq(tendersTable.id, id))
    .limit(1);

  if (!tender) {
    return apiError('NOT_FOUND', "Appel d'offres non trouvé", 404);
  }

  const audit = evaluateTenderCompatibility({
    title: tender.title,
    cpsText,
    baseScore: tender.relevanceScore,
  });

  return apiSuccess({
    tenderId: tender.id,
    externalRef: tender.externalRef,
    audit,
  });
}
