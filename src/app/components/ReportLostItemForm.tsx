import { useState } from "react";
import { X, Upload, X as XIcon, Search, MapPin, Calendar, Tag, Palette, Info, CheckCircle } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import bearLogo from "../../imports/bear_2.png";
import { publicAnonKey } from "/utils/supabase/info";
import { supabase } from "../utils/supabase";
import { awardBadge } from "../utils/badges";

interface ReportLostItemFormProps {
  onClose: () => void;
  onSubmit: (data: any) => void;
  onClaimItem?: (itemId: string) => void;
}

interface FoundItem {
  id: string;
  item_name: string;
  item_description: string;
  item_type: string;
  color: string | null;
  image_url: string | null;
  found_location: string;
  created_at: string;
  approved: boolean;
}

interface ScoredItem extends FoundItem {
  score: number;
}

// ── Matching ──────────────────────────────────────────────────────────────────

function score(item: FoundItem, lost: { itemLost: string; color: string; description: string }): number {
  let s = 0;
  const iName = item.item_name.toLowerCase();
  const iDesc = (item.item_description || "").toLowerCase();
  const lName = lost.itemLost.toLowerCase();
  const lDesc = (lost.description || "").toLowerCase();
  const lColor = (lost.color || "").toLowerCase();

  // Item name word overlap (primary signal)
  const lWords = lName.split(/\s+/).filter(w => w.length > 2);
  const overlap = lWords.filter(w => iName.includes(w)).length;
  if (overlap === 0 && lWords.length > 0) return 0; // no name overlap → skip
  s += Math.round((overlap / Math.max(lWords.length, 1)) * 40);
  if (iName.includes(lName) || lName.includes(iName)) s += 20; // substring bonus

  // Color match
  if (lColor && item.color && item.color.toLowerCase().includes(lColor)) s += 20;

  // Description keyword overlap
  const descWords = lDesc.split(/\s+/).filter(w => w.length > 4);
  const descOverlap = descWords.filter(w => iDesc.includes(w) || iName.includes(w)).length;
  s += Math.min(10, descOverlap * 3);

  return Math.min(100, s);
}

async function searchMatches(formData: { itemLost: string; color: string; description: string }): Promise<ScoredItem[]> {
  const res = await fetch(
    "https://jcqhieiipxvkiejudnzb.supabase.co/functions/v1/make-server-c1a1da00/found-items",
    { headers: { Authorization: `Bearer ${publicAnonKey}` } }
  );
  const json = await res.json();
  const approved: FoundItem[] = (json.items || []).filter((i: FoundItem) => i.approved === true);
  return approved
    .map(item => ({ ...item, score: score(item, formData) }))
    .filter(i => i.score >= 30)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
}

// ── Component ──────────────────────────────────────────────────────────────────

export default function ReportLostItemForm({ onClose, onSubmit, onClaimItem }: ReportLostItemFormProps) {
  const [formData, setFormData] = useState({
    fullName: "", email: "", phone: "",
    itemLost: "", location: "", description: "", color: "",
  });
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<"form" | "searching" | "results">("form");
  const [matches, setMatches] = useState<ScoredItem[]>([]);
  const [infoItem, setInfoItem] = useState<ScoredItem | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setFormData(f => ({ ...f, [e.target.name]: e.target.value }));

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) setUploadedFile(e.target.files[0]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({ ...formData, image: uploadedFile });
    setPhase("searching");
    try {
      const found = await searchMatches(formData);
      setMatches(found);
      if (found.length > 0) {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) awardBadge(user.id, "bruin_match");
      }
    } catch {
      setMatches([]);
    }
    setPhase("results");
  };

  const handleClaim = (itemId: string) => {
    if (onClaimItem) {
      onClaimItem(itemId);
    } else {
      onClose();
    }
  };

  const scoreColor = (s: number) =>
    s >= 70 ? "#10B981" : s >= 50 ? "#F59E0B" : "#54A5D5";

  // ── Form view ─────────────────────────────────────────────────────────────
  const FormView = () => (
    <form onSubmit={handleSubmit} className="p-6 space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Full Name *</label>
          <input name="fullName" required value={formData.fullName} onChange={handleChange}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#54a5d5]"
            placeholder="Enter your full name" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Email Address *</label>
          <input name="email" type="email" required value={formData.email} onChange={handleChange}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#54a5d5]"
            placeholder="Enter your email" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Phone Number *</label>
          <input name="phone" type="tel" required value={formData.phone} onChange={handleChange}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#54a5d5]"
            placeholder="Enter your phone number" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Item Lost *</label>
          <input name="itemLost" required value={formData.itemLost} onChange={handleChange}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#54a5d5]"
            placeholder="e.g. Blue Backpack" />
        </div>
        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-gray-700 mb-2">Where Did You Lose It? *</label>
          <select name="location" required value={formData.location} onChange={handleChange}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#54a5d5]">
            <option value="">Select location</option>
            <option value="West">West</option>
            <option value="East">East</option>
            <option value="IC">IC</option>
            <option value="Fine Arts">Fine Arts</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Color *</label>
          <input name="color" required value={formData.color} onChange={handleChange}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#54a5d5]"
            placeholder="e.g. Blue" />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Item Description *</label>
        <textarea name="description" required value={formData.description} onChange={handleChange} rows={4}
          className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#54a5d5] resize-none"
          placeholder="Provide a detailed description..." />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Upload Image (Optional)</label>
        <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-[#54a5d5] transition-colors">
          {!uploadedFile ? (
            <label htmlFor="file-upload" className="cursor-pointer">
              <Upload size={48} className="mx-auto mb-2 text-gray-400" />
              <p className="text-gray-600 mb-1">Click to upload or drag and drop</p>
              <p className="text-sm text-gray-500">PNG, JPG up to 10MB</p>
              <input id="file-upload" type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
            </label>
          ) : (
            <div className="space-y-3">
              <div className="relative w-full max-w-xs mx-auto">
                <img src={URL.createObjectURL(uploadedFile)} alt="Preview"
                  className="w-full h-32 object-contain rounded-lg bg-gray-50" />
                <button type="button" onClick={() => setUploadedFile(null)}
                  className="absolute top-2 right-2 p-2 bg-red-500 hover:bg-red-600 text-white rounded-full transition-colors shadow-lg">
                  <XIcon size={20} />
                </button>
              </div>
              <p className="text-sm text-gray-600">{uploadedFile.name}</p>
            </div>
          )}
        </div>
      </div>

      <div className="flex gap-4 pt-4">
        <button type="button" onClick={onClose}
          className="flex-1 py-3 border border-gray-300 text-gray-700 font-medium rounded-lg hover:bg-[#FF746C] hover:text-white hover:border-[#FF746C] transition-colors">
          Cancel
        </button>
        <button type="submit"
          className="flex-1 py-3 bg-[#54a5d5] text-white font-medium rounded-lg transition-all hover:bg-[#FF746C]">
          Submit Report
        </button>
      </div>
    </form>
  );

  // ── Results view ───────────────────────────────────────────────────────────
  const ResultsView = () => (
    <div className="p-6 space-y-6">
      {/* Success banner */}
      <div className="flex items-center gap-3 p-4 bg-green-50 border border-green-200 rounded-xl">
        <CheckCircle size={22} className="text-green-600 shrink-0" />
        <div>
          <p className="font-semibold text-green-800">Report submitted successfully!</p>
          <p className="text-sm text-green-700">An admin will review your submission shortly.</p>
        </div>
      </div>

      {/* Match section */}
      {matches.length > 0 ? (
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
          className="space-y-4">
          {/* Header with pulsing bear */}
          <div className="flex flex-col items-center text-center pb-2">
            <motion.div
              animate={{ scale: [1, 1.1, 1] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
              style={{ filter: "drop-shadow(0 0 10px rgba(84,165,213,0.55))" }}>
              <ImageWithFallback src={bearLogo} alt="Claim at Creek" className="h-14 w-auto object-contain" />
            </motion.div>
            <h3 className="text-xl font-bold mt-3" style={{ color: "#27438a" }}>
              ✨ Potential Match Found!
            </h3>
            <p className="text-sm text-gray-500 mt-1">
              We found {matches.length} found item{matches.length > 1 ? "s" : ""} that closely match{matches.length === 1 ? "es" : ""} your report.
            </p>
          </div>

          {/* Match cards */}
          <div className="space-y-4">
            {matches.map((item, i) => (
              <motion.div key={item.id}
                initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 * i }}
                className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden hover:shadow-md transition-shadow">
                <div className="flex gap-4 p-4">
                  {/* Image */}
                  {item.image_url ? (
                    <div className="w-24 h-24 rounded-xl overflow-hidden shrink-0 bg-gray-100">
                      <ImageWithFallback src={item.image_url} alt={item.item_name}
                        className="w-full h-full object-cover" />
                    </div>
                  ) : (
                    <div className="w-24 h-24 rounded-xl shrink-0 flex items-center justify-center bg-gray-100">
                      <Search size={28} className="text-gray-300" />
                    </div>
                  )}

                  {/* Details */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <h4 className="font-bold text-gray-800 truncate">{item.item_name}</h4>
                      <span className="shrink-0 text-xs font-bold px-2 py-0.5 rounded-full text-white"
                        style={{ backgroundColor: scoreColor(item.score) }}>
                        {item.score}% match
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2 text-xs text-gray-500 mb-2">
                      {item.item_type && (
                        <span className="flex items-center gap-1"><Tag size={11} />{item.item_type}</span>
                      )}
                      {item.color && (
                        <span className="flex items-center gap-1"><Palette size={11} />{item.color}</span>
                      )}
                      <span className="flex items-center gap-1"><MapPin size={11} />{item.found_location}</span>
                      <span className="flex items-center gap-1">
                        <Calendar size={11} />
                        {new Date(item.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      </span>
                    </div>

                    {item.item_description && (
                      <p className="text-xs text-gray-500 line-clamp-2">{item.item_description}</p>
                    )}
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex gap-2 px-4 pb-4">
                  <button onClick={() => setInfoItem(item)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 border-2 border-[#54a5d5] text-[#54a5d5] text-sm font-medium rounded-lg hover:bg-[#54a5d5] hover:text-white transition-all">
                    <Info size={14} /> More Info
                  </button>
                  <button onClick={() => handleClaim(item.id)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 text-white text-sm font-medium rounded-lg transition-all"
                    style={{ backgroundColor: "#FF746C" }}
                    onMouseEnter={e => (e.currentTarget.style.backgroundColor = "#e05a54")}
                    onMouseLeave={e => (e.currentTarget.style.backgroundColor = "#FF746C")}>
                    <CheckCircle size={14} /> Claim Item
                  </button>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      ) : (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
          className="flex flex-col items-center text-center py-8 px-4 bg-gray-50 rounded-2xl border border-gray-200">
          <Search size={40} className="text-gray-300 mb-3" />
          <p className="font-semibold text-gray-700 mb-1">No potential matches yet</p>
          <p className="text-sm text-gray-500">
            We'll continue checking as new found items are reported. Check back soon!
          </p>
        </motion.div>
      )}

      <button onClick={onClose}
        className="w-full py-3 border border-gray-300 text-gray-700 font-medium rounded-lg hover:bg-gray-50 transition-colors">
        Close
      </button>
    </div>
  );

  // ── Searching view ────────────────────────────────────────────────────────
  const SearchingView = () => (
    <div className="p-6">
      <div className="flex items-center gap-3 p-4 bg-green-50 border border-green-200 rounded-xl mb-6">
        <CheckCircle size={22} className="text-green-600 shrink-0" />
        <p className="font-semibold text-green-800">Report submitted successfully!</p>
      </div>
      <div className="flex flex-col items-center py-10 text-center">
        <div className="relative mb-4">
          <div className="w-12 h-12 border-4 border-[#54a5d5]/30 border-t-[#54a5d5] rounded-full animate-spin" />
        </div>
        <p className="font-medium text-gray-700">Searching for possible matches...</p>
        <p className="text-sm text-gray-400 mt-1">Checking found items database</p>
      </div>
    </div>
  );

  return (
    <>
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
          {/* Header */}
          <div className="sticky top-0 bg-white border-b border-gray-200 p-6 flex items-center justify-between rounded-t-2xl z-10">
            <h2 className="text-2xl font-bold text-gray-800">
              {phase === "form" ? "Report Lost Item" : "Report Submitted"}
            </h2>
            <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
              <X size={24} />
            </button>
          </div>

          {phase === "form" && <FormView />}
          {phase === "searching" && <SearchingView />}
          {phase === "results" && <ResultsView />}
        </div>
      </div>

      {/* More Info Modal */}
      <AnimatePresence>
        {infoItem && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 flex items-center justify-center z-[60] p-4"
            onClick={() => setInfoItem(null)}>
            <motion.div initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden"
              onClick={e => e.stopPropagation()}>
              {infoItem.image_url && (
                <div className="h-56 bg-gray-100 overflow-hidden">
                  <ImageWithFallback src={infoItem.image_url} alt={infoItem.item_name}
                    className="w-full h-full object-cover" />
                </div>
              )}
              <div className="p-6">
                <div className="flex items-start justify-between mb-4">
                  <h3 className="text-xl font-bold text-gray-800">{infoItem.item_name}</h3>
                  <button onClick={() => setInfoItem(null)}
                    className="p-1.5 rounded-lg hover:bg-gray-100 transition-colors ml-2 shrink-0">
                    <X size={18} />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm mb-4">
                  {[
                    { label: "Category", value: infoItem.item_type },
                    { label: "Color",    value: infoItem.color },
                    { label: "Location", value: infoItem.found_location },
                    { label: "Date Found", value: new Date(infoItem.created_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) },
                  ].map(({ label, value }) => value ? (
                    <div key={label} className="bg-gray-50 rounded-lg p-3">
                      <p className="text-gray-400 text-xs">{label}</p>
                      <p className="font-medium text-gray-800">{value}</p>
                    </div>
                  ) : null)}
                </div>
                {infoItem.item_description && (
                  <div className="bg-gray-50 rounded-lg p-3 mb-5">
                    <p className="text-gray-400 text-xs mb-1">Description</p>
                    <p className="text-gray-800 text-sm">{infoItem.item_description}</p>
                  </div>
                )}
                <div className="flex gap-3">
                  <button onClick={() => setInfoItem(null)}
                    className="flex-1 py-2.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors text-sm font-medium">
                    Close
                  </button>
                  <button onClick={() => { setInfoItem(null); handleClaim(infoItem.id); }}
                    className="flex-1 py-2.5 text-white rounded-lg transition-all text-sm font-medium"
                    style={{ backgroundColor: "#FF746C" }}
                    onMouseEnter={e => (e.currentTarget.style.backgroundColor = "#e05a54")}
                    onMouseLeave={e => (e.currentTarget.style.backgroundColor = "#FF746C")}>
                    Claim This Item
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
