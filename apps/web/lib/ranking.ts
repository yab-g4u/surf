import type { MatchBreakdown, OpportunityDetails, OpportunityStatus, SearchResult, TemporalIntentInfo } from "../components/types";
import { REFERENCE_DATE } from "./temporal";

export interface ScoreSignals {
  lexicalScore: number;
  semanticScore: number;
  rrfScore: number;
  lexicalRank: number;
  vectorRank: number;
  temporalScore: number; // -100 to +100
  temporalBoost: number; // multiplier e.g. 1.0 - 2.5
  personalBoost: number; // multiplier e.g. 1.0 - 1.3
  reasons: string[];
}

export interface CandidateDoc {
  id: string;
  category: string;
  title: string | null;
  body: string;
  created_at: string | null;
  tags: string[];
  opportunity?: OpportunityDetails;
  lexicalRank: number;
  vectorRank: number;
  lexicalRaw: number;
  vectorRaw: number;
  matchedTerms: string[];
}

/**
 * Computes temporal relevance score based on query intent and opportunity status.
 *
 * Principles:
 * 1. For actionable opportunity queries (e.g. "jobs I can still apply to"):
 *    - OPEN / CLOSING_SOON / ROLLING: Major positive multiplier (up to 2.5x).
 *    - CLOSED: Heavy penalty or demotion (0.1x), ensuring semantically matching
 *      closed opportunities do NOT outrank open ones.
 *    - UNKNOWN / UNRELIABLE DEADLINE: Neutral or mild caution.
 * 2. For "latest / recent" queries:
 *    - Recency bonus based on document creation date (exponential decay over 30 days).
 * 3. For non-temporal queries ("best projects", "how do LLMs work"):
 *    - Temporal influence is near zero (1.0x neutral multiplier).
 */
export function calculateTemporalScore(
  doc: CandidateDoc,
  intent: TemporalIntentInfo,
  referenceDate: Date = REFERENCE_DATE
): { temporalScore: number; temporalBoost: number; reasons: string[] } {
  const reasons: string[] = [];
  let temporalScore = 0;
  let temporalBoost = 1.0;

  const opp = doc.opportunity;
  const isOpportunity = !!opp;

  // Case A: Query implies actionable opportunities ("can still apply to", "open", "active")
  if (intent.actionableOnly) {
    if (isOpportunity) {
      if (opp.status === "OPEN") {
        temporalScore = 85;
        temporalBoost = 2.2;
        reasons.push(`Application is verified OPEN with ${opp.days_remaining} days remaining`);
      } else if (opp.status === "CLOSING_SOON") {
        temporalScore = 95;
        temporalBoost = 2.4;
        reasons.push(`Application is CLOSING SOON (${opp.days_remaining} days left) - urgent action required`);
      } else if (opp.status === "ROLLING") {
        temporalScore = 80;
        temporalBoost = 2.0;
        reasons.push("Rolling application process - currently accepting submissions");
      } else if (opp.status === "CLOSED") {
        temporalScore = -90;
        temporalBoost = 0.15; // heavily demoted so it never outranks open opportunities
        reasons.push(`Application is CLOSED (deadline passed ${Math.abs(opp.days_remaining ?? 0)} days ago)`);
      } else if (opp.status === "UPCOMING") {
        temporalScore = 20;
        temporalBoost = 0.8;
        reasons.push("Application is UPCOMING and not yet open for submission");
      } else {
        temporalScore = 0;
        temporalBoost = 0.6;
        reasons.push("Deadline is unclear or missing in source");
      }
    } else {
      // Not an opportunity document when user explicitly asked for actionable opportunities
      temporalScore = -40;
      temporalBoost = 0.5;
    }
  }
  // Case B: Query asks for closing soon ("closing this week")
  else if (intent.closingSoon) {
    if (isOpportunity && (opp.status === "CLOSING_SOON" || (opp.days_remaining !== null && opp.days_remaining !== undefined && opp.days_remaining <= 7 && opp.days_remaining > 0))) {
      temporalScore = 98;
      temporalBoost = 2.5;
      reasons.push(`Closing within 7 days (${opp.days_remaining} days left)`);
    } else if (isOpportunity && opp.status === "CLOSED") {
      temporalScore = -90;
      temporalBoost = 0.1;
      reasons.push("Already closed");
    } else {
      temporalBoost = 0.7;
    }
  }
  // Case C: Query asks for recency ("latest", "recent")
  else if (intent.recentlyPosted) {
    if (doc.created_at) {
      const docDate = new Date(doc.created_at).getTime();
      const ageDays = (referenceDate.getTime() - docDate) / (1000 * 60 * 60 * 24);
      if (ageDays <= 3) {
        temporalScore = 90;
        temporalBoost = 1.4;
        reasons.push(`Freshly posted (${Math.round(ageDays)} days ago)`);
      } else if (ageDays <= 7) {
        temporalScore = 75;
        temporalBoost = 1.25;
        reasons.push(`Posted recently (${Math.round(ageDays)} days ago)`);
      } else if (ageDays <= 14) {
        temporalScore = 50;
        temporalBoost = 1.1;
      }
    }
  }
  // Case D: General query (e.g. "AI projects", "Rust benchmarks")
  else {
    // If it is an opportunity, give slight bonus if active vs closed, but do not distort general queries
    if (isOpportunity) {
      if (opp.status === "CLOSED") {
        temporalScore = -20;
        temporalBoost = 0.85;
      } else if (opp.status === "OPEN" || opp.status === "CLOSING_SOON") {
        temporalScore = 30;
        temporalBoost = 1.1;
      }
    }
  }

  return { temporalScore, temporalBoost, reasons };
}

/**
 * Executes multi-stage ranking pipeline:
 * BM25 + Vector Similarity -> RRF -> Temporal Relevance -> Personal Relevance -> Final Rank
 */
export function rankCandidates(
  candidates: CandidateDoc[],
  maxLexical: number,
  maxVector: number,
  intent: TemporalIntentInfo,
  userInterests: string[] = [],
  personalizationEnabled: boolean = true,
  referenceDate: Date = REFERENCE_DATE
): { ranked: (CandidateDoc & { finalScore: number; match: MatchBreakdown })[] } {
  const scored = candidates.map((cand) => {
    const k = 60;
    const rrfScore = (1.0 / (k + cand.vectorRank)) + (1.0 / (k + cand.lexicalRank));

    const keywordPct =
      maxLexical > 0 && cand.lexicalRaw > 0
        ? Math.min(Math.round((cand.lexicalRaw / maxLexical) * 100), 100)
        : 0;
    const semanticPct =
      maxVector > 0 && cand.vectorRaw > 0
        ? Math.min(Math.round((cand.vectorRaw / maxVector) * 100), 100)
        : 0;

    // Temporal scoring
    const { temporalScore, temporalBoost, reasons: tempReasons } = calculateTemporalScore(
      cand,
      intent,
      referenceDate
    );

    // Personalization boost
    let personalBoost = 1.0;
    const personalReasons: string[] = [];

    if (personalizationEnabled && userInterests.length > 0) {
      const docTagsLower = cand.tags.map((t) => t.toLowerCase());
      const bodyLower = cand.body.toLowerCase();
      const matches = userInterests.filter((interest) =>
        docTagsLower.includes(interest.toLowerCase()) ||
        new RegExp(`\\b${interest.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(bodyLower)
      );
      if (matches.length > 0) {
        personalBoost = 1.0 + Math.min(matches.length * 0.08, 0.25);
        personalReasons.push(`Matches tracked interests: ${matches.slice(0, 2).join(", ")}`);
      }
    }

    // Composite Final Score calculation
    const finalScore = rrfScore * temporalBoost * personalBoost;

    const allReasons: string[] = [
      `Semantic relevance: ${semanticPct}%`,
      `Keyword relevance: ${keywordPct}%`,
      `Combined via RRF (#${cand.vectorRank} vector, #${cand.lexicalRank} lexical)`
    ];

    if (tempReasons.length > 0) {
      allReasons.push(...tempReasons);
    }
    if (personalReasons.length > 0) {
      allReasons.push(...personalReasons);
    }

    const match: MatchBreakdown = {
      semanticScore: semanticPct,
      keywordScore: keywordPct,
      rrfScore: Number(rrfScore.toFixed(4)),
      lexicalRank: cand.lexicalRank,
      vectorRank: cand.vectorRank,
      temporalScore,
      temporalBoost: Number(temporalBoost.toFixed(2)),
      status: cand.opportunity?.status,
      deadlineEvidence: cand.opportunity?.deadline_evidence,
      personalizationBoost: personalBoost > 1.0 ? Number(personalBoost.toFixed(2)) : undefined,
      matchedTerms: Array.from(new Set(cand.matchedTerms)),
      reasons: allReasons
    };

    return {
      ...cand,
      finalScore,
      match
    };
  });

  scored.sort((a, b) => b.finalScore - a.finalScore);

  return { ranked: scored };
}
