/**
 * Enrollment numbers are stored in capitals without spaces (e.g. IPMB01232407), and the lookup is case-sensitive.
 * The input boxes only *look* uppercase (CSS), so what the student actually typed must be normalised here.
 */
export function normalizeEnrollmentNo(input: string): string {
  return input.replace(/\s+/g, "").toUpperCase();
}

/**
 * Roll numbers follow the same rule (e.g. BPC20242508). Returns null if empty or if it has any character other than
 * letters, digits, / _ - (this also keeps the value safe to place inside a Supabase .or() filter).
 */
export function parseRollNo(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const rollNo = normalizeEnrollmentNo(input);
  return /^[A-Z0-9/_-]{1,40}$/.test(rollNo) ? rollNo : null;
}

/** Every new enrollment number starts with this (letters O and I), then session digits and serial: IPMBOI262701. */
export const ENROLLMENT_PREFIX = "IPMBOI";
/** Numbers issued to college 01 before the change (digits 0 and 1). They stay valid and look almost the same. */
const OLD_LOOKALIKE_PREFIX = "IPMB01";

/**
 * Stored values an enrollment number typed by a student may refer to. IPMBOI... and IPMB01... are easily mixed up,
 * so either spelling finds the student. nextEnrollmentNo() never reuses a serial across the two, so only one can exist.
 */
export function enrollmentLookupValues(input: string): string[] {
  const value = normalizeEnrollmentNo(input);
  const match = value.match(/^IPMB[O0][I1](.*)$/);
  return match ? [`${ENROLLMENT_PREFIX}${match[1]}`, `${OLD_LOOKALIKE_PREFIX}${match[1]}`] : [value];
}

/** Prefixes whose serials must be taken into account when allotting the next number of a session (e.g. "2627"). */
export function enrollmentSeriesPrefixes(sessionDigits: string): string[] {
  return [`${ENROLLMENT_PREFIX}${sessionDigits}`, `${OLD_LOOKALIKE_PREFIX}${sessionDigits}`];
}

/** Next number of the session: one more than the highest serial in `existing`, shared by all colleges. */
export function nextEnrollmentNo(sessionDigits: string, existing: string[]): string {
  let highest = 0;
  for (const prefix of enrollmentSeriesPrefixes(sessionDigits)) {
    for (const value of existing) {
      const serial = value.startsWith(prefix) ? value.slice(prefix.length) : "";
      if (/^\d+$/.test(serial)) highest = Math.max(highest, parseInt(serial, 10));
    }
  }
  return `${ENROLLMENT_PREFIX}${sessionDigits}${String(highest + 1).padStart(2, "0")}`;
}
