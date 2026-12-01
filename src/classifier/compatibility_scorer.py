"""
Moteur de Scoring & Matrice d'Exclusion Métier DPA
Évalue la compatibilité technique réelle des 5 solutions DPA (NOC, SOC, EDR, DLP, PAM)
face aux clauses du CPS / RC avec règles dures et kill-switches déterministes.
"""
import re
import unicodedata
from typing import Any, Dict, List, Optional, Tuple


SOLUTION_CAPABILITIES_AND_CONSTRAINTS: Dict[str, Dict[str, Any]] = {
    "NOC": {
        "key": "NOC",
        "label": "NOC / RMM",
        "vendor": "N-able",
        "gartner_mq_compatible": False,
        "forrester_wave_compatible": False,
        "supports_air_gapped_on_premise": False,
        "supports_moroccan_sovereign_only": False,
        "supports_single_agent_edr_dlp": True,
        "keywords": [
            "noc", "rmm", "n-able", "supervision infrastructure",
            "supervision reseau", "monitoring infrastructure", "hypervision",
        ],
    },
    "SOC": {
        "key": "SOC",
        "label": "SOC / SIEM",
        "vendor": "Defense.com",
        "gartner_mq_compatible": False,
        "forrester_wave_compatible": False,
        "supports_air_gapped_on_premise": False,
        "supports_moroccan_sovereign_only": False,
        "supports_single_agent_edr_dlp": True,
        "keywords": [
            "soc", "siem", "defense.com", "supervision des evenements de securite",
            "centre de surveillance", "infogerance securite", "mdr", "soar",
        ],
    },
    "EDR": {
        "key": "EDR",
        "label": "EDR / XDR",
        "vendor": "SentinelOne",
        "gartner_mq_compatible": True,
        "forrester_wave_compatible": True,
        "supports_air_gapped_on_premise": True,
        "supports_moroccan_sovereign_only": True,
        "supports_single_agent_edr_dlp": False,
        "keywords": [
            "edr", "xdr", "epp", "sentinelone", "endpoint",
            "protection des terminaux", "antivirus", "poste de travail",
        ],
    },
    "DLP": {
        "key": "DLP",
        "label": "DLP",
        "vendor": "Forcepoint",
        "gartner_mq_compatible": True,
        "forrester_wave_compatible": True,
        "supports_air_gapped_on_premise": True,
        "supports_moroccan_sovereign_only": True,
        "supports_single_agent_edr_dlp": False,
        "keywords": [
            "dlp", "forcepoint", "fuite des donnees", "fuite de donnees",
            "fuites de donnees", "classification des donnees",
            "data loss prevention", "protection des donnees",
        ],
    },
    "PAM": {
        "key": "PAM",
        "label": "PAM",
        "vendor": "BeyondTrust",
        "gartner_mq_compatible": True,
        "forrester_wave_compatible": True,
        "supports_air_gapped_on_premise": True,
        "supports_moroccan_sovereign_only": True,
        "supports_single_agent_edr_dlp": True,
        "keywords": [
            "pam", "beyondtrust", "acces a privileges", "acces a hauts privileges",
            "gestion des acces", "bastion", "privileged access",
        ],
    },
}


def _norm(text: str) -> str:
    if not text:
        return ""
    nfkd = unicodedata.normalize("NFKD", text)
    return "".join(c for c in nfkd if not unicodedata.combining(c)).lower()


def _extract_excerpt(raw_text: str, patterns: List[str]) -> Tuple[Optional[str], Optional[str]]:
    if not raw_text:
        return None, None
    sentences = re.split(r"(?<=[\.\!\?\n;])\s+", raw_text)
    for idx, sent in enumerate(sentences):
        n_sent = _norm(sent)
        if any(re.search(p, n_sent, re.I) for p in patterns):
            window = " ".join(sentences[max(0, idx - 1): idx + 1])
            art_m = re.search(r"(?:article|art\.?)\s*(?:n°\s*)?(\d+(?:\.\d+)*)", window, re.I)
            clean_sent = sent.strip()
            if len(clean_sent) > 260:
                clean_sent = clean_sent[:257] + "..."
            return clean_sent, (f"Article {art_m.group(1)}" if art_m else None)
    return None, None


def evaluate_tender_compatibility(
    title: str,
    cps_text: str = "",
    base_score: Optional[int] = None,
) -> Dict[str, Any]:
    full_raw = "\n".join(x for x in [title, cps_text] if x)
    norm_text = _norm(full_raw)

    lot_nums = set(re.findall(r"\blot\s*(?:n[°o]?\s*)?(\d+)", norm_text))
    has_independent_lots = len(lot_nums) > 1

    gartner_pats = [r"\bgartner\b", r"\bforrester\b", r"\bmagic\s+quadrant\b", r"\bforrester\s+wave\b"]
    has_gartner = any(re.search(p, norm_text, re.I) for p in gartner_pats)
    gartner_ex, gartner_art = _extract_excerpt(full_raw, gartner_pats) if has_gartner else (None, None)

    single_agent_pats = [
        r"agent\s+unique", r"single\s+agent", r"editeur\s+unique\s+pour\s+l['’]?ensemble",
        r"meme\s+editeur", r"console\s+unique\s+native", r"un\s+seul\s+agent\s+natif",
        r"agent\s+natif\s+combin", r"fusionn\w*\s+edr\s*\+?\s*dlp",
    ]
    has_single_agent = any(re.search(p, norm_text, re.I) for p in single_agent_pats)
    sa_ex, sa_art = _extract_excerpt(full_raw, single_agent_pats) if has_single_agent else (None, None)

    on_prem_pats = [
        r"100\s*%\s*on[-\s]?premise", r"exclusivement\s+on[-\s]?premise",
        r"air[-\s]?gapped", r"deconnecte\s+d['’]?internet", r"sans\s+connexion\s+cloud",
        r"heberge\s+exclusivement\s+en\s+interne", r"interdisant\s+le\s+saas",
    ]
    has_on_prem = any(re.search(p, norm_text, re.I) for p in on_prem_pats)
    op_ex, op_art = _extract_excerpt(full_raw, on_prem_pats) if has_on_prem else (None, None)

    sov_pats = [
        r"territoire\s+marocain", r"heberge\s+physiquement\s+au\s+maroc",
        r"souverainete\s+nationale\s+stricte", r"donnees\s+hebergees\s+au\s+maroc",
        r"interdisant\s+(?:le\s+)?saas\s+international", r"cloud\s+souverain\s+marocain",
    ]
    has_sov = any(re.search(p, norm_text, re.I) for p in sov_pats)
    sov_ex, sov_art = _extract_excerpt(full_raw, sov_pats) if has_sov else (None, None)

    detected_keys: List[str] = []
    for k, spec in SOLUTION_CAPABILITIES_AND_CONSTRAINTS.items():
        for kw in spec["keywords"]:
            if len(kw) <= 4:
                if re.search(rf"(?:^|[\s,;:'\"()/\-]){re.escape(kw)}(?:$|[\s,;:'\"()/\-])", norm_text):
                    detected_keys.append(k)
                    break
            elif kw in norm_text:
                detected_keys.append(k)
                break

    evaluations: List[Dict[str, Any]] = []
    gartner_elim = False
    single_agent_elim = False
    on_prem_elim = False

    for key in detected_keys:
        spec = SOLUTION_CAPABILITIES_AND_CONSTRAINTS[key]
        status = "COMPATIBLE"
        eliminated = False
        reason = None
        excerpt = None
        article_ref = None
        advisories: List[str] = []

        if key in ("NOC", "SOC") and has_gartner:
            status = "ELIMINEE - CRITÈRE GARTNER/FORRESTER"
            eliminated = True
            gartner_elim = True
            reason = f"Exigence Gartner/Forrester non couverte par l'éditeur {spec['vendor']}"
            excerpt, article_ref = gartner_ex, gartner_art
        elif key == "NOC" and has_on_prem:
            status = "ELIMINEE - ON-PREMISE STRICT"
            eliminated = True
            on_prem_elim = True
            reason = f"Déploiement 100% On-Premise / Air-Gapped incompatible avec {spec['vendor']} Cloud"
            excerpt, article_ref = op_ex, op_art
        elif key == "SOC" and (has_on_prem or has_sov):
            status = "ELIMINEE - ON-PREMISE STRICT"
            eliminated = True
            on_prem_elim = True
            reason = (
                f"Exigence de souveraineté / hébergement au Maroc incompatible avec {spec['vendor']} SaaS"
                if has_sov
                else f"SIEM/SOC exclusivement On-Premise incompatible avec {spec['vendor']} SaaS"
            )
            excerpt, article_ref = (sov_ex, sov_art) if has_sov else (op_ex, op_art)
        elif key in ("EDR", "DLP") and has_single_agent and (
            ("EDR" in detected_keys and "DLP" in detected_keys)
            or re.search(r"edr.*dlp|dlp.*edr|epp.*dlp", norm_text)
        ):
            status = "ELIMINEE - AGENT UNIQUE EXIGÉ"
            eliminated = True
            single_agent_elim = True
            reason = "Incompatibilité architecture multi-éditeurs (Single Agent exigé)"
            excerpt, article_ref = sa_ex, sa_art

        if key == "PAM":
            if re.search(r"\b(?:utilisateurs|administrateurs|actifs|assets|licences)\b", norm_text):
                advisories.append("Vérifier le dimensionnement licensing (administrateurs vs actifs).")
            if re.search(r"\b(?:on[-\s]?premise|cloud|saas|hybride)\b", norm_text):
                advisories.append("Valider le mode de déploiement BeyondTrust (On-Premise vs Cloud).")
            if not advisories:
                advisories.append("Compatible Gartner MQ / Forrester Wave — contrôler licensing & architecture.")

        evaluations.append({
            "solution": key,
            "label": spec["label"],
            "vendor": spec["vendor"],
            "status": status,
            "eliminated": eliminated,
            "reason": reason,
            "excerpt": excerpt,
            "articleRef": article_ref,
            "advisoryNotes": advisories,
        })

    score = base_score if isinstance(base_score, int) else (85 if detected_keys else 50)
    alerte_eliminatoire = False
    motif = None

    if gartner_elim:
        alerte_eliminatoire = True
        motif = "Exigence Gartner/Forrester non couverte par l'éditeur"
        score = min(score, 15)
    elif single_agent_elim:
        alerte_eliminatoire = True
        motif = "Incompatibilité architecture multi-éditeurs (Single Agent exigé)"
        score = min(score, 20)
    elif on_prem_elim:
        alerte_eliminatoire = True
        motif = "Contrainte On-Premise / Souveraineté stricte incompatible avec la solution Cloud"
        score = min(score, 15)

    compatible_remaining = any(not e["eliminated"] for e in evaluations)
    if alerte_eliminatoire:
        decision = "GO_PARTIEL_LOT_ELIGIBLE" if (has_independent_lots and compatible_remaining) else "NO_GO_BLOQUANT"
    elif any(e["advisoryNotes"] for e in evaluations):
        decision = "GO_SOUS_RESERVE"
    else:
        decision = "GO"

    return {
        "score": score,
        "decision": decision,
        "alerte_eliminatoire": alerte_eliminatoire,
        "motif": motif,
        "hasIndependentLots": has_independent_lots,
        "detectedSolutions": evaluations,
    }
