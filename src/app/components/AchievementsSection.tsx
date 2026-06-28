import { useState, useEffect, useRef } from "react";
import { Lock, CheckCircle, X, Trophy } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { supabase } from "../utils/supabase";
import { ImageWithFallback } from "./figma/ImageWithFallback";

import badge1 from "../../imports/1.png";
import badge2 from "../../imports/2.png";
import badge3 from "../../imports/3.png";
import badge4 from "../../imports/4.png";
import badge5 from "../../imports/5.png";
import badge6 from "../../imports/6.png";

// ─── Static badge definitions ─────────────────────────────────────────────────

const BADGE_DEFS = [
  {
    key: "first_report",
    name: "First Report",
    image: badge1,
    description: "Submitted your first lost or found report.",
    defaultGoal: 1,
  },
  {
    key: "bruin_match",
    name: "BruinMatch Success",
    image: badge2,
    description: "Received your first potential match on a report.",
    defaultGoal: 1,
  },
  {
    key: "helpful_bruin",
    name: "Helpful Bruin",
    image: badge3,
    description: "Successfully returned an item to its owner.",
    defaultGoal: 1,
  },
  {
    key: "qr_creator",
    name: "QR Creator",
    image: badge4,
    description: "Generated your first QR recovery tag.",
    defaultGoal: 1,
  },
  {
    key: "explorer",
    name: "Explorer",
    image: badge5,
    description: "Used the interactive campus map.",
    defaultGoal: 1,
  },
  {
    key: "campus_hero",
    name: "Campus Hero",
    image: badge6,
    description: "Helped reunite 10 lost items with their owners.",
    defaultGoal: 10,
  },
];

interface DBBadge {
  badge_key: string;
  earned: boolean;
  progress: number;
  goal: number;
  earned_at: string | null;
}

interface MergedBadge {
  key: string;
  name: string;
  image: string;
  description: string;
  earned: boolean;
  progress: number;
  goal: number;
  earned_at: string | null;
}

// ─── Sparkle overlay ──────────────────────────────────────────────────────────

function Sparkles() {
  const angles = [0, 60, 120, 180, 240, 300];
  return (
    <div className="absolute inset-0 pointer-events-none overflow-visible">
      {angles.map((deg, i) => (
        <motion.div key={i}
          className="absolute w-2 h-2 rounded-full"
          style={{
            top: "50%", left: "50%",
            background: i % 2 === 0 ? "#FF746C" : "#54A5D5",
          }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
          animate={{
            x: Math.cos((deg * Math.PI) / 180) * 38,
            y: Math.sin((deg * Math.PI) / 180) * 38,
            opacity: 0, scale: 0,
          }}
          transition={{ duration: 0.6, ease: "easeOut", delay: i * 0.04 }}
        />
      ))}
    </div>
  );
}

// ─── Badge card ───────────────────────────────────────────────────────────────

function BadgeCard({
  badge, justEarned, onClick,
}: {
  badge: MergedBadge;
  justEarned: boolean;
  onClick: () => void;
}) {
  return (
    <motion.button
      onClick={onClick}
      whileHover={{ scale: 1.04 }}
      whileTap={{ scale: 0.97 }}
      animate={justEarned ? { scale: [1, 1.18, 1] } : {}}
      transition={justEarned ? { duration: 0.5, ease: "easeInOut" } : { type: "spring", stiffness: 300 }}
      className="relative flex flex-col items-center gap-2 p-4 rounded-2xl bg-white border border-gray-100 shadow-sm hover:shadow-md transition-shadow cursor-pointer text-center focus:outline-none"
      style={badge.earned ? {
        boxShadow: justEarned
          ? "0 0 0 3px #FF746C, 0 4px 20px rgba(255,116,108,0.35)"
          : "0 0 0 2px rgba(84,165,213,0.3), 0 4px 12px rgba(84,165,213,0.15)",
      } : {}}>

      {/* Badge image — fills ~75% of card width */}
      <div className="relative w-full aspect-square flex items-center justify-center">
        {justEarned && <Sparkles />}

        <ImageWithFallback
          src={badge.image}
          alt={badge.name}
          className="w-full h-full object-contain"
          style={badge.earned ? {} : { filter: "grayscale(100%)", opacity: 0.4 }}
        />

        {/* Lock overlay */}
        {!badge.earned && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="bg-gray-800/55 rounded-full p-2">
              <Lock size={18} color="#fff" />
            </div>
          </div>
        )}

        {/* Earned checkmark */}
        {badge.earned && (
          <motion.div
            initial={justEarned ? { scale: 0 } : { scale: 1 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 400, delay: 0.15 }}
            className="absolute top-0 right-0 bg-green-500 rounded-full p-1 shadow">
            <CheckCircle size={15} color="#fff" />
          </motion.div>
        )}
      </div>

      {/* Name */}
      <p className="text-sm font-semibold text-gray-700 leading-tight">{badge.name}</p>

      {/* Status */}
      {badge.earned ? (
        <span className="text-[10px] font-medium text-green-600 bg-green-50 px-2 py-0.5 rounded-full">
          Earned
        </span>
      ) : (
        <span className="text-[10px] text-gray-400">
          {badge.goal > 1 ? `${badge.progress} / ${badge.goal}` : "Locked"}
        </span>
      )}
    </motion.button>
  );
}

// ─── Modal ────────────────────────────────────────────────────────────────────

function BadgeModal({ badge, onClose }: { badge: MergedBadge; onClose: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
      onClick={onClose}>
      <motion.div
        initial={{ scale: 0.88, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.88, opacity: 0 }}
        transition={{ type: "spring", stiffness: 320, damping: 28 }}
        className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 relative"
        onClick={e => e.stopPropagation()}>
        <button onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-gray-100 transition-colors">
          <X size={18} className="text-gray-500" />
        </button>

        {/* Badge image */}
        <div className="flex justify-center mb-4">
          <div className="relative">
            <ImageWithFallback
              src={badge.image} alt={badge.name}
              className="w-52 h-52 object-contain"
              style={badge.earned ? {
                filter: "drop-shadow(0 0 12px rgba(84,165,213,0.5))",
              } : { filter: "grayscale(100%)", opacity: 0.45 }}
            />
            {!badge.earned && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="bg-gray-700/60 rounded-full p-2">
                  <Lock size={20} color="#fff" />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Info */}
        <h3 className="text-xl font-bold text-gray-800 text-center mb-1">{badge.name}</h3>
        <p className="text-sm text-gray-500 text-center mb-4">{badge.description}</p>

        {/* Progress */}
        {!badge.earned && badge.goal > 1 && (
          <div className="mb-4">
            <div className="flex justify-between text-xs text-gray-500 mb-1">
              <span>Progress</span>
              <span>{badge.progress} / {badge.goal}</span>
            </div>
            <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
              <motion.div
                className="h-full rounded-full"
                style={{ backgroundColor: "#54A5D5" }}
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(100, (badge.progress / badge.goal) * 100)}%` }}
                transition={{ duration: 0.6, ease: "easeOut" }}
              />
            </div>
          </div>
        )}

        {/* Earned date */}
        {badge.earned && badge.earned_at && (
          <div className="flex items-center justify-center gap-1.5 text-sm text-green-600 bg-green-50 rounded-xl py-2 px-3">
            <CheckCircle size={15} />
            <span>Earned on {new Date(badge.earned_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</span>
          </div>
        )}

        {!badge.earned && (
          <div className="flex items-center justify-center gap-1.5 text-sm text-gray-400 bg-gray-50 rounded-xl py-2 px-3">
            <Lock size={14} />
            <span>Keep using Claim at Creek to unlock!</span>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function AchievementsSection({ userId }: { userId: string }) {
  const [badges, setBadges] = useState<MergedBadge[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedBadge, setSelectedBadge] = useState<MergedBadge | null>(null);
  const [justEarnedKeys, setJustEarnedKeys] = useState<Set<string>>(new Set());
  const prevEarnedRef = useRef<Set<string>>(new Set());

  const merge = (rows: DBBadge[]): MergedBadge[] =>
    BADGE_DEFS.map(def => {
      const row = rows.find(r => r.badge_key === def.key);
      return {
        key: def.key,
        name: def.name,
        image: def.image as unknown as string,
        description: def.description,
        earned: row?.earned ?? false,
        progress: row?.progress ?? 0,
        goal: row?.goal ?? def.defaultGoal,
        earned_at: row?.earned_at ?? null,
      };
    });

  const fetchBadges = async () => {
    const { data, error } = await supabase
      .from("user_badges")
      .select("badge_key, earned, progress, goal, earned_at")
      .eq("user_id", userId);

    if (error) {
      // Table might not exist yet — show all locked
      setBadges(merge([]));
      setLoading(false);
      return;
    }

    const merged = merge(data || []);

    // Detect newly earned badges for animation
    const nowEarned = new Set(merged.filter(b => b.earned).map(b => b.key));
    const newlyEarned = new Set<string>();
    nowEarned.forEach(k => {
      if (!prevEarnedRef.current.has(k)) newlyEarned.add(k);
    });
    if (newlyEarned.size > 0) {
      setJustEarnedKeys(newlyEarned);
      setTimeout(() => setJustEarnedKeys(new Set()), 1000);
    }
    prevEarnedRef.current = nowEarned;

    setBadges(merged);
    setLoading(false);
  };

  useEffect(() => {
    if (!userId) return;
    fetchBadges();

    // Real-time subscription
    const ch = supabase
      .channel(`user_badges_${userId}`)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "user_badges",
        filter: `user_id=eq.${userId}`,
      }, () => fetchBadges())
      .subscribe();

    return () => { ch.unsubscribe(); };
  }, [userId]);

  const earnedCount = badges.filter(b => b.earned).length;
  const pct = Math.round((earnedCount / 6) * 100);

  if (loading) {
    return (
      <div className="mt-8 bg-white rounded-xl shadow-md p-6 border border-gray-100 flex items-center gap-3">
        <div className="w-6 h-6 border-3 border-[#54a5d5]/30 border-t-[#54a5d5] rounded-full animate-spin" />
        <p className="text-sm text-gray-500">Loading achievements…</p>
      </div>
    );
  }

  return (
    <>
      <div className="mt-8 bg-white rounded-xl shadow-md border border-gray-100 overflow-hidden">
        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b border-gray-100">
          <div className="flex items-center gap-2 mb-3">
            <Trophy size={20} style={{ color: "#FF746C" }} />
            <h3 className="text-xl font-bold text-gray-800">Achievements</h3>
          </div>

          {/* Progress */}
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">Progress</span>
            <span className="text-sm font-bold" style={{ color: "#54A5D5" }}>
              {earnedCount} / 6 Badges Earned
            </span>
          </div>
          <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
            <motion.div
              className="h-full rounded-full"
              style={{ background: "linear-gradient(to right, #54A5D5, #FF746C)" }}
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.8, ease: "easeOut" }}
            />
          </div>
        </div>

        {/* Badge grid — 3 × 2 */}
        <div className="p-4 grid grid-cols-3 gap-4">
          {badges.map(badge => (
            <BadgeCard
              key={badge.key}
              badge={badge}
              justEarned={justEarnedKeys.has(badge.key)}
              onClick={() => setSelectedBadge(badge)}
            />
          ))}
        </div>
      </div>

      {/* Modal */}
      <AnimatePresence>
        {selectedBadge && (
          <BadgeModal badge={selectedBadge} onClose={() => setSelectedBadge(null)} />
        )}
      </AnimatePresence>
    </>
  );
}
