import { useState, useEffect, useRef } from "react";
import { Bell, CheckCheck, Trash2, Package, FileText, X, CheckCircle } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import { supabase } from "../utils/supabase";

interface AppNotification {
  id: string;
  type: "lost_approved" | "claim_approved" | "lost_rejected" | "claim_rejected";
  itemName: string;
  message: string;
  timestamp: string;
  read: boolean;
}

const NOTIF_KEY = (uid: string) => `cac_notifications_${uid}`;
const SEEN_KEY  = (uid: string) => `cac_seen_${uid}`;

function loadNotifs(uid: string): AppNotification[] {
  try { return JSON.parse(localStorage.getItem(NOTIF_KEY(uid)) || "[]"); }
  catch { return []; }
}
function saveNotifs(uid: string, notifs: AppNotification[]) {
  localStorage.setItem(NOTIF_KEY(uid), JSON.stringify(notifs));
}
function loadSeen(uid: string): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY(uid)) || "[]")); }
  catch { return new Set(); }
}
function saveSeen(uid: string, seen: Set<string>) {
  localStorage.setItem(SEEN_KEY(uid), JSON.stringify([...seen]));
}

function timeAgo(iso: string): string {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function makeNotif(
  type: AppNotification["type"],
  itemId: string,
  itemName: string
): AppNotification {
  const approved = type.endsWith("approved");
  const isLost = type.startsWith("lost");
  return {
    id: `${itemId}_${type}_${Date.now()}`,
    type,
    itemName,
    message: approved
      ? isLost
        ? `Your lost item report for "${itemName}" was approved by an admin.`
        : `Your claim request for "${itemName}" was approved by an admin.`
      : isLost
        ? `Your lost item report for "${itemName}" was not approved.`
        : `Your claim request for "${itemName}" was not approved.`,
    timestamp: new Date().toISOString(),
    read: false,
  };
}

export default function NotificationBell() {
  const [open, setOpen]   = useState(false);
  const [uid,  setUid]    = useState<string | null>(null);
  const [notifs, setNotifs] = useState<AppNotification[]>([]);
  const panelRef = useRef<HTMLDivElement>(null);

  // ── Auth ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => setUid(user?.id ?? null));
  }, []);

  // ── Load from localStorage ────────────────────────────────────────────────
  useEffect(() => {
    if (!uid) return;
    setNotifs(loadNotifs(uid));
  }, [uid]);

  // ── Check existing approved items on mount ────────────────────────────────
  useEffect(() => {
    if (!uid) return;

    const check = async () => {
      const seen = loadSeen(uid);
      const fresh: AppNotification[] = [];

      // lost_items
      const { data: lost } = await supabase
        .from("lost_items")
        .select("id, item_name, status")
        .eq("reported_by", uid);

      (lost || []).forEach(item => {
        const key = `lost_${item.id}_${item.status}`;
        if (!seen.has(key) && (item.status === "approved" || item.status === "rejected")) {
          const type: AppNotification["type"] = item.status === "approved" ? "lost_approved" : "lost_rejected";
          fresh.push(makeNotif(type, item.id, item.item_name));
          seen.add(key);
        }
      });

      // claim_items
      const { data: claims } = await supabase
        .from("claim_items")
        .select("id, item_type, item_description, status")
        .eq("submitted_by", uid);

      (claims || []).forEach(item => {
        const name = item.item_type || item.item_description || "Item";
        const key = `claim_${item.id}_${item.status}`;
        if (!seen.has(key) && (item.status === "approved" || item.status === "rejected")) {
          const type: AppNotification["type"] = item.status === "approved" ? "claim_approved" : "claim_rejected";
          fresh.push(makeNotif(type, item.id, name));
          seen.add(key);
        }
      });

      if (fresh.length > 0) {
        const current = loadNotifs(uid);
        const merged  = [...fresh, ...current].slice(0, 50);
        saveNotifs(uid, merged);
        saveSeen(uid, seen);
        setNotifs(merged);
        fresh.filter(n => n.type.endsWith("approved")).forEach(n =>
          toast.success(n.message, { duration: 5000, icon: "✅" })
        );
      } else {
        saveSeen(uid, seen);
      }
    };

    check();
  }, [uid]);

  // ── Real-time subscriptions ───────────────────────────────────────────────
  useEffect(() => {
    if (!uid) return;

    const add = (notif: AppNotification) => {
      setNotifs(prev => {
        const merged = [notif, ...prev].slice(0, 50);
        saveNotifs(uid, merged);
        return merged;
      });
      const seen = loadSeen(uid);
      seen.add(`${notif.type.startsWith("lost") ? "lost" : "claim"}_${notif.id.split("_")[0]}_${notif.type.split("_")[1]}`);
      saveSeen(uid, seen);

      if (notif.type.endsWith("approved")) {
        toast.success(notif.message, { duration: 6000, icon: "✅" });
      } else {
        toast.error(notif.message, { duration: 6000 });
      }
    };

    const ch = supabase
      .channel("user_item_status_changes")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "lost_items" }, payload => {
        const n = payload.new as any;
        const o = payload.old as any;
        if (n.reported_by !== uid) return;
        if (n.status === o?.status) return;
        if (n.status === "approved") add(makeNotif("lost_approved", n.id, n.item_name));
        if (n.status === "rejected") add(makeNotif("lost_rejected", n.id, n.item_name));
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "claim_items" }, payload => {
        const n = payload.new as any;
        const o = payload.old as any;
        if (n.submitted_by !== uid) return;
        if (n.status === o?.status) return;
        const name = n.item_type || n.item_description || "Item";
        if (n.status === "approved") add(makeNotif("claim_approved", n.id, name));
        if (n.status === "rejected") add(makeNotif("claim_rejected", n.id, name));
      })
      .subscribe();

    return () => { ch.unsubscribe(); };
  }, [uid]);

  // ── Click outside to close ────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false);
    };
    if (open) document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  // ── Helpers ───────────────────────────────────────────────────────────────
  const unread = notifs.filter(n => !n.read).length;

  const markAll = () => {
    const updated = notifs.map(n => ({ ...n, read: true }));
    setNotifs(updated);
    if (uid) saveNotifs(uid, updated);
  };

  const clearAll = () => {
    setNotifs([]);
    if (uid) saveNotifs(uid, []);
  };

  const markOne = (id: string) => {
    const updated = notifs.map(n => n.id === id ? { ...n, read: true } : n);
    setNotifs(updated);
    if (uid) saveNotifs(uid, updated);
  };

  const dismiss = (id: string) => {
    const updated = notifs.filter(n => n.id !== id);
    setNotifs(updated);
    if (uid) saveNotifs(uid, updated);
  };

  const iconFor = (type: AppNotification["type"]) => {
    if (type.startsWith("lost")) return <FileText size={15} />;
    return <Package size={15} />;
  };
  const colorFor = (type: AppNotification["type"]) => {
    if (type.endsWith("approved")) return { bg: "#dcfce7", color: "#16a34a" };
    return { bg: "#fee2e2", color: "#dc2626" };
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="relative" ref={panelRef}>
      {/* Bell button */}
      <button
        onClick={() => { setOpen(o => !o); if (!open && unread > 0) markAll(); }}
        className="relative flex items-center justify-center w-9 h-9 rounded-lg text-white hover:bg-white/20 transition-colors"
        aria-label={`Notifications${unread > 0 ? ` (${unread} unread)` : ""}`}>
        <Bell size={20} />
        {unread > 0 && (
          <motion.span
            initial={{ scale: 0 }} animate={{ scale: 1 }}
            className="absolute -top-1 -right-1 min-w-[18px] h-[18px] flex items-center justify-center rounded-full text-white text-[10px] font-bold px-1"
            style={{ backgroundColor: "#FF746C" }}>
            {unread > 9 ? "9+" : unread}
          </motion.span>
        )}
      </button>

      {/* Panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden z-50">

            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <Bell size={16} style={{ color: "#54a5d5" }} />
                <h3 className="font-bold text-gray-800 text-sm">Notifications</h3>
                {unread > 0 && (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full text-white" style={{ backgroundColor: "#FF746C" }}>
                    {unread} new
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {notifs.length > 0 && (
                  <>
                    <button onClick={markAll} title="Mark all read"
                      className="p-1.5 rounded-lg hover:bg-gray-100 transition-colors text-gray-500">
                      <CheckCheck size={15} />
                    </button>
                    <button onClick={clearAll} title="Clear all"
                      className="p-1.5 rounded-lg hover:bg-gray-100 transition-colors text-gray-500">
                      <Trash2 size={15} />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* List */}
            <div className="max-h-96 overflow-y-auto">
              {notifs.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center px-6">
                  <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3" style={{ backgroundColor: "#e8f4fa" }}>
                    <Bell size={24} style={{ color: "#54a5d5" }} />
                  </div>
                  <p className="font-medium text-gray-700 text-sm">You're all caught up!</p>
                  <p className="text-gray-400 text-xs mt-1">Notifications will appear here when admins review your submissions.</p>
                </div>
              ) : (
                notifs.map(n => {
                  const c = colorFor(n.type);
                  return (
                    <motion.div
                      key={n.id}
                      initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
                      className={`flex items-start gap-3 px-4 py-3 border-b border-gray-50 hover:bg-gray-50 transition-colors cursor-pointer ${!n.read ? "bg-blue-50/40" : ""}`}
                      onClick={() => markOne(n.id)}>
                      {/* Icon */}
                      <div className="w-8 h-8 rounded-xl shrink-0 flex items-center justify-center mt-0.5"
                        style={{ backgroundColor: c.bg, color: c.color }}>
                        {n.type.endsWith("approved")
                          ? <CheckCircle size={15} />
                          : iconFor(n.type)}
                      </div>
                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm leading-snug ${n.read ? "text-gray-600" : "text-gray-800 font-medium"}`}>
                          {n.message}
                        </p>
                        <p className="text-xs text-gray-400 mt-0.5">{timeAgo(n.timestamp)}</p>
                      </div>
                      {/* Unread dot + dismiss */}
                      <div className="flex flex-col items-center gap-2 shrink-0">
                        {!n.read && (
                          <div className="w-2 h-2 rounded-full mt-1" style={{ backgroundColor: "#54a5d5" }} />
                        )}
                        <button onClick={e => { e.stopPropagation(); dismiss(n.id); }}
                          className="p-1 rounded hover:bg-gray-200 transition-colors text-gray-400 hover:text-gray-600">
                          <X size={11} />
                        </button>
                      </div>
                    </motion.div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            {notifs.length > 0 && (
              <div className="px-4 py-2.5 border-t border-gray-100 bg-gray-50">
                <p className="text-xs text-center text-gray-400">
                  Notifications are saved on this device
                </p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
