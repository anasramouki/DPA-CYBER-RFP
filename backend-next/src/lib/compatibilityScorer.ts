/**
 * Motor de Scoring & Matrice d'Exclusion Métier DPA
 * Évalue la compatibilité technique réelle des 5 solutions DPA (NOC, SOC, EDR, DLP, PAM)
 * face aux clauses du CPS / RC avec règles dures et kill-switches déterministes.
 */

export type SolutionKey = 'NOC' | 'SOC' | 'EDR' | 'DLP' | 'PAM';

export type SolutionAuditStatus =
  | 'COMPATIBLE'
  | 'ELIMINEE - CRITÈRE GARTNER/FORRESTER'
  | 'ELIMINEE - AGENT UNIQUE EXIGÉ'
  | 'ELIMINEE - ON-PREMISE STRICT';

export type GlobalDecision = 'GO' | 'GO_SOUS_RESERVE' | 'GO_PARTIEL_LOT_ELIGIBLE' | 'NO_GO_BLOQUANT';

export interface SolutionConstraintSpec {
  key: SolutionKey;
  label: string;
  vendor: string;
  gartnerMQCompatible: boolean;
  forresterWaveCompatible: boolean;
  requiresCloudSaasOnly: boolean;
  supportsAirGappedOnPremise: boolean;
  supportsMoroccanSovereignHostingOnly: boolean;
  supportsSingleAgentEdRPlusDlpSameVendor: boolean;
  licensingAndArchFocusOnly: boolean;
  detectionKeywords: string[];
}

export const SOLUTION_CAPABILITIES_AND_CONSTRAINTS: Record<SolutionKey, SolutionConstraintSpec> = {
  NOC: {
    key: 'NOC',
    label: 'NOC / RMM',
    vendor: 'N-able',
    gartnerMQCompatible: false,
    forresterWaveCompatible: false,
    requiresCloudSaasOnly: true,
    supportsAirGappedOnPremise: false,
    supportsMoroccanSovereignHostingOnly: false,
    supportsSingleAgentEdRPlusDlpSameVendor: true,
    licensingAndArchFocusOnly: false,
    detectionKeywords: [
      'noc',
      'rmm',
      'n-able',
      'supervision infrastructure',
      'supervision reseau',
      'supervision réseau',
      'monitoring infrastructure',
      'hypervision',
    ],
  },
  SOC: {
    key: 'SOC',
    label: 'SOC / SIEM',
    vendor: 'Defense.com',
    gartnerMQCompatible: false,
    forresterWaveCompatible: false,
    requiresCloudSaasOnly: true,
    supportsAirGappedOnPremise: false,
    supportsMoroccanSovereignHostingOnly: false,
    supportsSingleAgentEdRPlusDlpSameVendor: true,
    licensingAndArchFocusOnly: false,
    detectionKeywords: [
      'soc',
      'siem',
      'defense.com',
      'supervision des événements de sécurité',
      'supervision des evenements de securite',
      'centre de surveillance',
      'infogérance sécurité',
      'infogerance securite',
      'mdr',
      'soar',
    ],
  },
  EDR: {
    key: 'EDR',
    label: 'EDR / XDR',
    vendor: 'SentinelOne',
    gartnerMQCompatible: true,
    forresterWaveCompatible: true,
    requiresCloudSaasOnly: false,
    supportsAirGappedOnPremise: true,
    supportsMoroccanSovereignHostingOnly: true,
    supportsSingleAgentEdRPlusDlpSameVendor: false,
    licensingAndArchFocusOnly: false,
    detectionKeywords: [
      'edr',
      'xdr',
      'epp',
      'sentinelone',
      'endpoint',
      'protection des terminaux',
      'antivirus',
      'poste de travail',
    ],
  },
  DLP: {
    key: 'DLP',
    label: 'DLP',
    vendor: 'Forcepoint',
    gartnerMQCompatible: true,
    forresterWaveCompatible: true,
    requiresCloudSaasOnly: false,
    supportsAirGappedOnPremise: true,
    supportsMoroccanSovereignHostingOnly: true,
    supportsSingleAgentEdRPlusDlpSameVendor: false,
    licensingAndArchFocusOnly: false,
    detectionKeywords: [
      'dlp',
      'forcepoint',
      'fuite des données',
      'fuite de données',
      'fuites de données',
      'fuite de donnees',
      'classification des données',
      'classification des donnees',
      'data loss prevention',
      'protection des données',
    ],
  },
  PAM: {
    key: 'PAM',
    label: 'PAM',
    vendor: 'BeyondTrust',
    gartnerMQCompatible: true,
    forresterWaveCompatible: true,
    requiresCloudSaasOnly: false,
    supportsAirGappedOnPremise: true,
    supportsMoroccanSovereignHostingOnly: true,
    supportsSingleAgentEdRPlusDlpSameVendor: true,
    licensingAndArchFocusOnly: true,
    detectionKeywords: [
      'pam',
      'beyondtrust',
      'accès à privilèges',
      'acces a privileges',
      'accès à hauts privilèges',
      'acces a hauts privileges',
      'gestion des accès',
      'bastion',
      'privileged access',
    ],
  },
};

export interface SolutionEvaluation {
  solution: SolutionKey;
  label: string;
  vendor: string;
  status: SolutionAuditStatus;
  eliminated: boolean;
  reason: string | null;
  excerpt: string | null;
  articleRef: string | null;
  advisoryNotes: string[];
}

export interface CompatibilityAuditResult {
  score: number;
  decision: GlobalDecision;
  alerte_eliminatoire: boolean;
  motif: string | null;
  hasIndependentLots: boolean;
  detectedSolutions: SolutionEvaluation[];
  allCheckedClauses: {
    gartnerOrForrester: boolean;
    singleAgentEdRPlusDlp: boolean;
    strictOnPremiseOrAirGapped: boolean;
    strictMoroccanSovereignty: boolean;
  };
}

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function extractExcerptAndArticle(
  rawText: string,
  patterns: RegExp[]
): { excerpt: string | null; articleRef: string | null } {
  if (!rawText) return { excerpt: null, articleRef: null };
  const sentences = rawText.split(/(?<=[\.\!\?\n;])\s+/);
  for (const pat of patterns) {
    const idx = sentences.findIndex((s) => pat.test(normalizeForMatch(s)));
    if (idx !== -1) {
      const sentence = sentences[idx].trim();
      // Search current or previous sentence for Article reference
      const windowText = [sentences[Math.max(0, idx - 1)], sentence].join(' ');
      const artMatch = windowText.match(/(?:article|art\.?)\s*(?:n°\s*)?(\d+(?:\.\d+)*)/i);
      return {
        excerpt: sentence.length > 260 ? sentence.slice(0, 257) + '...' : sentence,
        articleRef: artMatch ? `Article ${artMatch[1]}` : null,
      };
    }
  }
  return { excerpt: null, articleRef: null };
}

function detectSolutionMention(normalizedText: string, spec: SolutionConstraintSpec): boolean {
  return spec.detectionKeywords.some((kw) => {
    const normKw = normalizeForMatch(kw);
    if (normKw.length <= 4) {
      const escaped = normKw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(?:^|[\\s,;:'"()/\\-])${escaped}(?:$|[\\s,;:'"()/\\-])`, 'i').test(
        normalizedText
      );
    }
    return normalizedText.includes(normKw);
  });
}

export function evaluateTenderCompatibility(input: {
  title: string;
  cpsText?: string | null;
  baseScore?: number;
}): CompatibilityAuditResult {
  const fullRawText = [input.title, input.cpsText || ''].filter(Boolean).join('\n');
  const normText = normalizeForMatch(fullRawText);

  // 1. Detect independent lots (e.g. Lot 1, Lot 2)
  const lotMatches = normText.match(/\blot\s*(?:n[°o]?\s*)?(\d+)/g) || [];
  const uniqueLots = new Set(lotMatches.map((l) => l.replace(/\D+/g, '')));
  const hasIndependentLots = uniqueLots.size > 1;

  // 2. Detect hard-rule triggers in CPS / RC
  const gartnerPatterns = [/\bgartner\b/i, /\bforrester\b/i, /\bmagic\s+quadrant\b/i, /\bforrester\s+wave\b/i];
  const gartnerOrForrester = gartnerPatterns.some((p) => p.test(normText));
  const gartnerEvidence = gartnerOrForrester
    ? extractExcerptAndArticle(fullRawText, gartnerPatterns)
    : { excerpt: null, articleRef: null };

  const singleAgentPatterns = [
    /agent\s+unique/i,
    /single\s+agent/i,
    /editeur\s+unique\s+pour\s+l['’]?ensemble/i,
    /meme\s+editeur/i,
    /console\s+unique\s+native/i,
    /un\s+seul\s+agent\s+natif/i,
    /agent\s+natif\s+combin/i,
    /fusionn\w*\s+edr\s*\+?\s*dlp/i,
  ];
  const singleAgentEdRPlusDlp = singleAgentPatterns.some((p) => p.test(normText));
  const singleAgentEvidence = singleAgentEdRPlusDlp
    ? extractExcerptAndArticle(fullRawText, singleAgentPatterns)
    : { excerpt: null, articleRef: null };

  const onPremAirGapPatterns = [
    /100\s*%\s*on[-\s]?premise/i,
    /exclusivement\s+on[-\s]?premise/i,
    /air[-\s]?gapped/i,
    /deconnecte\s+d['’]?internet/i,
    /sans\s+connexion\s+cloud/i,
    /heberge\s+exclusivement\s+en\s+interne/i,
    /interdisant\s+le\s+saas/i,
  ];
  const strictOnPremiseOrAirGapped = onPremAirGapPatterns.some((p) => p.test(normText));
  const onPremEvidence = strictOnPremiseOrAirGapped
    ? extractExcerptAndArticle(fullRawText, onPremAirGapPatterns)
    : { excerpt: null, articleRef: null };

  const sovereigntyPatterns = [
    /territoire\s+marocain/i,
    /heberge\s+physiquement\s+au\s+maroc/i,
    /souverainete\s+nationale\s+stricte/i,
    /donnees\s+hebergees\s+au\s+maroc/i,
    /interdisant\s+(?:le\s+)?saas\s+international/i,
    /cloud\s+souverain\s+marocain/i,
  ];
  const strictMoroccanSovereignty = sovereigntyPatterns.some((p) => p.test(normText));
  const sovereigntyEvidence = strictMoroccanSovereignty
    ? extractExcerptAndArticle(fullRawText, sovereigntyPatterns)
    : { excerpt: null, articleRef: null };

  // 3. Evaluate each of the 5 DPA solutions mentioned in title / CPS
  const evaluations: SolutionEvaluation[] = [];
  let gartnerEliminated = false;
  let singleAgentEliminated = false;
  let onPremEliminated = false;

  const detectedKeys = (Object.keys(SOLUTION_CAPABILITIES_AND_CONSTRAINTS) as SolutionKey[]).filter((k) =>
    detectSolutionMention(normText, SOLUTION_CAPABILITIES_AND_CONSTRAINTS[k])
  );

  for (const key of detectedKeys) {
    const spec = SOLUTION_CAPABILITIES_AND_CONSTRAINTS[key];
    let status: SolutionAuditStatus = 'COMPATIBLE';
    let eliminated = false;
    let reason: string | null = null;
    let excerpt: string | null = null;
    let articleRef: string | null = null;
    const advisoryNotes: string[] = [];

    // Kill-Switch 1: Gartner / Forrester for N-able (NOC) & Defense.com (SOC)
    if ((key === 'NOC' || key === 'SOC') && gartnerOrForrester) {
      status = 'ELIMINEE - CRITÈRE GARTNER/FORRESTER';
      eliminated = true;
      gartnerEliminated = true;
      reason = `Exigence Gartner/Forrester non couverte par l'éditeur ${spec.vendor}`;
      excerpt = gartnerEvidence.excerpt;
      articleRef = gartnerEvidence.articleRef;
    }
    // Kill-Switch 2: Strict On-Premise / Air-Gapped / Moroccan Sovereignty for NOC & SOC
    else if (key === 'NOC' && strictOnPremiseOrAirGapped) {
      status = 'ELIMINEE - ON-PREMISE STRICT';
      eliminated = true;
      onPremEliminated = true;
      reason = `Déploiement 100% On-Premise / Air-Gapped incompatible avec ${spec.vendor} Cloud`;
      excerpt = onPremEvidence.excerpt;
      articleRef = onPremEvidence.articleRef;
    } else if (key === 'SOC' && (strictOnPremiseOrAirGapped || strictMoroccanSovereignty)) {
      status = 'ELIMINEE - ON-PREMISE STRICT';
      eliminated = true;
      onPremEliminated = true;
      reason = strictMoroccanSovereignty
        ? `Exigence de souveraineté / hébergement au Maroc incompatible avec ${spec.vendor} SaaS`
        : `SIEM/SOC exclusivement On-Premise incompatible avec ${spec.vendor} SaaS`;
      excerpt = strictMoroccanSovereignty ? sovereigntyEvidence.excerpt : onPremEvidence.excerpt;
      articleRef = strictMoroccanSovereignty ? sovereigntyEvidence.articleRef : onPremEvidence.articleRef;
    }
    // Kill-Switch 3: Single Agent EDR + DLP for SentinelOne & Forcepoint
    else if (
      (key === 'EDR' || key === 'DLP') &&
      singleAgentEdRPlusDlp &&
      detectedKeys.includes('EDR') &&
      detectedKeys.includes('DLP')
    ) {
      status = 'ELIMINEE - AGENT UNIQUE EXIGÉ';
      eliminated = true;
      singleAgentEliminated = true;
      reason = 'Incompatibilité architecture multi-éditeurs (Single Agent exigé)';
      excerpt = singleAgentEvidence.excerpt;
      articleRef = singleAgentEvidence.articleRef;
    } else if ((key === 'EDR' || key === 'DLP') && singleAgentEdRPlusDlp && /edr.*dlp|dlp.*edr|epp.*dlp/i.test(normText)) {
      status = 'ELIMINEE - AGENT UNIQUE EXIGÉ';
      eliminated = true;
      singleAgentEliminated = true;
      reason = 'Incompatibilité architecture multi-éditeurs (Single Agent exigé)';
      excerpt = singleAgentEvidence.excerpt;
      articleRef = singleAgentEvidence.articleRef;
    }

    // Advisory checks for PAM (BeyondTrust)
    if (key === 'PAM') {
      if (/\b(?:utilisateurs|administrateurs|actifs|assets|comptes\s+a\s+privileges|licences)\b/i.test(normText)) {
        advisoryNotes.push('Vérifier le dimensionnement licensing (nombre d’administrateurs vs actifs).');
      }
      if (/\b(?:on[-\s]?premise|cloud|saas|hybride)\b/i.test(normText)) {
        advisoryNotes.push('Valider le mode de déploiement BeyondTrust (On-Premise vs Cloud).');
      }
      if (advisoryNotes.length === 0) {
        advisoryNotes.push('Compatible Gartner MQ / Forrester Wave — contrôler licensing & architecture.');
      }
    }

    evaluations.push({
      solution: key,
      label: spec.label,
      vendor: spec.vendor,
      status,
      eliminated,
      reason,
      excerpt,
      articleRef,
      advisoryNotes,
    });
  }

  // 4. Pure-Code Score Capping & Global Decision
  let score = typeof input.baseScore === 'number' ? input.baseScore : detectedKeys.length > 0 ? 85 : 50;
  let alerte_eliminatoire = false;
  let motif: string | null = null;

  if (gartnerEliminated) {
    alerte_eliminatoire = true;
    motif = 'Exigence Gartner/Forrester non couverte par l\'éditeur';
    score = Math.min(score, 15);
  } else if (singleAgentEliminated) {
    alerte_eliminatoire = true;
    motif = 'Incompatibilité architecture multi-éditeurs (Single Agent exigé)';
    score = Math.min(score, 20);
  } else if (onPremEliminated) {
    alerte_eliminatoire = true;
    motif = 'Contrainte On-Premise / Souveraineté stricte incompatible avec la solution Cloud';
    score = Math.min(score, 15);
  }

  const compatibleRemaining = evaluations.some((e) => !e.eliminated);
  let decision: GlobalDecision = 'GO';

  if (alerte_eliminatoire) {
    if (hasIndependentLots && compatibleRemaining) {
      decision = 'GO_PARTIEL_LOT_ELIGIBLE';
    } else {
      decision = 'NO_GO_BLOQUANT';
    }
  } else if (evaluations.some((e) => e.advisoryNotes.length > 0)) {
    decision = 'GO_SOUS_RESERVE';
  }

  return {
    score,
    decision,
    alerte_eliminatoire,
    motif,
    hasIndependentLots,
    detectedSolutions: evaluations,
    allCheckedClauses: {
      gartnerOrForrester,
      singleAgentEdRPlusDlp,
      strictOnPremiseOrAirGapped,
      strictMoroccanSovereignty,
    },
  };
}
