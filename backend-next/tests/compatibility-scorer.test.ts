import { describe, it, expect } from 'vitest';
import {
  evaluateTenderCompatibility,
  SOLUTION_CAPABILITIES_AND_CONSTRAINTS,
} from '@/lib/compatibilityScorer';

describe('Compatibility Scorer: DPA Business Exclusion Rules', () => {
  it('exposes the hard constraint matrix for all 5 DPA solutions', () => {
    expect(Object.keys(SOLUTION_CAPABILITIES_AND_CONSTRAINTS)).toEqual([
      'NOC',
      'SOC',
      'EDR',
      'DLP',
      'PAM',
    ]);
    expect(SOLUTION_CAPABILITIES_AND_CONSTRAINTS.NOC.vendor).toBe('N-able');
    expect(SOLUTION_CAPABILITIES_AND_CONSTRAINTS.SOC.vendor).toBe('Defense.com');
    expect(SOLUTION_CAPABILITIES_AND_CONSTRAINTS.EDR.vendor).toBe('SentinelOne');
    expect(SOLUTION_CAPABILITIES_AND_CONSTRAINTS.DLP.vendor).toBe('Forcepoint');
    expect(SOLUTION_CAPABILITIES_AND_CONSTRAINTS.PAM.vendor).toBe('BeyondTrust');
  });

  it('triggers Gartner/Forrester kill-switch (<=15%, NO_GO_BLOQUANT) for Defense.com SOC and N-able NOC', () => {
    const res = evaluateTenderCompatibility({
      title: 'Infogérance SOC / SIEM et supervision NOC',
      cpsText:
        'Article 14 : Le soumissionnaire doit proposer une solution SIEM/SOC figurant impérativement dans le dernier Gartner Magic Quadrant.',
      baseScore: 90,
    });

    expect(res.alerte_eliminatoire).toBe(true);
    expect(res.motif).toBe("Exigence Gartner/Forrester non couverte par l'éditeur");
    expect(res.score).toBeLessThanOrEqual(15);
    expect(res.decision).toBe('NO_GO_BLOQUANT');

    const soc = res.detectedSolutions.find((s) => s.solution === 'SOC');
    const noc = res.detectedSolutions.find((s) => s.solution === 'NOC');
    expect(soc?.status).toBe('ELIMINEE - CRITÈRE GARTNER/FORRESTER');
    expect(noc?.status).toBe('ELIMINEE - CRITÈRE GARTNER/FORRESTER');
    expect(soc?.articleRef).toBe('Article 14');
    expect(soc?.excerpt).toContain('Gartner Magic Quadrant');
  });

  it('triggers Single Agent kill-switch (<=20%, NO_GO_BLOQUANT) when EDR + DLP require a single native agent', () => {
    const res = evaluateTenderCompatibility({
      title: 'Acquisition solution EDR et protection DLP',
      cpsText:
        'Article 8 : Les modules EDR et DLP doivent fonctionner via un agent unique natif et une console unique du même éditeur.',
      baseScore: 95,
    });

    expect(res.alerte_eliminatoire).toBe(true);
    expect(res.motif).toBe('Incompatibilité architecture multi-éditeurs (Single Agent exigé)');
    expect(res.score).toBeLessThanOrEqual(20);
    expect(res.decision).toBe('NO_GO_BLOQUANT');

    const edr = res.detectedSolutions.find((s) => s.solution === 'EDR');
    const dlp = res.detectedSolutions.find((s) => s.solution === 'DLP');
    expect(edr?.status).toBe('ELIMINEE - AGENT UNIQUE EXIGÉ');
    expect(dlp?.status).toBe('ELIMINEE - AGENT UNIQUE EXIGÉ');
  });

  it('triggers On-Premise / Sovereignty kill-switch for N-able NOC and Defense.com SOC', () => {
    const res = evaluateTenderCompatibility({
      title: 'Mise en place SOC et SIEM',
      cpsText:
        'Article 22 : La plateforme SOC/SIEM doit être hébergée exclusivement On-Premise ou physiquement sur le territoire marocain, interdisant le SaaS international.',
      baseScore: 88,
    });

    expect(res.alerte_eliminatoire).toBe(true);
    expect(res.score).toBeLessThanOrEqual(15);
    expect(res.decision).toBe('NO_GO_BLOQUANT');
    const soc = res.detectedSolutions.find((s) => s.solution === 'SOC');
    expect(soc?.status).toBe('ELIMINEE - ON-PREMISE STRICT');
  });

  it('allows independent lot GO_PARTIEL_LOT_ELIGIBLE when PAM BeyondTrust remains compatible despite SOC Gartner block', () => {
    const res = evaluateTenderCompatibility({
      title: 'Lot 1 : Solution SOC SIEM. Lot 2 : Solution PAM gestion des accès à privilèges',
      cpsText:
        'Lot 1 Article 5 : Le SOC doit figurer dans le Forrester Wave. Lot 2 Article 9 : Solution PAM pour 50 administrateurs déployée On-Premise.',
      baseScore: 85,
    });

    expect(res.alerte_eliminatoire).toBe(true);
    expect(res.hasIndependentLots).toBe(true);
    expect(res.decision).toBe('GO_PARTIEL_LOT_ELIGIBLE');

    const soc = res.detectedSolutions.find((s) => s.solution === 'SOC');
    const pam = res.detectedSolutions.find((s) => s.solution === 'PAM');
    expect(soc?.status).toBe('ELIMINEE - CRITÈRE GARTNER/FORRESTER');
    expect(pam?.status).toBe('COMPATIBLE');
    expect(pam?.advisoryNotes.length).toBeGreaterThan(0);
  });

  it('keeps SentinelOne EDR + Forcepoint DLP + BeyondTrust PAM COMPATIBLE with Gartner MQ when dual-agent is allowed', () => {
    const res = evaluateTenderCompatibility({
      title: 'Solution EDR, DLP et PAM avec exigence Gartner Magic Quadrant',
      cpsText:
        'Article 3 : Les solutions EDR, DLP et PAM doivent être leaders dans le Gartner Magic Quadrant. Déploiement multi-éditeurs accepté.',
      baseScore: 90,
    });

    expect(res.alerte_eliminatoire).toBe(false);
    expect(res.score).toBe(90);
    expect(res.detectedSolutions.every((s) => s.status === 'COMPATIBLE')).toBe(true);
  });
});
