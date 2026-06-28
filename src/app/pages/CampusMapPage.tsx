import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router";
import {
  Home, Search, X, ZoomIn, ZoomOut, Maximize2,
  Smartphone, Key, Package, Shirt, Droplets, CreditCard,
  BookOpen, MapPin, ChevronRight, Clock, User, Tag,
  CheckCircle, Filter,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import { supabase } from "../utils/supabase";
import { awardBadge } from "../utils/badges";
import { ImageWithFallback } from "../components/figma/ImageWithFallback";
import bearLogo from "../../imports/bear_2.png";
import { publicAnonKey } from "/utils/supabase/info";

interface FoundItem {
  id: string;
  item_name: string;
  item_type: string;
  found_location: string;
  item_description: string;
  reporter_name: string;
  reporter_email: string;
  phone_number: string;
  image_url: string | null;
  color: string | null;
  approved: boolean;
  created_at: string;
}

// ─── Campus geometry ──────────────────────────────────────────────────────────
// SVG canvas: 960 × 640
// Based on the actual Cherry Creek HS campus map

const SVG_W = 960;
const SVG_H = 640;

// Buildings that match found_items.found_location values
const BUILDINGS = [
  {
    id: "West",
    label: "West",
    fill: "#fde68a", stroke: "#f59e0b", textColor: "#78350f",
    // large L-shaped IC/West building, left-center
    shape: "poly",
    points: "215,158 460,158 460,188 488,188 488,298 460,298 460,432 215,432",
    textX: 338, textY: 300,
  },
  {
    id: "IC",
    label: "IC",
    fill: "#fcd34d", stroke: "#d97706", textColor: "#78350f",
    // central connecting section between West & East
    shape: "rect",
    x: 488, y: 220, w: 88, h: 145,
    textX: 532, textY: 298,
  },
  {
    id: "East",
    label: "East",
    fill: "#93c5fd", stroke: "#2563eb", textColor: "#1e3a5f",
    shape: "rect",
    x: 576, y: 158, w: 200, h: 274,
    textX: 676, textY: 300,
  },
  {
    id: "Fine Arts",
    label: "Fine Arts",
    fill: "#fbcfe8", stroke: "#db2777", textColor: "#831843",
    shape: "rect",
    x: 215, y: 432, w: 170, h: 118,
    textX: 300, textY: 496,
  },
];

// Marker anchor points per location
const BUILDING_ANCHOR: Record<string, { x: number; y: number }> = {
  "West":      { x: 338, y: 295 },
  "IC":        { x: 532, y: 293 },
  "East":      { x: 676, y: 295 },
  "Fine Arts": { x: 300, y: 490 },
};

const SPREAD = [
  { dx: 0, dy: 0 }, { dx: 30, dy: -20 }, { dx: -30, dy: -20 },
  { dx: 30, dy: 20 }, { dx: -30, dy: 20 }, { dx: 0, dy: -34 },
  { dx: 0, dy: 34 },  { dx: 44, dy: 0 },  { dx: -44, dy: 0 },
];

// ─── Category config ──────────────────────────────────────────────────────────

const CAT_CONFIG: Record<string, { Icon: any; color: string; bg: string; label: string }> = {
  "Electronics":    { Icon: Smartphone, color: "#54A5D5", bg: "#dbeafe", label: "Electronics" },
  "Clothing":       { Icon: Shirt,      color: "#FF746C", bg: "#fee2e2", label: "Clothing"    },
  "Accessories":    { Icon: Tag,        color: "#F59E0B", bg: "#fef9c3", label: "Accessories" },
  "School Supplies":{ Icon: BookOpen,   color: "#10B981", bg: "#dcfce7", label: "School Supplies" },
  "Keys":           { Icon: Key,        color: "#8B5CF6", bg: "#f3e8ff", label: "Keys"        },
  "Bag / Backpack": { Icon: Package,    color: "#EC4899", bg: "#fce7f3", label: "Bags"        },
  "Water Bottle":   { Icon: Droplets,   color: "#06B6D4", bg: "#cffafe", label: "Water Bottles" },
  "ID / Cards":     { Icon: CreditCard, color: "#64748B", bg: "#f1f5f9", label: "IDs"         },
  "Other":          { Icon: Package,    color: "#6B7280", bg: "#f3f4f6", label: "Other"       },
};
function catFor(type: string) { return CAT_CONFIG[type] ?? CAT_CONFIG["Other"]; }

const FILTER_TABS = [
  { key: "all",          label: "All" },
  { key: "Electronics",  label: "Electronics" },
  { key: "Bag / Backpack", label: "Bags" },
  { key: "Keys",         label: "Keys" },
  { key: "Clothing",     label: "Clothing" },
  { key: "Water Bottle", label: "Water Bottles" },
  { key: "ID / Cards",   label: "IDs" },
  { key: "Other",        label: "Other" },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function positionedMarkers(items: FoundItem[], zoom: number) {
  const groups: Record<string, FoundItem[]> = {};
  items.forEach(it => {
    const k = it.found_location || "Other";
    (groups[k] = groups[k] || []).push(it);
  });
  return Object.entries(groups).flatMap(([loc, grp]) => {
    const anchor = BUILDING_ANCHOR[loc] ?? { x: SVG_W / 2, y: SVG_H / 2 };
    return grp.map((it, i) => {
      const sp = zoom >= 1.5 ? SPREAD[i % SPREAD.length] : { dx: 0, dy: 0 };
      return { ...it, mx: anchor.x + sp.dx, my: anchor.y + sp.dy };
    });
  });
}

// ─── SVG subcomponents ────────────────────────────────────────────────────────

function ClusterBadge({ count, type, x, y, isSelected, onClick, onHover }:
  { count: number; type: string; x: number; y: number; isSelected: boolean;
    onClick: () => void; onHover: (v: string | null) => void }) {
  const cfg = catFor(type);
  const r = count > 9 ? 22 : 18;
  return (
    <g transform={`translate(${x},${y - 38})`} style={{ cursor: "pointer" }}
      onClick={onClick}
      onMouseEnter={() => onHover(`${count} item${count > 1 ? "s" : ""}`)}
      onMouseLeave={() => onHover(null)}>
      <circle r={r + 6} fill={isSelected ? "#FF746C" : cfg.color} opacity={0.2} />
      <circle r={r} fill={isSelected ? "#FF746C" : cfg.color} stroke="#fff" strokeWidth={2.5} />
      <text textAnchor="middle" dominantBaseline="central" fill="#fff"
        fontSize={count > 9 ? 10 : 11} fontWeight="700">{count}</text>
    </g>
  );
}

function SingleMarker({ item, x, y, isSelected, onClick, onHover }:
  { item: FoundItem; x: number; y: number; isSelected: boolean;
    onClick: () => void; onHover: (v: string | null) => void }) {
  const cfg = catFor(item.item_type);
  const r = isSelected ? 18 : 14;
  return (
    <g transform={`translate(${x},${y - 28})`} style={{ cursor: "pointer" }}
      onClick={onClick}
      onMouseEnter={() => onHover(item.item_name)}
      onMouseLeave={() => onHover(null)}>
      {isSelected && <circle r={26} fill={isSelected ? "#FF746C" : cfg.color} opacity={0.22} />}
      <circle r={r} fill={isSelected ? "#FF746C" : cfg.color} stroke="#fff" strokeWidth={2.5}
        style={{ transition: "r .12s" }} />
      {/* pin tail */}
      <polygon points={`-5,${r - 2} 5,${r - 2} 0,${r + 8}`}
        fill={isSelected ? "#FF746C" : cfg.color} />
    </g>
  );
}

// ─── Campus SVG ───────────────────────────────────────────────────────────────

function CampusSVG({
  filtered, scale, selected, buildingFilter, hoveredBuilding,
  onBuildingClick, onBuildingHover, onMarkerClick, onMarkerHover, tooltip,
}: {
  filtered: FoundItem[]; scale: number; selected: FoundItem | null;
  buildingFilter: string; hoveredBuilding: string | null;
  onBuildingClick: (id: string) => void; onBuildingHover: (id: string | null) => void;
  onMarkerClick: (item: FoundItem) => void; onMarkerHover: (t: string | null, x: number, y: number) => void;
  tooltip: { text: string; x: number; y: number } | null;
}) {
  const grouped: Record<string, FoundItem[]> = {};
  filtered.forEach(it => {
    const k = it.found_location || "Other";
    (grouped[k] = grouped[k] || []).push(it);
  });

  const spread = positionedMarkers(filtered, scale);

  return (
    <svg viewBox={`0 0 ${SVG_W} ${SVG_H}`} className="w-full h-full"
      xmlns="http://www.w3.org/2000/svg" style={{ display: "block" }}>
      {/* ── Campus grass background */}
      <rect width={SVG_W} height={SVG_H} fill="#c8e6b4" />

      {/* ── Surrounding roads ── */}
      {/* E Union Ave - top */}
      <rect x={60} y={58} width={836} height={22} fill="#9ca3af" rx={3} />
      <text x={478} y={73} textAnchor="middle" fill="#374151" fontSize={10} fontWeight={600}>E UNION AVE</text>
      {/* S Yosemite St - left */}
      <rect x={60} y={58} width={22} height={558} fill="#9ca3af" rx={3} />
      <text x={71} y={340} textAnchor="middle" fill="#374151" fontSize={9} fontWeight={600}
        transform="rotate(-90 71 340)">S YOSEMITE ST</text>
      {/* Campus Drive - bottom */}
      <rect x={60} y={574} width={740} height={22} fill="#9ca3af" rx={3} />
      <text x={430} y={589} textAnchor="middle" fill="#374151" fontSize={10} fontWeight={600}>CAMPUS DRIVE</text>
      {/* Cherry Creek Dam - right diagonal path */}
      <rect x={836} y={58} width={22} height={520} fill="#9ca3af" rx={3}
        transform="rotate(-4 847 318)" />
      <text x={855} y={340} textAnchor="middle" fill="#374151" fontSize={9} fontWeight={600}
        transform="rotate(90 855 340)">CHERRY CREEK DAM</text>

      {/* ── Parking lots ── */}
      {/* West parking (small, by Stutler) */}
      <rect x={82} y={82} width={82} height={60} fill="#d1d5db" rx={4} />
      <text x={123} y={106} textAnchor="middle" fill="#4b5563" fontSize={8} fontWeight={600}>WEST</text>
      <text x={123} y={117} textAnchor="middle" fill="#4b5563" fontSize={7}>PARKING</text>

      {/* Faculty parking */}
      <rect x={172} y={82} width={105} height={60} fill="#d1d5db" rx={4} />
      <text x={224} y={106} textAnchor="middle" fill="#4b5563" fontSize={8} fontWeight={600}>FACULTY</text>
      <text x={224} y={117} textAnchor="middle" fill="#4b5563" fontSize={7}>PARKING</text>

      {/* North parking lot */}
      <rect x={285} y={82} width={145} height={60} fill="#d1d5db" rx={4} />
      <text x={358} y={106} textAnchor="middle" fill="#4b5563" fontSize={8} fontWeight={600}>NORTH PARKING LOT</text>

      {/* East overflow */}
      <rect x={438} y={82} width={120} height={60} fill="#d1d5db" rx={4} />
      <text x={498} y={106} textAnchor="middle" fill="#4b5563" fontSize={8} fontWeight={600}>EAST</text>
      <text x={498} y={117} textAnchor="middle" fill="#4b5563" fontSize={7}>OVERFLOW</text>

      {/* West student parking (top right, outside main area) */}
      <rect x={638} y={62} width={190} height={78} fill="#e5e7eb" rx={4} stroke="#9ca3af" strokeWidth={1} />
      <text x={733} y={97} textAnchor="middle" fill="#4b5563" fontSize={9} fontWeight={700}>WEST STUDENT</text>
      <text x={733} y={109} textAnchor="middle" fill="#4b5563" fontSize={9} fontWeight={700}>PARKING LOT</text>

      {/* South parking lot */}
      <rect x={82} y={472} width={115} height={90} fill="#d1d5db" rx={4} />
      <text x={139} y={512} textAnchor="middle" fill="#4b5563" fontSize={8} fontWeight={600}>SOUTH</text>
      <text x={139} y={523} textAnchor="middle" fill="#4b5563" fontSize={7}>PARKING</text>

      {/* ── Stutler Bowl (running track) ── */}
      {/* Track surface */}
      <ellipse cx={140} cy={340} rx={68} ry={108} fill="#c9a84c" />
      {/* Inner field */}
      <ellipse cx={140} cy={340} rx={42} ry={78} fill="#4ade80" />
      {/* Track lanes */}
      <ellipse cx={140} cy={340} rx={55} ry={93} fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth={1} strokeDasharray="4 4" />
      <text x={140} y={335} textAnchor="middle" fill="#fff" fontSize={9} fontWeight={700}>STUTLER</text>
      <text x={140} y={347} textAnchor="middle" fill="#fff" fontSize={9} fontWeight={700}>BOWL</text>

      {/* ── Village Greens Park (top center) ── */}
      <ellipse cx={520} cy={48} rx={38} ry={18} fill="#86efac" stroke="#22c55e" strokeWidth={1} />
      <text x={520} y={51} textAnchor="middle" fill="#166534" fontSize={7} fontWeight={600}>VILLAGE GREENS</text>

      {/* ── Main buildings ── */}
      {BUILDINGS.map(bld => {
        const isActive = buildingFilter === bld.id;
        const isHovered = hoveredBuilding === bld.id;
        const itemCount = filtered.filter(it => it.found_location === bld.id).length;
        const activeFill = isActive ? "#FF746C" : isHovered ? bld.stroke : bld.fill;
        const activeStroke = isActive ? "#FF746C" : bld.stroke;

        return (
          <g key={bld.id} style={{ cursor: "pointer" }}
            onClick={() => onBuildingClick(bld.id)}
            onMouseEnter={() => onBuildingHover(bld.id)}
            onMouseLeave={() => onBuildingHover(null)}>
            {bld.shape === "poly" ? (
              <polygon points={bld.points}
                fill={activeFill} stroke={activeStroke} strokeWidth={isActive || isHovered ? 3 : 2} rx={6}
                style={{ transition: "all .15s", filter: isHovered || isActive ? "drop-shadow(0 4px 12px rgba(0,0,0,0.25))" : "drop-shadow(0 2px 4px rgba(0,0,0,0.1))" }} />
            ) : (
              <rect x={bld.x} y={bld.y} width={bld.w} height={bld.h} rx={6}
                fill={activeFill} stroke={activeStroke} strokeWidth={isActive || isHovered ? 3 : 2}
                style={{ transition: "all .15s", filter: isHovered || isActive ? "drop-shadow(0 4px 12px rgba(0,0,0,0.25))" : "drop-shadow(0 2px 4px rgba(0,0,0,0.1))" }} />
            )}
            {/* Building window detail */}
            {bld.id === "West" && Array.from({ length: 4 }).map((_, col) =>
              Array.from({ length: 5 }).map((_, row) => (
                <rect key={`${col}-${row}`} x={230 + col * 48} y={172 + row * 48}
                  width={22} height={18} rx={2}
                  fill={isActive ? "rgba(255,255,255,0.3)" : "rgba(255,255,255,0.55)"} />
              ))
            )}
            {bld.id === "East" && Array.from({ length: 3 }).map((_, col) =>
              Array.from({ length: 4 }).map((_, row) => (
                <rect key={`${col}-${row}`} x={593 + col * 52} y={178 + row * 52}
                  width={24} height={20} rx={2}
                  fill={isActive ? "rgba(255,255,255,0.3)" : "rgba(255,255,255,0.55)"} />
              ))
            )}
            {/* Building label */}
            <text x={bld.textX} y={bld.textY}
              textAnchor="middle" fill={isActive ? "#fff" : bld.textColor}
              fontSize={15} fontWeight={800} style={{ transition: "fill .15s" }}>
              {bld.label}
            </text>
            {itemCount > 0 && (
              <text x={bld.textX} y={bld.textY + 18}
                textAnchor="middle" fill={isActive ? "rgba(255,255,255,0.85)" : "#6b7280"}
                fontSize={11} style={{ transition: "fill .15s" }}>
                {itemCount} item{itemCount !== 1 ? "s" : ""}
              </text>
            )}
            {/* Click to filter hint */}
            {isHovered && !isActive && (
              <text x={bld.textX} y={bld.textY + 32}
                textAnchor="middle" fill="#4b5563" fontSize={9}>click to filter</text>
            )}
          </g>
        );
      })}

      {/* ── Additional non-clickable campus features ── */}
      {/* CMS building */}
      <rect x={780} y={235} width={58} height={85} rx={5} fill="#c7d2fe" stroke="#818cf8" strokeWidth={1.5} />
      <text x={809} y={278} textAnchor="middle" fill="#3730a3" fontSize={9} fontWeight={700}>CMS</text>

      {/* Challenge Course */}
      <rect x={500} y={448} width={155} height={78} rx={8} fill="#6ee7b7" stroke="#10b981" strokeWidth={1.5} />
      <text x={578} y={484} textAnchor="middle" fill="#065f46" fontSize={9} fontWeight={700}>CHALLENGE</text>
      <text x={578} y={496} textAnchor="middle" fill="#065f46" fontSize={9} fontWeight={700}>COURSE</text>

      {/* Practice Field */}
      <rect x={280} y={450} width={200} height={100} rx={8} fill="#4ade80" stroke="#16a34a" strokeWidth={1.5} />
      {/* Field markings */}
      <line x1={280} y1={500} x2={480} y2={500} stroke="rgba(255,255,255,0.6)" strokeWidth={1.5} />
      <line x1={380} y1={450} x2={380} y2={550} stroke="rgba(255,255,255,0.6)" strokeWidth={1.5} />
      <text x={380} y={497} textAnchor="middle" fill="#166534" fontSize={10} fontWeight={700}>PRACTICE FIELD</text>

      {/* Tennis/sports courts near IC */}
      <rect x={82} y={200} width={115} height={115} rx={5} fill="#bfdbfe" stroke="#60a5fa" strokeWidth={1.5} />
      <line x1={82} y1={257} x2={197} y2={257} stroke="rgba(255,255,255,0.7)" strokeWidth={1} />
      <line x1={140} y1={200} x2={140} y2={315} stroke="rgba(255,255,255,0.7)" strokeWidth={1} />
      <text x={140} y={262} textAnchor="middle" fill="#1e3a8a" fontSize={8} fontWeight={600}>COURTS</text>

      {/* ── Compass rose ── */}
      <g transform="translate(892,95)">
        <circle r={22} fill="white" opacity={0.85} />
        <text x={0} y={-10} textAnchor="middle" fill="#111827" fontSize={11} fontWeight={800}>N</text>
        <polygon points="0,-8 4,2 0,0 -4,2" fill="#374151" />
        <polygon points="0,8 4,-2 0,0 -4,-2" fill="#9ca3af" />
        <text x={0} y={16} textAnchor="middle" fill="#9ca3af" fontSize={8}>S</text>
        <text x={-14} y={4} textAnchor="middle" fill="#9ca3af" fontSize={8}>W</text>
        <text x={14} y={4} textAnchor="middle" fill="#9ca3af" fontSize={8}>E</text>
      </g>

      {/* ── Item markers ── */}
      {scale < 1.5
        ? Object.entries(grouped).map(([loc, grp]) => {
            const anchor = BUILDING_ANCHOR[loc];
            if (!anchor) return null;
            return (
              <g key={`c-${loc}`} data-marker="1">
                <ClusterBadge count={grp.length} type={grp[0]?.item_type || "Other"}
                  x={anchor.x} y={anchor.y}
                  isSelected={grp.some(i => i.id === selected?.id)}
                  onClick={() => onBuildingClick(loc)}
                  onHover={(v) => v ? onMarkerHover(v, anchor.x, anchor.y - 55) : onMarkerHover(null, 0, 0)} />
              </g>
            );
          })
        : spread.map(it => (
            <g key={it.id} data-marker="1">
              <SingleMarker item={it} x={it.mx} y={it.my}
                isSelected={selected?.id === it.id}
                onClick={() => onMarkerClick(it)}
                onHover={(v) => v ? onMarkerHover(v, it.mx, it.my - 52) : onMarkerHover(null, 0, 0)} />
            </g>
          ))
      }

      {/* ── Tooltip ── */}
      {tooltip && (
        <g>
          <rect x={tooltip.x - 65} y={tooltip.y - 14} width={130} height={22} rx={6} fill="rgba(17,24,39,0.82)" />
          <text x={tooltip.x} y={tooltip.y + 3} textAnchor="middle" fill="#fff" fontSize={11}>
            {tooltip.text.length > 20 ? tooltip.text.slice(0, 20) + "…" : tooltip.text}
          </text>
        </g>
      )}
    </svg>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function CampusMapPage() {
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);

  const [items, setItems] = useState<FoundItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [buildingFilter, setBuildingFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const [selected, setSelected] = useState<FoundItem | null>(null);
  const [hoveredBuilding, setHoveredBuilding] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<{ text: string; x: number; y: number } | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragging = useRef(false);
  const dragStart = useRef({ x: 0, y: 0, px: 0, py: 0 });

  const fetchItems = async () => {
    try {
      const res = await fetch(
        "https://jcqhieiipxvkiejudnzb.supabase.co/functions/v1/make-server-c1a1da00/found-items",
        { headers: { Authorization: `Bearer ${publicAnonKey}` } }
      );
      const json = await res.json();
      setItems((json.items || []).filter((i: FoundItem) => i.approved === true));
    } catch { toast.error("Failed to load map items"); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { navigate("/"); return; }
      fetchItems();
      awardBadge(session.user.id, "explorer");
    };
    init();
    const sub = supabase.channel("found_items_map")
      .on("postgres_changes", { event: "*", schema: "public", table: "found_items" }, fetchItems)
      .subscribe();
    return () => { sub.unsubscribe(); };
  }, [navigate]);

  const filtered = items.filter(it => {
    const matchCat  = catFilter === "all" || it.item_type === catFilter;
    const matchBld  = buildingFilter === "all" || it.found_location === buildingFilter;
    const matchSrch = !search || it.item_name.toLowerCase().includes(search.toLowerCase()) || (it.item_description || "").toLowerCase().includes(search.toLowerCase());
    const matchDate = !dateFilter || it.created_at.startsWith(dateFilter);
    return matchCat && matchBld && matchSrch && matchDate;
  });

  const handleWheel = useCallback((e: WheelEvent) => {
    e.preventDefault();
    setScale(s => Math.max(0.4, Math.min(4, s * (e.deltaY < 0 ? 1.12 : 0.88))));
  }, []);
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [handleWheel]);

  const onMouseDown = (e: React.MouseEvent) => {
    if ((e.target as Element).closest("[data-marker]")) return;
    dragging.current = true;
    dragStart.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
  };
  const onMouseMove = (e: React.MouseEvent) => {
    if (!dragging.current) return;
    setPan({ x: dragStart.current.px + e.clientX - dragStart.current.x,
              y: dragStart.current.py + e.clientY - dragStart.current.y });
  };
  const onMouseUp = () => { dragging.current = false; };
  const resetView = () => { setScale(1); setPan({ x: 0, y: 0 }); };

  const zoomToBuilding = (bldId: string) => {
    const anchor = BUILDING_ANCHOR[bldId];
    if (!anchor) return;
    const cw = containerRef.current?.clientWidth ?? 800;
    const ch = containerRef.current?.clientHeight ?? 500;
    const s = 2.0;
    setScale(s);
    setPan({ x: cw / 2 - anchor.x * s, y: ch / 2 - anchor.y * s });
  };

  const handleBuildingClick = (bldId: string) => {
    if (buildingFilter === bldId) { setBuildingFilter("all"); resetView(); }
    else { setBuildingFilter(bldId); setHoveredBuilding(bldId); zoomToBuilding(bldId); }
  };

  const handleTooltipHover = (text: string | null, x: number, y: number) => {
    setTooltip(text ? { text, x, y } : null);
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-gray-50">
      {/* Header */}
      <header className="shrink-0 shadow-md z-40" style={{ backgroundColor: "#54a5d5" }}>
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-3">
            <ImageWithFallback src={bearLogo} alt="logo" className="h-9 w-auto object-contain" />
            <div>
              <h1 className="text-lg font-bold text-white leading-tight">Campus Map</h1>
              <p className="text-white/60 text-xs">Cherry Creek High School</p>
            </div>
          </div>
          <button onClick={() => navigate("/student/dashboard")}
            className="flex items-center gap-1.5 px-3 py-2 text-white hover:bg-[#FF746C] rounded-lg transition-colors text-sm">
            <Home size={17} /><span className="hidden sm:inline">Home</span>
          </button>
        </div>
      </header>

      {/* Filters */}
      <div className="shrink-0 bg-white border-b border-gray-200 shadow-sm z-30 px-4 py-2.5">
        <div className="flex gap-2 mb-2.5">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search items…"
              className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#54a5d5]" />
          </div>
          <button onClick={() => setShowFilters(f => !f)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${showFilters ? "bg-[#54a5d5] text-white border-[#54a5d5]" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}>
            <Filter size={14} /> Filters
          </button>
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {FILTER_TABS.map(t => (
            <button key={t.key} onClick={() => setCatFilter(t.key)}
              className="shrink-0 px-3 py-1 rounded-full text-xs font-medium transition-all"
              style={catFilter === t.key ? { backgroundColor: "#54A5D5", color: "#fff" } : { backgroundColor: "#f3f4f6", color: "#374151" }}>
              {t.label}
            </button>
          ))}
        </div>
        <AnimatePresence>
          {showFilters && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="grid grid-cols-2 gap-3 mt-2.5">
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Building</label>
                  <select value={buildingFilter} onChange={e => { setBuildingFilter(e.target.value); if (e.target.value !== "all") zoomToBuilding(e.target.value); else resetView(); }}
                    className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#54a5d5]">
                    <option value="all">All Buildings</option>
                    {BUILDINGS.map(b => <option key={b.id} value={b.id}>{b.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Date Found</label>
                  <input type="date" value={dateFilter} onChange={e => setDateFilter(e.target.value)}
                    className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#54a5d5]" />
                </div>
              </div>
              {(buildingFilter !== "all" || dateFilter || catFilter !== "all") && (
                <button onClick={() => { setBuildingFilter("all"); setDateFilter(""); setCatFilter("all"); setSearch(""); resetView(); }}
                  className="mt-1.5 text-xs text-[#FF746C] hover:underline flex items-center gap-1">
                  <X size={11} /> Clear all
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Map + details */}
      <div className="flex-1 flex overflow-hidden relative min-h-0">
        {/* Map */}
        <div ref={containerRef}
          className="flex-1 overflow-hidden relative select-none"
          style={{ cursor: dragging.current ? "grabbing" : "grab", background: "#e0f0d8" }}
          onMouseDown={onMouseDown} onMouseMove={onMouseMove}
          onMouseUp={onMouseUp} onMouseLeave={onMouseUp}>

          {/* zoom controls */}
          <div className="absolute top-3 right-3 z-20 flex flex-col gap-1.5">
            {[{ Icon: ZoomIn, fn: () => setScale(s => Math.min(4, s * 1.2)) },
              { Icon: ZoomOut, fn: () => setScale(s => Math.max(0.4, s / 1.2)) },
              { Icon: Maximize2, fn: resetView }].map(({ Icon, fn }, i) => (
              <button key={i} onClick={fn}
                className="w-9 h-9 bg-white rounded-lg shadow-md flex items-center justify-center hover:bg-gray-50 transition-colors">
                <Icon size={17} className="text-gray-600" />
              </button>
            ))}
          </div>

          {/* item count */}
          <div className="absolute top-3 left-3 z-20 bg-white rounded-lg shadow-md px-3 py-1.5 text-sm font-medium text-gray-700">
            <span style={{ color: "#54A5D5" }}>{filtered.length}</span> item{filtered.length !== 1 ? "s" : ""} shown
          </div>

          {/* Legend */}
          <div className="absolute bottom-3 left-3 z-20 bg-white/90 rounded-xl shadow-md p-3 text-xs space-y-1 hidden sm:block">
            <p className="font-semibold text-gray-700 mb-1.5">Buildings</p>
            {BUILDINGS.map(b => (
              <div key={b.id} className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-sm border" style={{ backgroundColor: b.fill, borderColor: b.stroke }} />
                <span className="text-gray-600">{b.label}</span>
              </div>
            ))}
          </div>

          {/* SVG map */}
          <div style={{
            transform: `translate(${pan.x}px,${pan.y}px) scale(${scale})`,
            transformOrigin: "center center",
            transition: dragging.current ? "none" : "transform .08s",
            width: "100%", height: "100%",
          }}>
            <CampusSVG
              filtered={filtered} scale={scale} selected={selected}
              buildingFilter={buildingFilter} hoveredBuilding={hoveredBuilding}
              onBuildingClick={handleBuildingClick}
              onBuildingHover={setHoveredBuilding}
              onMarkerClick={it => setSelected(prev => prev?.id === it.id ? null : it)}
              onMarkerHover={handleTooltipHover}
              tooltip={tooltip}
            />
          </div>

          {loading && (
            <div className="absolute inset-0 bg-white/60 flex items-center justify-center z-10">
              <div className="text-center">
                <ImageWithFallback src={bearLogo} alt="" className="h-12 w-auto mx-auto mb-2 object-contain animate-pulse" />
                <p className="text-gray-500 text-sm">Loading map…</p>
              </div>
            </div>
          )}
        </div>

        {/* Details panel */}
        <AnimatePresence>
          {selected && (
            <motion.div
              initial={{ x: 400, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 400, opacity: 0 }}
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
              className="absolute right-0 top-0 bottom-0 w-full sm:w-80 md:w-88 bg-white border-l border-gray-200 shadow-2xl flex flex-col z-20 sm:relative">
              <div className="shrink-0 p-4 flex items-center justify-between" style={{ backgroundColor: "#54a5d5" }}>
                <div className="flex items-center gap-2 min-w-0">
                  {(() => { const cfg = catFor(selected.item_type); return <cfg.Icon size={17} color="#fff" />; })()}
                  <h3 className="font-bold text-white truncate">{selected.item_name}</h3>
                </div>
                <button onClick={() => setSelected(null)}
                  className="shrink-0 ml-2 p-1.5 rounded-lg hover:bg-white/20 transition-colors">
                  <X size={17} color="#fff" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {selected.image_url ? (
                  <div className="h-44 rounded-xl overflow-hidden bg-gray-100">
                    <ImageWithFallback src={selected.image_url} alt={selected.item_name} className="w-full h-full object-cover" />
                  </div>
                ) : (
                  <div className="h-28 rounded-xl flex items-center justify-center"
                    style={{ backgroundColor: catFor(selected.item_type).bg }}>
                    {(() => { const cfg = catFor(selected.item_type); return <cfg.Icon size={42} color={cfg.color} />; })()}
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <span className="px-2.5 py-1 rounded-full text-xs font-medium text-white"
                    style={{ backgroundColor: catFor(selected.item_type).color }}>
                    {selected.item_type}
                  </span>
                  <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700 flex items-center gap-1">
                    <CheckCircle size={10} /> Approved
                  </span>
                </div>
                {selected.item_description && (
                  <p className="text-sm text-gray-600 leading-relaxed">{selected.item_description}</p>
                )}
                <div className="space-y-2">
                  {[
                    { Icon: MapPin, label: "Location", value: selected.found_location },
                    { Icon: Clock, label: "Date Found", value: new Date(selected.created_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) },
                    ...(selected.color ? [{ Icon: Tag, label: "Color", value: selected.color }] : []),
                    { Icon: User, label: "Reported By", value: selected.reporter_name },
                  ].map(({ Icon, label, value }) => (
                    <div key={label} className="flex items-start gap-2 p-2.5 bg-gray-50 rounded-lg text-sm">
                      <Icon size={13} className="mt-0.5 shrink-0" style={{ color: "#54a5d5" }} />
                      <div><p className="text-gray-400 text-xs">{label}</p>
                        <p className="font-medium text-gray-800">{value}</p></div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="shrink-0 p-4 border-t border-gray-100 space-y-2">
                <button
                  className="w-full py-3 text-white font-semibold rounded-xl transition-all hover:shadow-lg"
                  style={{ backgroundColor: "#54a5d5" }}
                  onMouseEnter={e => (e.currentTarget.style.backgroundColor = "#FF746C")}
                  onMouseLeave={e => (e.currentTarget.style.backgroundColor = "#54a5d5")}
                  onClick={() => { navigate("/student/dashboard"); toast.info(`Opening claim form for: ${selected.item_name}`); }}>
                  Claim This Item
                </button>
                <button onClick={() => navigate("/student/search")}
                  className="w-full py-2 border-2 border-[#54a5d5] text-[#54a5d5] font-medium rounded-xl hover:bg-[#54a5d5] hover:text-white transition-all flex items-center justify-center gap-1.5 text-sm">
                  View All Items <ChevronRight size={15} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
