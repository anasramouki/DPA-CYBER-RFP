import crypto from 'crypto';
import { KeywordMatchResult } from './types';

export const DEFAULT_CYBER_KEYWORDS = [
  'cybersécurité',
  'cybersecurite',
  'cyber',
  'sécurité informatique',
  'securite informatique',
  'sécurité des systèmes d\'information',
  'securite des systemes d\'information',
  'sécurité du système d\'information',
  'securite du systeme d\'information',
  'sécurité des systèmes industriels',
  'securite des systemes industriels',
  'sécurisation du système d\'information',
  'securisation des acces',
  'sécurisation des accès',
  'supervision des événements de sécurité',
  'supervision des evenements de securite',
  'sensibilisation à la cybersécurité',
  'sensibilisation a la cybersecurite',
  'loi 05-20',
  '05-20',
  'soc',
  'siem',
  'dlp',
  'forcepoint',
  'fortinet',
  'palo alto',
  'sophos',
  'crowdstrike',
  'checkpoint',
  'splunk',
  'qradar',
  'ddi',
  'endpoint',
  'data classification',
  'data domain',
  'protection des données',
  'protection des donnees',
  'protection des bases de données',
  'protection des bases de donnees',
  'protection contre la fuite',
  'fuite des données',
  'fuite de données',
  'fuites de données',
  'protection des terminaux',
  'firewall',
  'firewalls',
  'pare-feu',
  'pare-feux',
  'pare feu',
  'edr',
  'xdr',
  'antivirus',
  'sauvegarde',
  'backup',
  'hyperconvergée',
  'hyperconvergee',
  'audit de sécurité',
  'audit de securite',
  'audit global de la sécurité',
  'pentest',
  'test d\'intrusion',
  'tests d\'intrusion',
  'intrusion',
  'datacenter',
  'chiffrement',
  'cryptographie',
  'iam',
  'pam',
  'mfa',
  'pki',
  'nac',
  'accès à privilèges',
  'acces a privileges',
  'accès à hauts privilèges',
  'acces a hauts privileges',
  'bastion',
  'waf',
  'proxy',
  'packet broker',
  'solution de protection',
  'infrastructure réseau',
  'reseau informatique',
  'réseau informatique',
  'réseau',
  'informatique',
  'switch',
  'routeur',
  'vpn',
];

export const HIGH_PRIORITY_KEYWORDS = [
  'cybersécurité',
  'cybersecurite',
  'loi 05-20',
  '05-20',
  'soc',
  'siem',
  'dlp',
  'forcepoint',
  'fortinet',
  'palo alto',
  'sophos',
  'crowdstrike',
  'endpoint',
  'data classification',
  'edr',
  'xdr',
  'waf',
  'pam',
  'mfa',
  'accès à privilèges',
  'accès à hauts privilèges',
  'pare-feu',
  'pare-feux',
  'firewall',
  'firewalls',
  'audit de sécurité',
  'audit global de la sécurité',
  'audit de securite',
  'pentest',
  'test d\'intrusion',
  'tests d\'intrusion',
  'protection des bases de données',
  'sécurité des systèmes d\'information',
  'sécurité des systèmes industriels',
  'supervision des événements de sécurité',
];

// Strict non-cyber blacklist keywords (construction, transport, civil engineering, non-IT security, etc.)
export const EXCLUDED_NON_CYBER_KEYWORDS = [
  'construction',
  'travaux',
  'bâtiment',
  'batiment',
  'génie civil',
  'genie civil',
  'peinture',
  'revetement',
  'revêtement',
  'menuiserie',
  'faux plafond',
  'plomberie',
  'autobus',
  'bus',
  'transport',
  'véhicule',
  'vehicule',
  'véhicules',
  'vehicules',
  'chaussures',
  'habillement',
  'tenue',
  'uniforme',
  'conduite forcée',
  'conduite forcee',
  'conduites',
  'arasage',
  'soudures',
  'voirie',
  'assainissement',
  'eau potable',
  'step',
  'route',
  'autoroute',
  'piste',
  'pont',
  'ouvrage d\'art',
  'ouvrages hydrauliques',
  'viaduc',
  'gardiennage',
  'sûreté-sécurité',
  'surete-securite',
  'sécurité incendie',
  'securite incendie',
  'nettoyage',
  'hygiene',
  'hygiène',
  'fourniture de bureau',
  'mobilier du bureau',
  'mobilier de bureau',
  'carburant',
  'dératisation',
  'engins',
  'poids lourd',
  'médicaments',
  'medicaments',
  'dispositifs médicaux',
  'dispositifs medicaux',
  'réhabilitation',
  'rehabilitation',
  'aménagement',
  'amenagement',
  'terrassement',
  'déchets',
  'dechets',
  'plan d\'aménagement',
  'plans de restructuration',
  'valorisation des pam',
  'plantes aromatiques',
  'douars',
  'terrain de sport',
  'terrains du sport',
  'maisons des jeunes',
  'socio-culturelles',
  'socio-éducatives',
  'socioprofessionnel',
  'sociosportif',
  'sociaux-sportif',
  'occupation temporaire',
  'espaces verts',
  'topographiques',
  'ruches',
  'remorques',
  'audit comptable',
  'comptes sociaux',
  'protection cathodique',
  'piézomètres',
  'travelling robotisé',
  'poteaux bt',
  'hta-bt',
  'hta/bt',
  'imprimés clientèle',
];

const FRENCH_MONTHS: Record<string, number> = {
  jan: 0,
  janv: 0,
  janvier: 0,
  fev: 1,
  fevr: 1,
  fevrier: 1,
  mar: 2,
  mars: 2,
  avr: 3,
  avril: 3,
  mai: 4,
  jun: 5,
  juin: 5,
  jul: 6,
  jui: 6,
  juil: 6,
  juillet: 6,
  aou: 7,
  aout: 7,
  sep: 8,
  sept: 8,
  septembre: 8,
  oct: 9,
  octobre: 9,
  nov: 10,
  novembre: 10,
  dec: 11,
  decembre: 11,
};

export function cleanText(text: string | null | undefined): string {
  if (!text) return '';
  let cleaned = text.replace(/[\ue000-\uf8ff]/g, ' ');
  cleaned = cleaned.replace(/^\s*(?:Objet|Acheteur\s+public|Référence|Reference)\s*:\s*/i, '');
  cleaned = cleaned.replace(/^[\s\-•·*:\ue000-\uf8ff]+/, '');
  return cleaned.replace(/\s+/g, ' ').trim();
}

export function parseMoroccanDate(dateStr: string | null | undefined): Date | null {
  if (!dateStr) return null;
  const s = dateStr.trim();

  // Try standard ISO or YYYY-MM-DD
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2}))?/);
  if (isoMatch) {
    const [, year, month, day, hour, min] = isoMatch;
    return new Date(
      Date.UTC(
        Number(year),
        Number(month) - 1,
        Number(day),
        hour ? Number(hour) : 10,
        min ? Number(min) : 0
      )
    );
  }

  // Format: DD/MM/YYYY or DD/MM/YYYY HH:mm
  const slashMatch = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[^\d]+(\d{1,2}):(\d{2}))?/);
  if (slashMatch) {
    const [, day, month, year, hour, min] = slashMatch;
    return new Date(
      Date.UTC(
        Number(year),
        Number(month) - 1,
        Number(day),
        hour ? Number(hour) : 10,
        min ? Number(min) : 0
      )
    );
  }

  // Format: optional day name (e.g. "Mar", "Lun") followed by day month year: "Mar 09 Fév 2027 10:30"
  const textMatch = s.match(/(?:[a-zA-Z\u00C0-\u017F]+\.?\s+)?(\d{1,2})\s+([a-zA-Z\u00C0-\u017F]+)\s+(\d{4})(?:[^\d]+(\d{1,2}):(\d{2}))?/i);
  if (textMatch) {
    const [, day, monthRaw, year, hour, min] = textMatch;
    const cleanMonth = monthRaw
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    const prefix = cleanMonth.slice(0, 4);
    const prefix3 = cleanMonth.slice(0, 3);
    const monthIndex = FRENCH_MONTHS[cleanMonth] ?? FRENCH_MONTHS[prefix] ?? FRENCH_MONTHS[prefix3];

    if (monthIndex !== undefined) {
      return new Date(
        Date.UTC(
          Number(year),
          monthIndex,
          Number(day),
          hour ? Number(hour) : 10,
          min ? Number(min) : 0
        )
      );
    }
  }

  const parsed = Date.parse(s);
  return isNaN(parsed) ? null : new Date(parsed);
}

export function generateDedupHash(sourceSlug: string, externalRefOrUrl: string, title: string): string {
  const normTitle = title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 80);
  const normRef = externalRefOrUrl.toLowerCase().trim();
  const input = `${sourceSlug}|${normRef}|${normTitle}`;
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

/**
 * Precision Cyber & IT Security classifier.
 * Matches keywords strictly against the title/object of the tender (NOT the buyer name).
 * Explicitly rejects non-cyber / construction / transport tenders.
 */
export function matchKeywords(title: string, customKeywords?: string[]): KeywordMatchResult {
  const lowerTitle = title.toLowerCase();

  // 1. Check for immediate non-cyber exclusion
  const hasExcludedKeyword = EXCLUDED_NON_CYBER_KEYWORDS.some((exKw) => {
    const escaped = exKw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?:^|[\\s,;:'"()/-])${escaped}(?:$|[\\s,;:'"()/-])`, 'i');
    return regex.test(lowerTitle);
  });

  // 2. Strong cyber check that overrides exclusion only if unequivocally technical security
  const strongCyberTerms = [
    'cybersécurité',
    'cybersecurite',
    'pare-feu',
    'firewall',
    'siem',
    'edr',
    'xdr',
    'antivirus',
    'audit de sécurité',
    'pentest',
    'test d\'intrusion',
    'protection des bases de données',
    'packet broker',
  ];
  const hasStrongCyber = strongCyberTerms.some((term) => lowerTitle.includes(term));

  if (hasExcludedKeyword && !hasStrongCyber) {
    return {
      matchedKeywords: [],
      relevanceScore: 0,
      isHighPriority: false,
    };
  }

  // 3. Match legitimate cyber keywords using strict word boundaries
  const allKeywords = customKeywords && customKeywords.length > 0 ? customKeywords : DEFAULT_CYBER_KEYWORDS;
  const matched = new Set<string>();

  for (const kw of allKeywords) {
    const cleanKw = kw.toLowerCase().trim();
    if (cleanKw.length === 0) continue;

    const escaped = cleanKw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Strict word boundary check (never substring inside words like "société" for "soc")
    const regex = new RegExp(`(?:^|[\\s,;:'"()/-])${escaped}(?:$|[\\s,;:'"()/-])`, 'i');

    if (cleanKw.length <= 4) {
      // Short acronyms (soc, dlp, edr, iam, pam, waf, vpn): STRICT word boundary only!
      if (regex.test(lowerTitle)) {
        matched.add(cleanKw);
      }
    } else {
      // Longer terms
      if (regex.test(lowerTitle) || lowerTitle.includes(cleanKw)) {
        matched.add(cleanKw);
      }
    }
  }

  const matchedKeywords = Array.from(matched);

  if (matchedKeywords.length === 0) {
    return {
      matchedKeywords: [],
      relevanceScore: 0,
      isHighPriority: false,
    };
  }

  const isHighPriority = matchedKeywords.some((kw) =>
    HIGH_PRIORITY_KEYWORDS.includes(kw.toLowerCase())
  );

  let relevanceScore = matchedKeywords.length * 20;
  if (isHighPriority) {
    relevanceScore += 50;
  }
  relevanceScore = Math.min(relevanceScore, 100);

  return {
    matchedKeywords,
    relevanceScore,
    isHighPriority,
  };
}
