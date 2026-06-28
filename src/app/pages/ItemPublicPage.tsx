import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router";
import { Mail, Phone, Tag, Palette, Sparkles, AlertCircle, CheckCircle, ArrowRight } from "lucide-react";
import { motion } from "motion/react";
import { supabase } from "../utils/supabase";
import { ImageWithFallback } from "../components/figma/ImageWithFallback";
import bearLogo from "../../imports/bear_2.png";

interface ItemData {
  id: string;
  item_name: string;
  category: string;
  brand: string;
  color: string;
  description: string;
  distinguishing_features: string;
  owner_name: string;
  owner_email: string;
  owner_phone: string;
}

function decodeItem(id: string): ItemData | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const d = params.get("d");
    if (!d) return null;
    const raw = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(d)))));
    return {
      id,
      item_name: raw.n || "",
      category: raw.cat || "",
      brand: raw.br || "",
      color: raw.col || "",
      description: raw.desc || "",
      distinguishing_features: raw.feat || "",
      owner_name: raw.on || "",
      owner_email: raw.oe || "",
      owner_phone: raw.op || "",
    };
  } catch {
    return null;
  }
}

export default function ItemPublicPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [item, setItem] = useState<ItemData | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(false);

  useEffect(() => {
    if (!id) { setNotFound(true); return; }
    const decoded = decodeItem(id);
    if (decoded) setItem(decoded);
    else setNotFound(true);
  }, [id]);

  const handleFoundIt = async () => {
    setCheckingAuth(true);
    const { data: { session } } = await supabase.auth.getSession();
    setCheckingAuth(false);
    sessionStorage.setItem("pendingFoundItemId", id || "");
    sessionStorage.setItem("pendingFoundItemName", item?.item_name || "");
    navigate(session ? "/student/dashboard" : "/");
  };

  if (notFound || !item) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: "linear-gradient(to bottom,#54a5d5,#27438a)" }}>
      <div className="bg-white rounded-2xl shadow-2xl p-10 max-w-md w-full mx-4 text-center">
        <ImageWithFallback src={bearLogo} alt="logo" className="h-16 w-auto mx-auto mb-5 object-contain" />
        <AlertCircle size={48} className="mx-auto mb-4 text-gray-300" />
        <h2 className="text-2xl font-bold text-gray-800 mb-2">Item Not Found</h2>
        <p className="text-gray-400 text-sm">This QR code doesn't match any registered item.</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen" style={{ background: "linear-gradient(to bottom,#54a5d5 0%,#27438a 100%)" }}>
      <header className="py-5 px-6">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <ImageWithFallback src={bearLogo} alt="Claim at Creek" className="h-10 w-auto object-contain" />
            <div>
              <h1 className="text-white font-bold text-lg leading-tight">Claim at Creek</h1>
              <p className="text-white/60 text-xs">Cherry Creek High School</p>
            </div>
          </div>
          <span className="text-white/50 text-xs">Lost &amp; Found</span>
        </div>
      </header>

      <div className="px-4 pb-16 max-w-2xl mx-auto space-y-4">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-2xl shadow-xl overflow-hidden">
          <div className="p-6">
            <h2 className="text-2xl font-bold text-gray-800 mb-2">{item.item_name}</h2>
            <div className="flex flex-wrap gap-2 mb-5">
              <span className="px-3 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700">{item.category}</span>
              {item.brand && <span className="px-3 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-600">{item.brand}</span>}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              {item.color && (
                <div className="flex items-start gap-2">
                  <Palette size={15} className="mt-0.5 shrink-0" style={{ color: "#54a5d5" }} />
                  <div><p className="text-gray-400 text-xs">Color</p><p className="font-medium text-gray-800">{item.color}</p></div>
                </div>
              )}
              {item.description && (
                <div className="flex items-start gap-2 sm:col-span-2">
                  <Tag size={15} className="mt-0.5 shrink-0" style={{ color: "#54a5d5" }} />
                  <div><p className="text-gray-400 text-xs">Description</p><p className="font-medium text-gray-800">{item.description}</p></div>
                </div>
              )}
              {item.distinguishing_features && (
                <div className="flex items-start gap-2 sm:col-span-2">
                  <Sparkles size={15} className="mt-0.5 shrink-0" style={{ color: "#54a5d5" }} />
                  <div><p className="text-gray-400 text-xs">Distinguishing Features</p><p className="font-medium text-gray-800">{item.distinguishing_features}</p></div>
                </div>
              )}
            </div>
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}
          className="bg-white rounded-2xl shadow-xl p-6">
          <h3 className="font-bold text-gray-800 mb-4">Owner Information</h3>
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold shrink-0"
                style={{ backgroundColor: "#e8f4fa", color: "#54a5d5" }}>
                {item.owner_name.charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="text-xs text-gray-400">Owner</p>
                <p className="font-semibold text-gray-800">{item.owner_name}</p>
              </div>
            </div>
            {item.owner_email && (
              <div className="flex items-center gap-3 text-sm">
                <Mail size={15} style={{ color: "#54a5d5" }} />
                <a href={`mailto:${item.owner_email}`} className="text-blue-600 hover:underline">{item.owner_email}</a>
              </div>
            )}
            {item.owner_phone && (
              <div className="flex items-center gap-3 text-sm">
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

        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.14 }}
          className="bg-white rounded-2xl shadow-xl p-6 text-center">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4"
            style={{ background: "linear-gradient(135deg,#54a5d5,#27438a)" }}>
            <CheckCircle size={32} className="text-white" />
          </div>
          <h3 className="text-xl font-bold text-gray-800 mb-2">Did you find this item?</h3>
          <p className="text-gray-400 text-sm mb-6">
            Help reunite this item with its owner.
            <span className="block mt-1 text-xs">You'll be asked to sign in first.</span>
          </p>
          <button onClick={handleFoundIt} disabled={checkingAuth}
            className="w-full flex items-center justify-center gap-3 py-4 rounded-xl text-white font-bold text-lg transition-all hover:scale-[1.02] hover:shadow-lg active:scale-[0.98] disabled:opacity-60"
            style={{ background: "linear-gradient(135deg,#54a5d5,#27438a)" }}>
            {checkingAuth ? "Checking…" : <><CheckCircle size={22} />I Found This Item<ArrowRight size={20} /></>}
          </button>
        </motion.div>
      </div>
    </div>
  );
}
