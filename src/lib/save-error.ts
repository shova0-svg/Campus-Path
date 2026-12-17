/**
 * Why a write failed, in words a student can act on.
 *
 * The Account Center used to show one generic "Could not save profile" message
 * for every failure, so a row-level security rejection, a duplicate key and
 * a dropped connection looked identical. This maps the error the backend
 * actually returned to a short bilingual reason.
 */

/** The bits of a Supabase error the app needs. */
interface DbError {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

function isDbError(value: unknown): value is DbError {
  return typeof value === "object" && value !== null;
}

/**
 * A short, human-readable reason for a failed write.
 *
 * The backend's own message is kept as the detail, so nothing is hidden, but
 * the headline is the part the student can do something about.
 */
export function describeSaveError(error: unknown): string {
  const err = isDbError(error) ? error : null;
  const code = err?.code ?? "";
  const raw = err?.message ?? (error instanceof Error ? error.message : String(error ?? ""));

  if (code === "42501" || /row-level security/i.test(raw)) {
    return "প্রোফাইল সেভ করার অনুমতি নেই / Permission denied while saving your profile.";
  }
  if (code === "23505" || /duplicate key/i.test(raw)) {
    return "এই তথ্যটা আগেই আছে / This record already exists.";
  }
  if (code === "PGRST205" || /Could not find the table/i.test(raw)) {
    return "ডেটাবেসে এই টেবিল নেই / This table is missing from the database.";
  }
  if (code === "PGRST204" || /Could not find the .* column/i.test(raw)) {
    return "ডেটাবেসে এই কলামটি নেই / This column is missing from the database.";
  }
  if (/Failed to fetch|NetworkError|ERR_NETWORK/i.test(raw)) {
    return "ইন্টারনেট সংযোগ নেই / No network connection.";
  }
  if (raw) return `সেভ করা যায়নি / Could not save: ${raw}`;
  return "সেভ করা যায়নি / Could not save.";
}
