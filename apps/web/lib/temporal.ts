import type { OpportunityDetails, OpportunityStatus, OpportunityType, TemporalIntentInfo } from "../components/types";

export type { TemporalIntentInfo };

// The canonical reference date in the environment: September 6, 2026, 12:37:48 PM PDT
export const REFERENCE_DATE = new Date("2026-09-06T12:37:48-07:00");

export interface DateExtractionResult {
  isoString: string | null;
  displayString: string | null;
  timezone?: string;
  originalText: string;
  confidence: "high" | "medium" | "low";
  yearUnclear: boolean;
  dateType: "final_deadline" | "early_deadline" | "opens_at" | "event_date" | "notification" | "rolling" | "unknown";
}

const MONTHS_MAP: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11
};

const TIMEZONE_OFFSETS: Record<string, number> = {
  // Offset in hours from UTC
  et: -4, est: -5, edt: -4,
  pt: -7, pst: -8, pdt: -7,
  ct: -5, cst: -6, cdt: -5,
  mt: -6, mst: -7, mdt: -6,
  utc: 0, gmt: 0,
  eat: 3, // East Africa Time (Addis Ababa, Nairobi)
  cet: 2, cest: 2
};

/**
 * Extracts multiple dates from document text and categorizes them:
 * - Application opens
 * - Early deadline
 * - Final deadline
 * - Event date
 * - Notification date
 */
export function extractDatesFromText(text: string, referenceDate: Date = REFERENCE_DATE): DateExtractionResult[] {
  const results: DateExtractionResult[] = [];
  const lower = text.toLowerCase();

  // 1. Check for rolling applications
  if (
    lower.includes("rolling application") ||
    lower.includes("rolling admissions") ||
    lower.includes("rolling basis") ||
    lower.includes("reviewed on a rolling basis") ||
    lower.includes("applications reviewed rolling")
  ) {
    results.push({
      isoString: null,
      displayString: "Rolling applications",
      originalText: "Rolling applications",
      confidence: "high",
      yearUnclear: false,
      dateType: "rolling"
    });
  }

  // 2. Scan for structured multi-date blocks like:
  // "Applications open: July 1", "Early deadline: August 15", "Final deadline: September 30", "Event: October 20"
  const multiPattern = /(applications?\s+opens?|early\s+(?:application\s+)?deadline|final\s+deadline|deadline|event(?:\s+date)?|notification(?:\s+date)?|runs?|starts?):\s*([a-z]+ \d{1,2}(?:st|nd|rd|th)?(?:,?\s*\d{4})?(?:\s+at\s+[\d:]+\s*(?:am|pm)?(?:\s+[a-z]{2,4})?)?)/gi;
  let multiMatch: RegExpExecArray | null;

  while ((multiMatch = multiPattern.exec(text)) !== null) {
    const rawLabel = multiMatch[1].toLowerCase();
    const rawDateStr = multiMatch[2];

    let dateType: DateExtractionResult["dateType"] = "final_deadline";
    if (rawLabel.includes("open")) dateType = "opens_at";
    else if (rawLabel.includes("early")) dateType = "early_deadline";
    else if (rawLabel.includes("final") || rawLabel.includes("deadline")) dateType = "final_deadline";
    else if (rawLabel.includes("event") || rawLabel.includes("run") || rawLabel.includes("start")) dateType = "event_date";
    else if (rawLabel.includes("notification")) dateType = "notification";

    const parsed = parseDateString(rawDateStr, referenceDate);
    if (parsed) {
      results.push({
        ...parsed,
        originalText: multiMatch[0],
        dateType
      });
    }
  }

  // 3. Scan for explicit deadline sentences:
  // e.g., "Applications close September 18 at 11:59 PM ET", "Apply by September 30, 2026", "Deadline was August 30, 2026", "Deadline: Oct 15", "Submissions due September 18, 2026"
  const deadlineSentenceRegex = /(?:applications?\s+(?:close|closed|due|open until)|submissions?\s+(?:due|close|closed|deadline)|apply\s+(?:by|before)|deadline\s+(?:was|is|on|:)|submission\s+deadline(?:\s+is|\s+was)?|due\s+(?:date\s*(?:is|was|:)|by|on)?)\s+(?:on\s+|at\s+|by\s+)?([a-z]+ \d{1,2}(?:st|nd|rd|th)?(?:,?\s*\d{4})?(?:\s+(?:at|by)?\s*[\d:]+\s*(?:am|pm)?(?:\s+[a-z]{2,4})?)?)/gi;
  let sentenceMatch: RegExpExecArray | null;

  while ((sentenceMatch = deadlineSentenceRegex.exec(text)) !== null) {
    const rawDateStr = sentenceMatch[1];
    const parsed = parseDateString(rawDateStr, referenceDate);
    if (parsed) {
      // Check if already captured
      const exists = results.some((r) => r.displayString === parsed.displayString);
      if (!exists) {
        results.push({
          ...parsed,
          originalText: sentenceMatch[0],
          dateType: "final_deadline"
        });
      }
    }
  }

  // 4. Scan for relative expressions:
  // e.g., "deadline in 3 days", "deadline is in 2 weeks", "applications close in 5 days", "apply in 1 month"
  const relativeMatch = /(?:deadline\s+(?:is\s+)?in|closing\s+in|closes?\s+in|ends?\s+in|applications?\s+close\s+(?:is\s+)?in|apply\s+in|due\s+in)\s+(\d+)\s+(days?|weeks?|months?|hours?)/i.exec(text);
  if (relativeMatch) {
    const amount = parseInt(relativeMatch[1], 10);
    const unit = relativeMatch[2].toLowerCase();
    let days = amount;
    if (unit.startsWith("week")) days = amount * 7;
    else if (unit.startsWith("month")) days = amount * 30;
    else if (unit.startsWith("hour")) days = amount / 24;

    const targetDate = new Date(referenceDate.getTime() + days * 24 * 60 * 60 * 1000);
    results.push({
      isoString: targetDate.toISOString(),
      displayString: `In ${amount} ${unit} (${targetDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })})`,
      originalText: relativeMatch[0],
      confidence: "high",
      yearUnclear: false,
      dateType: "final_deadline"
    });
  }

  const endOfMonthMatch = /(?:apply\s+by|deadline|closes?)\s+(?:the\s+)?end\s+of\s+(?:this\s+)?month/i.exec(text);
  if (endOfMonthMatch) {
    // End of reference month: Sept 30, 2026, 23:59:59
    const year = referenceDate.getFullYear();
    const month = referenceDate.getMonth();
    const lastDay = new Date(year, month + 1, 0, 23, 59, 59);
    results.push({
      isoString: lastDay.toISOString(),
      displayString: `End of month (${lastDay.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })})`,
      originalText: endOfMonthMatch[0],
      confidence: "medium",
      yearUnclear: false,
      dateType: "final_deadline"
    });
  }

  const closeDayMatch = /applications?\s+close\s+(?:this\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)/i.exec(text);
  if (closeDayMatch) {
    const dayName = closeDayMatch[1].toLowerCase();
    const daysOfWeek = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
    const targetDayIndex = daysOfWeek.indexOf(dayName);
    const currentDayIndex = referenceDate.getDay();
    let diff = (targetDayIndex - currentDayIndex + 7) % 7;
    if (diff === 0) diff = 7; // next occurrence
    const targetDate = new Date(referenceDate.getTime() + diff * 24 * 60 * 60 * 1000);
    targetDate.setHours(23, 59, 0, 0);

    results.push({
      isoString: targetDate.toISOString(),
      displayString: `${dayName.charAt(0).toUpperCase() + dayName.slice(1)} (${targetDate.toLocaleDateString("en-US", { month: "short", day: "numeric" })})`,
      originalText: closeDayMatch[0],
      confidence: "high",
      yearUnclear: false,
      dateType: "final_deadline"
    });
  }

  return results;
}

/**
 * Parses a textual date string like "September 18 at 11:59 PM ET" or "Sept 18, 2026"
 * Enforces rule: NEVER ASSUME AN AMBIGUOUS YEAR.
 * If year is not mentioned, yearUnclear = true, confidence = "low".
 */
export function parseDateString(rawStr: string, referenceDate: Date = REFERENCE_DATE): Omit<DateExtractionResult, "originalText" | "dateType"> | null {
  const clean = rawStr.trim();
  const dateRegex = /([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?(?:\s+(?:at|by)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?)?(?:\s+([a-z]{2,4}))?/i;
  const match = dateRegex.exec(clean);

  if (!match) return null;

  const monthStr = match[1].toLowerCase();
  const month = MONTHS_MAP[monthStr];
  if (month === undefined) return null;

  const day = parseInt(match[2], 10);
  const explicitYear = match[3] ? parseInt(match[3], 10) : null;
  const yearUnclear = explicitYear === null;
  const year = explicitYear ?? referenceDate.getFullYear();

  let hour = 23;
  let minute = 59;
  if (match[4]) {
    hour = parseInt(match[4], 10);
    minute = match[5] ? parseInt(match[5], 10) : 0;
    const ampm = match[6]?.toLowerCase();
    if (ampm === "pm" && hour < 12) hour += 12;
    if (ampm === "am" && hour === 12) hour = 0;
  }

  const rawTimezone = match[7]?.toLowerCase();
  const timezoneOffset = rawTimezone && TIMEZONE_OFFSETS[rawTimezone] !== undefined
    ? TIMEZONE_OFFSETS[rawTimezone]
    : undefined;

  // Build ISO timestamp
  const date = new Date(Date.UTC(year, month, day, hour, minute, 0));
  if (timezoneOffset !== undefined) {
    // Adjust from local timezone to UTC
    date.setUTCHours(date.getUTCHours() - timezoneOffset);
  }

  const tzDisplay = rawTimezone ? rawTimezone.toUpperCase() : undefined;
  const confidence = yearUnclear ? "low" : (rawTimezone ? "high" : "medium");

  const displayString = `${match[1]} ${day}${explicitYear ? `, ${explicitYear}` : ""}${match[4] ? ` at ${match[4]}${match[5] ? `:${match[5]}` : ""}${match[6] ? ` ${match[6].toUpperCase()}` : ""}` : ""}${tzDisplay ? ` ${tzDisplay}` : ""}`;

  return {
    isoString: date.toISOString(),
    displayString,
    timezone: tzDisplay,
    confidence,
    yearUnclear
  };
}

/**
 * Computes status (OPEN, CLOSING_SOON, CLOSED, UPCOMING, ROLLING, UNKNOWN)
 * against the current reference date.
 */
export function computeOpportunityStatus(
  deadlineIso: string | null | undefined,
  isRolling: boolean = false,
  yearUnclear: boolean = false,
  opensAtIso?: string | null,
  referenceDate: Date = REFERENCE_DATE
): {
  status: OpportunityStatus;
  daysRemaining: number | null;
  hoursRemaining: number | null;
  isActionable: boolean;
} {
  if (isRolling) {
    return {
      status: "ROLLING",
      daysRemaining: null,
      hoursRemaining: null,
      isActionable: true
    };
  }

  if (!deadlineIso) {
    return {
      status: "UNKNOWN",
      daysRemaining: null,
      hoursRemaining: null,
      isActionable: false
    };
  }

  // If the year is ambiguous and unclear, we cannot guarantee actionability!
  if (yearUnclear) {
    return {
      status: "UNKNOWN",
      daysRemaining: null,
      hoursRemaining: null,
      isActionable: false
    };
  }

  const deadlineTime = new Date(deadlineIso).getTime();
  const refTime = referenceDate.getTime();
  const diffMs = deadlineTime - refTime;

  // Check upcoming
  if (opensAtIso) {
    const opensTime = new Date(opensAtIso).getTime();
    if (refTime < opensTime) {
      return {
        status: "UPCOMING",
        daysRemaining: Math.ceil((deadlineTime - refTime) / (1000 * 60 * 60 * 24)),
        hoursRemaining: Math.ceil((deadlineTime - refTime) / (1000 * 60 * 60)),
        isActionable: false
      };
    }
  }

  const hoursRemaining = Math.round(diffMs / (1000 * 60 * 60));
  const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (diffMs < 0) {
    return {
      status: "CLOSED",
      daysRemaining,
      hoursRemaining,
      isActionable: false
    };
  }

  // Closing soon if <= 3 days (or <= 72 hours)
  if (daysRemaining <= 3) {
    return {
      status: "CLOSING_SOON",
      daysRemaining,
      hoursRemaining,
      isActionable: true
    };
  }

  return {
    status: "OPEN",
    daysRemaining,
    hoursRemaining,
    isActionable: true
  };
}

/**
 * Extracts structured OpportunityDetails from a document body and metadata.
 */
export function extractOpportunityDetails(
  title: string | null,
  body: string,
  category: string,
  metadata?: Record<string, unknown>,
  referenceDate: Date = REFERENCE_DATE
): OpportunityDetails | undefined {
  const fullText = `${title ?? ""} ${body}`;
  const lower = fullText.toLowerCase();
  const explicitEntity =
    typeof metadata?.entity_type === "string"
      ? metadata.entity_type.toLowerCase()
      : "";
  const isTimeBoundEntity =
    category === "opportunity" ||
    explicitEntity === "hackathon" ||
    explicitEntity === "job" ||
    explicitEntity === "internship" ||
    explicitEntity === "grant" ||
    explicitEntity === "event";

  if (!isTimeBoundEntity) {
    return undefined;
  }

  // Detect opportunity type strictly for time-bound items
  let oppType: OpportunityType | undefined;
  if (explicitEntity === "hackathon" || lower.includes("hackathon") || lower.includes("buildathon")) oppType = "hackathon";
  else if (lower.includes("internship") || lower.includes("intern")) oppType = "internship";
  else if (lower.includes("fellowship")) oppType = "fellowship";
  else if (lower.includes("grant")) oppType = "grant";
  else if (lower.includes("competition") || lower.includes("challenge")) oppType = "competition";
  else if (lower.includes("scholarship")) oppType = "scholarship";
  else if (explicitEntity === "event" || lower.includes("conference") || lower.includes("summit")) oppType = "conference";
  else if (explicitEntity === "job" || /\b(job|jobs|hiring|open role|apply)\b/.test(lower)) oppType = "job";
  else oppType = "other";

  // Check explicitly provided metadata deadline first
  let deadlineIso: string | null = null;
  let deadlineDisplay: string | null = null;
  let deadlineTimezone: string | undefined;
  let deadlineEvidence: string | undefined;
  let deadlineConfidence: "high" | "medium" | "low" = "medium";
  let deadlineYearUnclear = false;
  let isRolling = false;
  let opensAtIso: string | null = null;

  // Extract dates from text
  const extractedDates = extractDatesFromText(fullText, referenceDate);

  // Look for final deadline
  const finalDeadline = extractedDates.find((d) => d.dateType === "final_deadline");
  const opensDate = extractedDates.find((d) => d.dateType === "opens_at");
  const rollingDate = extractedDates.find((d) => d.dateType === "rolling");

  if (rollingDate) {
    isRolling = true;
    deadlineDisplay = "Rolling applications";
    deadlineEvidence = "Rolling basis";
    deadlineConfidence = "high";
  } else if (finalDeadline) {
    deadlineIso = finalDeadline.isoString;
    deadlineDisplay = finalDeadline.displayString;
    deadlineTimezone = finalDeadline.timezone;
    deadlineEvidence = finalDeadline.originalText;
    deadlineConfidence = finalDeadline.confidence;
    deadlineYearUnclear = finalDeadline.yearUnclear;
  } else if (metadata?.deadline && typeof metadata.deadline === "string") {
    const metaParsed = parseDateString(metadata.deadline, referenceDate);
    if (metaParsed) {
      deadlineIso = metaParsed.isoString;
      deadlineDisplay = metaParsed.displayString;
      deadlineConfidence = metaParsed.confidence;
      deadlineYearUnclear = metaParsed.yearUnclear;
      deadlineEvidence = `Extracted deadline: ${metadata.deadline}`;
    }
  }

  if (opensDate) {
    opensAtIso = opensDate.isoString;
  }

  const explicitClosed = (
    lower.includes("applications are closed") ||
    lower.includes("applications are now closed") ||
    lower.includes("applications closed") ||
    lower.includes("submissions are closed") ||
    lower.includes("submissions closed") ||
    lower.includes("no longer accepting applications") ||
    lower.includes("deadline has passed") ||
    lower.includes("position filled")
  );

  let { status, daysRemaining, hoursRemaining, isActionable } = computeOpportunityStatus(
    deadlineIso,
    isRolling,
    deadlineYearUnclear,
    opensAtIso,
    referenceDate
  );

  if (explicitClosed && status !== "CLOSED") {
    status = "CLOSED";
    isActionable = false;
    deadlineEvidence = deadlineEvidence ? `${deadlineEvidence} (Applications explicitly marked closed)` : "Applications closed";
  }

  // Extract organization
  let organization: string | undefined;
  if (metadata?.organization && typeof metadata.organization === "string") {
    organization = metadata.organization;
  }

  const location = typeof metadata?.location === "string" ? metadata.location : undefined;
  const remote = lower.includes("remote") || metadata?.remote === true;

  return {
    opportunity_type: oppType,
    organization,
    role_or_title: title ?? undefined,
    location,
    remote,
    application_url: typeof metadata?.application_url === "string" ? metadata.application_url : undefined,
    status,
    posted_at: typeof metadata?.posted_at === "string" ? metadata.posted_at : undefined,
    deadline: deadlineIso,
    deadline_display: deadlineDisplay,
    deadline_timezone: deadlineTimezone,
    deadline_evidence: deadlineEvidence,
    deadline_confidence: deadlineConfidence,
    deadline_year_unclear: deadlineYearUnclear,
    days_remaining: daysRemaining,
    hours_remaining: hoursRemaining,
    is_actionable: isActionable,
    source: typeof metadata?.source === "string" ? metadata.source : undefined
  };
}

/**
 * Natural language intent parser for temporal and opportunity queries.
 * Examples:
 * - "AI internships I can still apply to" -> actionableOnly: true, opportunityTypes: ["internship"]
 * - "AI internships closing this week" -> actionableOnly: true, closingSoon: true, daysRemainingRange: { max: 7 }
 * - "Hackathons with at least two weeks left" -> minDaysRemaining: 14, opportunityTypes: ["hackathon"]
 * - "Latest AI jobs" -> recentlyPosted: true, opportunityTypes: ["job"]
 */
export function parseTemporalIntent(query: string): TemporalIntentInfo {
  const lower = query.toLowerCase().trim();

  const isActionablePhrase =
    lower.includes("still apply") ||
    lower.includes("can apply") ||
    lower.includes("still open") ||
    lower.includes("open now") ||
    lower.includes("currently open") ||
    lower.includes("active applications") ||
    lower.includes("accepting applications");

  const isClosingSoon =
    lower.includes("closing soon") ||
    lower.includes("closing this week") ||
    lower.includes("closes this week") ||
    lower.includes("ending soon") ||
    lower.includes("deadline this week") ||
    lower.includes("expiring soon");

  const isRecentlyPosted =
    lower.includes("latest") ||
    lower.includes("recent") ||
    lower.includes("newest") ||
    lower.includes("posted this week") ||
    lower.includes("posted recently") ||
    lower.includes("last 7 days");

  // Opportunity types
  const types: OpportunityType[] = [];
  if (lower.includes("internship") || lower.includes("intern")) types.push("internship");
  if (lower.includes("fellowship")) types.push("fellowship");
  if (lower.includes("hackathon")) types.push("hackathon");
  if (lower.includes("grant")) types.push("grant");
  if (lower.includes("competition")) types.push("competition");
  if (lower.includes("scholarship")) types.push("scholarship");
  if (lower.includes("job") || lower.includes("hiring")) types.push("job");

  // Range extraction: "at least X weeks / days left"
  let minDays: number | undefined;
  let maxDays: number | undefined;

  const minWeeksMatch = /(?:at\s+least|more\s+than)\s+(\d+)\s+weeks?/i.exec(lower);
  if (minWeeksMatch) minDays = parseInt(minWeeksMatch[1], 10) * 7;

  const minDaysMatch = /(?:at\s+least|more\s+than)\s+(\d+)\s+days?/i.exec(lower);
  if (minDaysMatch) minDays = parseInt(minDaysMatch[1], 10);

  if (isClosingSoon) {
    maxDays = 7;
  }

  const thisMonthMatch = lower.includes("this month") || lower.includes("deadlines this month");

  const isTemporalQuery =
    isActionablePhrase ||
    isClosingSoon ||
    isRecentlyPosted ||
    thisMonthMatch ||
    minDays !== undefined ||
    maxDays !== undefined;

  let detectedIntentSummary: string | undefined;
  if (isActionablePhrase) detectedIntentSummary = "Filter: Applications genuinely open & actionable right now";
  else if (isClosingSoon) detectedIntentSummary = "Filter: Opportunities closing within 7 days";
  else if (minDays) detectedIntentSummary = `Filter: At least ${minDays} days remaining before deadline`;
  else if (isRecentlyPosted) detectedIntentSummary = "Prioritize: Recently posted opportunities";

  return {
    isTemporalQuery,
    actionableOnly: isActionablePhrase || isClosingSoon,
    closingSoon: isClosingSoon,
    recentlyPosted: isRecentlyPosted,
    opportunityTypes: types.length > 0 ? types : undefined,
    daysRemainingRange: minDays !== undefined || maxDays !== undefined ? { min: minDays, max: maxDays } : undefined,
    detectedStatus: isActionablePhrase ? "OPEN" : (isClosingSoon ? "CLOSING_SOON" : undefined),
    detectedIntentSummary
  };
}
