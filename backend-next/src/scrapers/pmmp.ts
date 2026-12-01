import * as cheerio from 'cheerio';
import { IScraper, ScraperResult, ScrapedTender } from './types';
import { cleanText, parseMoroccanDate, matchKeywords } from './utils';

const PMMP_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'fr,fr-FR;q=0.9,en;q=0.8',
};

function parseBudgetNumeric(raw?: string | null): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/\s+/g, '').replace(/,/g, '.').replace(/[^\d.]/g, '');
  const val = parseFloat(cleaned);
  return isNaN(val) || val <= 0 ? null : val;
}

export class PMMPScraper implements IScraper {
  slug = 'pmmp';
  name = 'Portail Marocain des Marchés Publics (PMMP)';
  baseUrl = 'https://www.marchespublics.gov.ma';

  private cookieHeader = '';

  private async fetchWithSession(url: string, init?: RequestInit): Promise<Response> {
    const headers: Record<string, string> = {
      ...PMMP_HEADERS,
      ...(init?.headers as Record<string, string> | undefined),
    };
    if (this.cookieHeader) {
      headers['Cookie'] = this.cookieHeader;
    }

    const res = await fetch(url, {
      ...init,
      headers,
      signal: init?.signal || AbortSignal.timeout(12000),
    });

    const setCookies =
      typeof (res.headers as any).getSetCookie === 'function'
        ? (res.headers as any).getSetCookie()
        : res.headers.get('set-cookie')
        ? [res.headers.get('set-cookie') as string]
        : [];
    if (setCookies.length > 0) {
      const pairs = setCookies.map((c: string) => c.split(';')[0].trim()).filter(Boolean);
      if (pairs.length > 0) {
        this.cookieHeader = pairs.join('; ');
      }
    }

    return res;
  }

  private async searchKeywordUpTo50(kw: string): Promise<string | null> {
    const searchUrl = `${this.baseUrl}/index.php?page=entreprise.EntrepriseAdvancedSearch&searchAnnCons&keyWord=${encodeURIComponent(
      kw
    )}`;

    const res1 = await this.fetchWithSession(searchUrl);
    if (!res1.ok) return null;
    const html1 = await res1.text();
    const $1 = cheerio.load(html1);
    const boxes1 = $1('div.generalBox');

    const selName = $1('select[id*="listePageSizeTop"]').attr('name');
    const pradoState = $1('input[name="PRADO_PAGESTATE"]').attr('value');
    const formAction = $1('form').attr('action');

    if (boxes1.length === 10 && selName && pradoState) {
      const postUrl = formAction
        ? formAction.startsWith('http')
          ? formAction
          : `${this.baseUrl}/${formAction.replace(/^\//, '')}`
        : searchUrl;

      const body = new URLSearchParams({
        PRADO_PAGESTATE: pradoState,
        PRADO_POSTBACK_TARGET: selName,
        [selName]: '50',
      });

      try {
        const res2 = await this.fetchWithSession(postUrl, {
          method: 'POST',
          body: body.toString(),
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Referer: searchUrl,
            Origin: this.baseUrl,
          },
        });
        if (res2.ok) {
          const html2 = await res2.text();
          const $2 = cheerio.load(html2);
          if ($2('div.generalBox').length > boxes1.length) {
            return html2;
          }
        }
      } catch {
        // Fallback to first 10 results cleanly
      }
    }

    return html1;
  }

  private async enrichFromDetailPage(
    refConsultation: string,
    orgAcronyme: string,
    fallback: {
      ref: string | null;
      title: string;
      clientName: string;
      deadline: Date | null;
      directUrl: string;
      dceUrl: string;
    }
  ): Promise<ScrapedTender> {
    const detailUrl = `${this.baseUrl}/?page=entreprise.EntrepriseDetailsConsultation&refConsultation=${refConsultation}&orgAcronyme=${orgAcronyme}`;

    let title = fallback.title;
    let clientName = fallback.clientName;
    let externalRef = fallback.ref;
    let publicationDate: Date | null = null;
    let deadline = fallback.deadline;
    let category = 'Cybersécurité & IT';
    let status = 'open';

    let estimationTTC: string | null = null;
    let estimationNumeric: number | null = null;
    let cautionProvisoire: string | null = null;
    let typeProcedure: string | null = null;
    let modePassation: string | null = null;
    let lieuExecution: string | null = null;
    let lieuOuverturePlis: string | null = null;
    let modalitesReponse: string | null = null;
    let domaines: string | null = null;
    let contactNom: string | null = null;
    let contactEmail: string | null = null;
    let contactTel: string | null = null;
    let contactFax: string | null = null;
    let qualifications: string | null = null;
    let agrements: string | null = null;
    let publicationDateRaw: string | null = null;
    let deadlineRaw: string | null = null;
    const pieces: string[] = [];

    try {
      const resp = await this.fetchWithSession(detailUrl, {
        signal: AbortSignal.timeout(10000),
      });
      if (resp.ok) {
        const html = await resp.text();
        if (html.length > 5000 && !html.includes("n'existe pas")) {
          const $ = cheerio.load(html);
          const getSummary = (suffix: string) =>
            cleanText(
              $(`[id$="idEntrepriseConsultationSummary_${suffix}"]`).first().text()
            );

          const refDet = getSummary('reference');
          if (refDet) externalRef = refDet;

          const objDet = getSummary('objet');
          if (objDet && objDet.length > 5) title = objDet;

          const buyerDet = getSummary('entiteAchat');
          if (buyerDet) clientName = buyerDet;

          const pubRaw = getSummary('dateMiseEnLigne');
          if (pubRaw) {
            publicationDateRaw = pubRaw;
            const parsedPub = parseMoroccanDate(pubRaw);
            if (parsedPub) publicationDate = parsedPub;
          }

          const dlRaw = getSummary('dateHeureLimiteRemisePlis');
          if (dlRaw) {
            deadlineRaw = dlRaw;
            const parsedDl = parseMoroccanDate(dlRaw);
            if (parsedDl) deadline = parsedDl;
          }

          const catDet = getSummary('categoriePrincipale');
          if (catDet) category = catDet;

          const cautDet = getSummary('cautionProvisoire');
          if (cautDet && !cautDet.startsWith('-')) {
            cautionProvisoire = cautDet;
          }

          const estText = $(
            '[id$="idReferentielZoneText_RepeaterReferentielZoneText_ctl0_panelReferentielZoneText"]'
          )
            .first()
            .text();
          if (estText) {
            const mEst = estText.match(/:\s*([\d\s,\.]+)/);
            if (mEst && mEst[1]) {
              const rawNum = mEst[1].trim();
              estimationNumeric = parseBudgetNumeric(rawNum);
              if (estimationNumeric) {
                estimationTTC = `${rawNum} MAD`;
              }
            }
          }

          typeProcedure = getSummary('typeProcedure') || null;
          const mp = getSummary('modePassation').replace(/^\|\s*/, '').trim();
          modePassation = mp || null;
          lieuExecution = getSummary('lieuxExecutions') || null;
          lieuOuverturePlis = getSummary('lieuOuverturePlis') || null;
          modalitesReponse = getSummary('modalitesReponse') || null;
          domaines = getSummary('domainesActiviteComplet') || null;
          contactNom = getSummary('contactAdministratif') || null;
          contactEmail = getSummary('email') || null;
          contactTel = getSummary('telephone') || null;
          contactFax = getSummary('telecopieur') || null;

          const q = getSummary('qualification');
          qualifications = q && q !== '-' ? q : null;
          const a = getSummary('agrements');
          agrements = a && a !== '-' ? a : null;

          $('#ctl0_CONTENU_PAGE_panelPieces a').each((_, el) => {
            const pTxt = cleanText($(el).text());
            if (pTxt && !pTxt.toLowerCase().includes('voir plus')) {
              pieces.push(pTxt);
            }
          });
        }
      }
    } catch {
      // Retain listing values gracefully if detail request times out
    }

    const lowTitle = title.toLowerCase();
    if (lowTitle.includes('avis de report') || lowTitle.includes('report de la date')) {
      status = 'postponed';
    } else if (
      lowTitle.includes('rectificatif') ||
      lowTitle.includes('modificatif') ||
      lowTitle.includes('erratum')
    ) {
      status = 'amended';
    } else if (lowTitle.includes('annulé') || lowTitle.includes('annulation')) {
      status = 'cancelled';
    }

    const match = matchKeywords(title);

    return {
      externalRef,
      title,
      clientName,
      clientNormalized: clientName.toUpperCase().slice(0, 50),
      category,
      publicationDate,
      deadline,
      directUrl: fallback.directUrl,
      status,
      rawMetadata: {
        source: 'pmmp-live',
        refConsultation,
        orgAcronyme,
        dceUrl: fallback.dceUrl,
        matchedKeywords: match.matchedKeywords,
        relevanceScore: match.relevanceScore,
        isHighPriority: match.isHighPriority,
        estimationTTC,
        estimationNumeric,
        cautionProvisoire,
        typeProcedure,
        modePassation,
        lieuExecution,
        lieuOuverturePlis,
        modalitesReponse,
        domaines,
        contactNom,
        contactEmail,
        contactTel,
        contactFax,
        qualifications,
        agrements,
        pieces,
        publicationDateRaw,
        deadlineRaw,
      },
    };
  }

  async scrape(options?: { keywords?: string[] }): Promise<ScraperResult> {
    const startTime = Date.now();
    const candidates: Array<{
      refConsultation: string;
      orgAcronyme: string;
      ref: string | null;
      title: string;
      clientName: string;
      deadline: Date | null;
      directUrl: string;
      dceUrl: string;
    }> = [];
    const seenRefs = new Set<string>();
    let errorMsg: string | null = null;

    try {
      await this.fetchWithSession(`${this.baseUrl}/pmmp/`, {
        signal: AbortSignal.timeout(8000),
      });
    } catch (err: any) {
      errorMsg = err?.message || 'PMMP session initialization error';
    }

    const searchKeywords = options?.keywords || [
      'cyber',
      'securite',
      'firewall',
      'pare-feu',
      'soc',
      'siem',
      'edr',
      'dlp',
      'audit',
      'sauvegarde',
      "systeme d'information",
      'antivirus',
      'iam',
      'pam',
      'waf',
      'datacenter',
      'fortinet',
      'palo alto',
      'sophos',
      '05-20',
      'protection des donnees',
      'protection des bases',
    ];

    const batchSize = 4;
    for (let i = 0; i < searchKeywords.length; i += batchSize) {
      const batch = searchKeywords.slice(i, i + batchSize);
      await Promise.allSettled(
        batch.map(async (kw) => {
          try {
            const html = await this.searchKeywordUpTo50(kw);
            if (!html) return;
            const $ = cheerio.load(html);

            $('div.generalBox, div.card, tr.result-row').each((_, el) => {
              const $el = $(el);
              const ref =
                cleanText($el.find('span[id*="_referencem"], .reference, td.ref').text()) || null;
              const rawTitle = cleanText(
                $el.find('div.p-objet, .objet, a.title, td.title').text()
              ).replace(/^Objet\s*:\s*/i, '');

              const buyerRaw = cleanText($el.find('div.title.p-card div, .buyer-name, td.buyer').text());
              const clientName =
                buyerRaw.replace(/^(?:[\s\S]*?)Acheteur public\s*:\s*/i, '').trim() ||
                'Organisme Public Marocain';

              const dateText = cleanText($el.find('.limita.p-card, .deadline, td.deadline').first().text());
              const deadline = parseMoroccanDate(dateText);

              const href =
                $el.find('a[href*="EntrepriseDetailsConsultation"], a[href*="refConsultation"]').attr('href') ||
                '';

              const refMatch = href.match(/refConsultation=([0-9]+)/);
              const orgMatch = href.match(/orgAcronyme=([A-Za-z0-9_\-]+)/);
              const refConsultation = refMatch ? refMatch[1] : '';
              const orgAcronyme = orgMatch ? orgMatch[1] : '';

              if (!refConsultation) return;

              const directUrl = `${this.baseUrl}/?page=entreprise.EntrepriseDetailsConsultation&refConsultation=${refConsultation}&orgAcronyme=${orgAcronyme}`;
              const dceUrl = `${this.baseUrl}/index.php?page=entreprise.EntrepriseDemandeTelechargementDce&refConsultation=${refConsultation}&orgAcronyme=${orgAcronyme}`;

              const match = matchKeywords(rawTitle);
              if (
                rawTitle.length > 5 &&
                match.relevanceScore > 0 &&
                match.matchedKeywords.length > 0 &&
                !seenRefs.has(refConsultation)
              ) {
                seenRefs.add(refConsultation);
                candidates.push({
                  refConsultation,
                  orgAcronyme,
                  ref,
                  title: rawTitle,
                  clientName,
                  deadline,
                  directUrl,
                  dceUrl,
                });
              }
            });
          } catch (err: any) {
            errorMsg = err?.message || 'PMMP query failure';
          }
        })
      );
    }

    const tenders: ScrapedTender[] = [];
    for (let i = 0; i < candidates.length; i += 5) {
      const slice = candidates.slice(i, i + 5);
      const settled = await Promise.allSettled(
        slice.map((c) => this.enrichFromDetailPage(c.refConsultation, c.orgAcronyme, c))
      );
      for (const r of settled) {
        if (r.status === 'fulfilled') {
          tenders.push(r.value);
        }
      }
    }

    return {
      sourceSlug: this.slug,
      sourceName: this.name,
      tenders,
      itemsFound: tenders.length,
      durationMs: Date.now() - startTime,
      error: tenders.length === 0 ? errorMsg : null,
    };
  }
}
