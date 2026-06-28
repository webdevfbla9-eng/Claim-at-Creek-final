import { supabase } from "../utils/supabase";

export type BadgeKey =
  | "first_report"
  | "bruin_match"
  | "helpful_bruin"
  | "qr_creator"
  | "explorer"
  | "campus_hero";

const BADGE_NAMES: Record<BadgeKey, string> = {
  first_report:   "First Report",
  bruin_match:    "BruinMatch Success",
  helpful_bruin:  "Helpful Bruin",
  qr_creator:     "QR Creator",
  explorer:       "Explorer",
  campus_hero:    "Campus Hero",
};

const BADGE_GOALS: Record<BadgeKey, number> = {
  first_report:   1,
  bruin_match:    1,
  helpful_bruin:  1,
  qr_creator:     1,
  explorer:       1,
  campus_hero:    10,
};

/**
 * Award a badge (or increment progress toward it) for the current user.
 * Safe to call multiple times — uses upsert with conflict resolution.
 */
export async function awardBadge(userId: string, key: BadgeKey): Promise<void> {
  if (!userId) return;

  const goal = BADGE_GOALS[key];

  try {
    // Check current state
    const { data: existing } = await supabase
      .from("user_badges")
      .select("earned, progress")
      .eq("user_id", userId)
      .eq("badge_key", key)
      .single();

    if (existing?.earned) return; // Already earned, nothing to do

    const newProgress = Math.min(goal, (existing?.progress ?? 0) + 1);
    const nowEarned = newProgress >= goal;

    await supabase.from("user_badges").upsert(
      {
        user_id: userId,
        badge_key: key,
        badge_name: BADGE_NAMES[key],
        earned: nowEarned,
        progress: newProgress,
        goal,
        earned_at: nowEarned ? new Date().toISOString() : null,
      },
      { onConflict: "user_id,badge_key" }
    );
  } catch {
    // Badge table might not be set up yet — fail silently
  }
}
