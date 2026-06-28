import { useState, useEffect } from "react";
import { useParams } from "react-router";
import { Mail, Phone, Tag, Palette, Sparkles, AlertCircle, Package, Clock, CheckCircle } from "lucide-react";
import { motion } from "motion/react";
import { supabase } from "../utils/supabase";
import { ImageWithFallback } from "../components/figma/ImageWithFallback";
import bearLogo from "../../imports/bear_2.png";

interface Item {
  id: string;
  item_name: string;
  category: string;
  brand: string | null;
  color: string | null;
  description: string | null;
  distinguishing_features: string | null;
  owner_name: string;
  owner_email: string;
  owner_phone: string | null;
  image_url: string | null;
  status: string;
  created_at: string;
}

const STATUS: Record<string, { label: string; color: string; Icon: any }> = {
  registered: { label: "Registered", color: "bg-blue-100 text-blue-800 border-blue-200", Icon: Clock },
  lost:       { label: "Lost — Please Return", color: "bg-orange-100 text-orange-800 border-orange-200", Icon: AlertCircle },
  found:      { label: "Found", color: "bg-green-100 text-green-800 border-green-200", Icon: CheckCircle },
  returned:   { label: "Returned to Owner", color: "bg-gray-100 text-gray-700 border-gray-200", Icon: CheckCircle },
};

export default function QRCodeInfoPage() {
  const { id } = useParams<{ id: string }>();
  const [item, setItem] = useState<Item | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!id) { setNotFound(true); setLoading(false); return; }
    supabase
      .from("Items")
      .select("*")
      .eq("id", id)
      .single()
      .then(({ data, error }) => {
        if (error || !data) setNotFound(true);
        else setItem(data);
        setLoading(false);
      });
  }, [id]);

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: "linear-gradient(to bottom,#54a5d5,#27438a)" }}>
      <div className="text-center">
        <ImageWithFallback src={bearLogo} alt="logo" className="h-16 w-auto mx-auto mb-4 object-contain animate-pulse" />
        <p className="text-white text-lg">Loading item…</p>
      </div>
    </div>
  );

  if (notFound || !item) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: "linear-gradient(to bottom,#54a5d5,#27438a)" }}>
      <div className="bg-white rounded-2xl shadow-2xl p-10 max-w-md w-full mx-4 text-center">
        <ImageWithFallback src={bearLogo} alt="logo" className="h-16 w-auto mx-auto mb-5 object-contain" />
        <AlertCircle size={48} className="mx-auto mb-4 text-gray-300" />
        <h2 className="text-2xl font-bold text-gray-800 mb-2">Item Not Found</h2>
        <p className="text-gray-400 text-sm mb-6">This QR code doesn't match any registered item.</p>
        <a href="https://claimatcreek.netlify.app/"
          className="inline-flex items-center justify-center px-6 py-3 rounded-xl font-semibold text-white transition-all duration-200"
          style={{ backgroundColor: "#54a5d5" }}
          onMouseEnter={e => (e.currentTarget.style.backgroundColor = "#FF746C")}
          onMouseLeave={e => (e.currentTarget.style.backgroundColor = "#54a5d5")}>
          Go to Claim at Creek
        </a>
      </div>
    </div>
  );

  const s = STATUS[item.status] || STATUS.registered;

  return (
    <div className="min-h-screen" style={{ background: "linear-gradient(to bottom,#54a5d5 0%,#27438a 100%)" }}>
      {/* Header */}
      <header className="py-5 px-6">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <ImageWithFallback src={bearLogo} alt="Claim at Creek" className="h-10 w-auto object-contain" />
            <div>
              <h1 className="text-white font-bold text-lg leading-tight">Claim at Creek</h1>
              <p className="text-white/60 text-xs">Cherry Creek High School Lost &amp; Found</p>
            </div>
          </div>
        </div>
      </header>

      <div className="px-4 pb-16 max-w-2xl mx-auto space-y-4">
        {/* Status badge */}
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
          className={`flex items-center gap-3 px-5 py-3 rounded-xl border font-medium ${s.color}`}>
          <s.Icon size={18} /><span>{s.label}</span>
        </motion.div>

        {/* Item card */}
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
          className="bg-white rounded-2xl shadow-xl overflow-hidden">
          <div className="h-2 w-full" style={{ background: "linear-gradient(to right,#54a5d5,#27438a)" }} />
          {item.image_url && (
            <div className="h-56 bg-gray-100 overflow-hidden">
              <ImageWithFallback src={item.image_url} alt={item.item_name} className="w-full h-full object-cover" />
            </div>
          )}
          <div className="p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: "linear-gradient(135deg,#54a5d5,#27438a)" }}>
                <Package size={22} className="text-white" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-gray-800">{item.item_name}</h2>
                <div className="flex flex-wrap gap-2 mt-1">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700">{item.category}</span>
                  {item.brand && <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600">{item.brand}</span>}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              {item.color && (
                <div className="flex items-start gap-2 p-3 bg-gray-50 rounded-lg">
                  <Palette size={15} className="mt-0.5 shrink-0" style={{ color: "#54a5d5" }} />
                  <div><p className="text-gray-400 text-xs">Color</p><p className="font-medium text-gray-800">{item.color}</p></div>
                </div>
              )}
              {item.description && (
                <div className="flex items-start gap-2 p-3 bg-gray-50 rounded-lg sm:col-span-2">
                  <Tag size={15} className="mt-0.5 shrink-0" style={{ color: "#54a5d5" }} />
                  <div><p className="text-gray-400 text-xs">Description</p><p className="font-medium text-gray-800">{item.description}</p></div>
                </div>
              )}
              {item.distinguishing_features && (
                <div className="flex items-start gap-2 p-3 bg-gray-50 rounded-lg sm:col-span-2">
                  <Sparkles size={15} className="mt-0.5 shrink-0" style={{ color: "#54a5d5" }} />
                  <div><p className="text-gray-400 text-xs">Distinguishing Features</p><p className="font-medium text-gray-800">{item.distinguishing_features}</p></div>
                </div>
              )}
            </div>
          </div>
        </motion.div>

        {/* Owner card */}
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
          className="bg-white rounded-2xl shadow-xl p-6">
          <h3 className="font-bold text-gray-800 mb-4">Owner Information</h3>
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0 text-white"
                style={{ background: "linear-gradient(135deg,#54a5d5,#27438a)" }}>
                {item.owner_name.charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="text-xs text-gray-400">Registered Owner</p>
                <p className="font-semibold text-gray-800">{item.owner_name}</p>
              </div>
            </div>
            {item.owner_email && (
              <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg text-sm">
                <Mail size={15} style={{ color: "#54a5d5" }} />
                <a href={`mailto:${item.owner_email}`} className="text-blue-600 hover:underline">{item.owner_email}</a>
              </div>
            )}
            {item.owner_phone && (
              <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg text-sm">
                <Phone size={15} style={{ color: "#54a5d5" }} />
                <a href={`tel:${item.owner_phone}`} className="text-blue-600 hover:underline">{item.owner_phone}</a>
              </div>
            )}
          </div>
          <div className="mt-4 pt-4 border-t border-gray-100 flex items-center gap-2 text-xs text-gray-400">
            <ImageWithFallback src={bearLogo} alt="" className="h-4 w-auto object-contain opacity-50" />
            <span>This item is registered through Claim at Creek.</span>
          </div>
        </motion.div>

        {/* CTA */}
        {item.status !== "returned" && (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
            className="bg-white rounded-2xl shadow-xl p-6 text-center">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4"
              style={{ background: "linear-gradient(135deg,#54a5d5,#27438a)" }}>
              <CheckCircle size={32} className="text-white" />
            </div>
            <h3 className="text-xl font-bold text-gray-800 mb-2">Did you find this item?</h3>
            <p className="text-gray-500 text-sm mb-6">
              Sign in to Claim at Creek to report that you found this item and help return it to its owner.
            </p>
            <a
              href="https://claimatcreek.netlify.app/"
              className="w-full flex items-center justify-center gap-3 py-4 rounded-xl font-bold text-lg text-white transition-all duration-200 hover:scale-[1.02] hover:shadow-xl"
              style={{ backgroundColor: "#54a5d5" }}
              onMouseEnter={e => (e.currentTarget.style.backgroundColor = "#FF746C")}
              onMouseLeave={e => (e.currentTarget.style.backgroundColor = "#54a5d5")}
            >
              I Found This Item — Sign In to Report
            </a>
            <p className="text-xs text-gray-400 mt-3">You'll be taken to the Claim at Creek sign-in page.</p>
          </motion.div>
        )}
      </div>
    </div>
  );
}
