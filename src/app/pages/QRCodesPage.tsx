import { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import { Home, Search, QrCode, Plus, Download, Printer, Trash2, Eye, CheckCircle, X, ExternalLink, Upload } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import { supabase } from "../utils/supabase";
import { awardBadge } from "../utils/badges";
import { ImageWithFallback } from "../components/figma/ImageWithFallback";
import bearLogo from "../../imports/bear_2.png";

export interface QRItem {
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
  image_url: string;
  created_at: string;
  qr_url: string;
}

const PROD_DOMAIN = "https://claimatcreek.netlify.app";

const CATEGORIES = [
  "Electronics","Clothing","Accessories","School Supplies",
  "Sports Equipment","Books","Keys","Wallet / Purse","Bag / Backpack","Other",
];

const blank = {
  item_name:"",category:"",brand:"",color:"",
  description:"",distinguishing_features:"",
  owner_name:"",owner_email:"",owner_phone:"",
  image_url:"",
};

const LS_KEY = "claim_at_creek_qr_items";

function loadSaved(): QRItem[] {
  try { return JSON.parse(localStorage.getItem(LS_KEY) || "[]"); }
  catch { return []; }
}

function buildQrUrl(id: string): string {
  return `${PROD_DOMAIN}/qr-codeinfo/${id}`;
}

export default function QRCodesPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState(blank);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [currentItem, setCurrentItem] = useState<QRItem | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [successAnim, setSuccessAnim] = useState(false);
  const [items, setItems] = useState<QRItem[]>([]);
  const [modalItem, setModalItem] = useState<QRItem | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { navigate("/"); return; }
      setUserId(session.user.id);
      const { data: profile } = await supabase
        .from("profiles").select("full_name, email").eq("id", session.user.id).single();
      if (profile) setForm(f => ({ ...f, owner_name: profile.full_name || "", owner_email: profile.email || "" }));
    };
    init();
    setItems(loadSaved());
  }, [navigate]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm(f => ({ ...f, [e.target.name]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    const id = crypto.randomUUID();

    // 1. Upload image to Supabase Storage if provided
    let imageUrl = "";
    if (imageFile) {
      const ext = imageFile.name.split(".").pop() || "jpg";
      const path = `qr-items/${id}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("qr-item-images")
        .upload(path, imageFile, { cacheControl: "3600", upsert: true });
      if (uploadError) {
        toast.error(`Image upload failed: ${uploadError.message}`, { duration: 8000 });
        setSubmitting(false);
        return;
      }
      imageUrl = supabase.storage.from("qr-item-images").getPublicUrl(path).data.publicUrl;
    }

    const qr_url = buildQrUrl(id);

    // 2. Save to Supabase Items table
    const { error: dbError } = await supabase.from("Items").insert({
      id,
      item_name: form.item_name,
      category: form.category,
      brand: form.brand || null,
      color: form.color || null,
      description: form.description || null,
      distinguishing_features: form.distinguishing_features || null,
      owner_name: form.owner_name,
      owner_email: form.owner_email,
      owner_phone: form.owner_phone || null,
      owner_user_id: userId,
      status: "registered",
      image_url: imageUrl || null,
    });

    if (dbError) {
      toast.error(`Database error: ${dbError.message}`, { duration: 10000 });
      console.error("Supabase insert error:", dbError);
      setSubmitting(false);
      return;
    }

    // 3. Save to localStorage as local cache
    const newItem: QRItem = { id, ...form, image_url: imageUrl, created_at: new Date().toISOString(), qr_url };
    const updated = [newItem, ...loadSaved()];
    localStorage.setItem(LS_KEY, JSON.stringify(updated));
    setItems(updated);
    setCurrentItem(newItem);
    setImageFile(null);
    setSuccessAnim(true);
    setTimeout(() => setShowPreview(true), 700);
    toast.success("Saved to database — QR code generated!");
    if (userId) awardBadge(userId, "qr_creator");
    setSubmitting(false);
  };

  const getCanvas = (canvasId: string) => document.getElementById(canvasId) as HTMLCanvasElement | null;

  const downloadPNG = (itemName: string, canvasId: string) => {
    const c = getCanvas(canvasId); if (!c) return;
    const a = document.createElement("a");
    a.download = `qr-${itemName.replace(/\s+/g, "-")}.png`;
    a.href = c.toDataURL("image/png"); a.click();
  };

  const downloadPDF = async (item: QRItem, canvasId: string) => {
    const c = getCanvas(canvasId); if (!c) return;
    const img = c.toDataURL("image/png");
    const { jsPDF } = await import("jspdf");
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: [70, 90] });
    pdf.addImage(img, "PNG", 10, 8, 50, 50);
    pdf.setFontSize(11); pdf.setFont("helvetica", "bold"); pdf.setTextColor(39, 67, 138);
    pdf.text(item.item_name, 35, 65, { align: "center", maxWidth: 50 });
    pdf.setFontSize(7); pdf.setFont("helvetica", "normal"); pdf.setTextColor(110, 110, 110);
    pdf.text("If found, please scan this QR code.", 35, 72, { align: "center" });
    pdf.text("Claim at Creek · Cherry Creek High School", 35, 78, { align: "center" });
    pdf.save(`label-${item.item_name.replace(/\s+/g, "-")}.pdf`);
  };

  const printLabel = (item: QRItem, canvasId: string) => {
    const c = getCanvas(canvasId); if (!c) return;
    const img = c.toDataURL("image/png");
    const w = window.open("", "_blank"); if (!w) return;
    w.document.write(`<!DOCTYPE html><html><head><title>QR Label</title>
<style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:Arial,sans-serif;display:flex;justify-content:center;align-items:center;min-height:100vh}
.label{border:2px dashed #ccc;padding:16px;text-align:center;width:260px;border-radius:8px}
.qr{width:180px;height:180px;display:block;margin:0 auto 10px}.name{font-size:15px;font-weight:700;color:#27438a;margin-bottom:4px}
.sub{font-size:10px;color:#666}@media print{body{display:block}.label{border:2px dashed #999;margin:8mm auto}}</style>
</head><body><div class="label"><img src="${img}" class="qr" alt="QR"/>
<div class="name">${item.item_name}</div><div class="sub">If found, please scan this QR code.</div>
<div class="sub" style="color:#aaa;font-size:9px;margin-top:2px">Claim at Creek</div>
</div><script>window.onload=()=>setTimeout(()=>window.print(),400)</script></body></html>`);
    w.document.close();
  };

  const handleDelete = (id: string) => {
    if (!confirm("Delete this item and its QR code?")) return;
    const updated = items.filter(i => i.id !== id);
    localStorage.setItem(LS_KEY, JSON.stringify(updated));
    setItems(updated);
    if (currentItem?.id === id) { setCurrentItem(null); setShowPreview(false); setSuccessAnim(false); }
    toast.success("Item deleted.");
    // Also try deleting from Supabase
    supabase.from("Items").delete().eq("id", id).then(() => {}).catch(() => {});
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-40 shadow-md" style={{ backgroundColor: "#54a5d5" }}>
        <div className="flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <ImageWithFallback src={bearLogo} alt="Claim at Creek" className="h-10 w-auto object-contain" />
            <h1 className="text-2xl font-bold text-white">Claim at Creek</h1>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => navigate("/student/dashboard")} className="flex items-center gap-2 px-4 py-2 text-white hover:bg-[#FF746C] rounded-lg transition-colors">
              <Home size={20} /><span className="hidden sm:inline">Home</span>
            </button>
            <button onClick={() => navigate("/student/search")} className="flex items-center gap-2 px-4 py-2 text-white hover:bg-[#FF746C] rounded-lg transition-colors">
              <Search size={20} /><span className="hidden sm:inline">Search</span>
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ backgroundColor: "#e8f4fa" }}>
            <QrCode size={24} style={{ color: "#54a5d5" }} />
          </div>
          <div>
            <h2 className="text-3xl font-bold text-gray-800">My QR Codes</h2>
            <p className="text-gray-500 text-sm">Register belongings and generate scannable labels</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-12">
          {/* Form */}
          <div className="bg-white rounded-2xl shadow-md p-6 sm:p-8">
            <div className="flex items-center gap-2 mb-6">
              <Plus size={20} style={{ color: "#54a5d5" }} />
              <h3 className="text-xl font-bold text-gray-800">Register a New Item</h3>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Item Name *</label>
                <input name="item_name" value={form.item_name} onChange={handleChange} required
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#54a5d5]"
                  placeholder="e.g. Blue Hydro Flask" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Category *</label>
                <select name="category" value={form.category} onChange={handleChange} required
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#54a5d5]">
                  <option value="">Select category</option>
                  {CATEGORIES.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Brand</label>
                  <input name="brand" value={form.brand} onChange={handleChange}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#54a5d5]" placeholder="e.g. Nike" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Color</label>
                  <input name="color" value={form.color} onChange={handleChange}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#54a5d5]" placeholder="e.g. Navy Blue" />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea name="description" value={form.description} onChange={handleChange} rows={3}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#54a5d5] resize-none"
                  placeholder="Describe the item..." />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Distinguishing Features</label>
                <textarea name="distinguishing_features" value={form.distinguishing_features} onChange={handleChange} rows={2}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#54a5d5] resize-none"
                  placeholder="Stickers, scratches, engravings..." />
              </div>
              {/* Image Upload */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Item Photo <span className="text-gray-400">(optional)</span></label>
                <div className="border-2 border-dashed border-gray-300 rounded-lg p-5 text-center hover:border-[#54a5d5] transition-colors">
                  {!imageFile ? (
                    <label htmlFor="qr-image-upload" className="cursor-pointer">
                      <Upload size={36} className="mx-auto mb-2 text-gray-300" />
                      <p className="text-sm text-gray-500">Click to upload a photo</p>
                      <p className="text-xs text-gray-400 mt-1">PNG, JPG up to 10MB</p>
                      <input id="qr-image-upload" type="file" accept="image/*" className="hidden"
                        onChange={e => setImageFile(e.target.files?.[0] || null)} />
                    </label>
                  ) : (
                    <div className="space-y-2">
                      <div className="relative w-full max-w-xs mx-auto">
                        <img src={URL.createObjectURL(imageFile)} alt="Preview"
                          className="w-full h-32 object-contain rounded-lg bg-gray-50" />
                        <button type="button" onClick={() => setImageFile(null)}
                          className="absolute top-1 right-1 p-1.5 bg-red-500 hover:bg-red-600 text-white rounded-full transition-colors shadow">
                          <X size={14} />
                        </button>
                      </div>
                      <p className="text-xs text-gray-500">{imageFile.name}</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="border-t pt-4">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">Owner Info</p>
                <div className="space-y-3">
                  <input name="owner_name" value={form.owner_name} onChange={handleChange} required
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#54a5d5]" placeholder="Owner Name *" />
                  <input name="owner_email" value={form.owner_email} onChange={handleChange} type="email" required
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#54a5d5]" placeholder="Owner Email *" />
                  <input name="owner_phone" value={form.owner_phone} onChange={handleChange} type="tel"
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#54a5d5]" placeholder="Phone (optional)" />
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => { setForm(blank); setImageFile(null); }}
                  className="flex-1 py-3 border border-gray-300 text-gray-700 font-medium rounded-lg hover:bg-[#FF746C] hover:text-white hover:border-[#FF746C] transition-colors">
                  Reset Form
                </button>
                <button type="submit" disabled={submitting}
                  className="flex-1 py-3 bg-[#54a5d5] text-white font-medium rounded-lg hover:bg-[#FF746C] transition-all disabled:opacity-50">
                  {submitting ? "Saving…" : "Generate QR Code"}
                </button>
              </div>
            </form>
          </div>

          {/* Preview */}
          <div className="flex flex-col">
            <AnimatePresence mode="wait">
              {!successAnim && (
                <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  className="flex-1 bg-white rounded-2xl shadow-md flex flex-col items-center justify-center p-10 text-center border-2 border-dashed border-gray-200 min-h-[420px]">
                  <div className="w-20 h-20 rounded-2xl flex items-center justify-center mb-4" style={{ backgroundColor: "#e8f4fa" }}>
                    <QrCode size={40} style={{ color: "#54a5d5" }} />
                  </div>
                  <h4 className="text-lg font-semibold text-gray-600 mb-2">QR Code Preview</h4>
                  <p className="text-sm text-gray-400">Fill out the form and click Generate to create your label.</p>
                </motion.div>
              )}
              {successAnim && !showPreview && (
                <motion.div key="anim" initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }}
                  className="flex-1 bg-white rounded-2xl shadow-md flex flex-col items-center justify-center p-10 min-h-[420px]">
                  <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 18 }}>
                    <CheckCircle size={72} className="text-green-500 mb-4" />
                  </motion.div>
                  <p className="text-xl font-bold text-gray-800">Item Registered!</p>
                  <p className="text-gray-400 text-sm mt-1">Building your QR code…</p>
                </motion.div>
              )}
              {showPreview && currentItem && (
                <motion.div key="preview" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                  className="bg-white rounded-2xl shadow-md p-6 sm:p-8">
                  <div className="flex items-center justify-between mb-5">
                    <h3 className="text-xl font-bold text-gray-800">Your QR Code</h3>
                    <span className="px-3 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">Active</span>
                  </div>
                  <div className="flex flex-col items-center mb-5">
                    <div className="p-4 bg-white rounded-2xl shadow-inner border border-gray-100">
                      <QRCodeCanvas id="main-qr" value={currentItem.qr_url} size={220} level="H"
                        bgColor="#ffffff" fgColor="#27438a"
                        imageSettings={{ src: bearLogo, height: 44, width: 44, excavate: true }} />
                    </div>
                    <p className="mt-4 text-lg font-bold text-gray-800">{currentItem.item_name}</p>
                    <p className="text-sm text-gray-400 mt-1">Scan if this item is found.</p>
                  </div>
                  {/* Preview link */}
                  <a href={currentItem.qr_url} target="_blank" rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 w-full mb-4 py-2.5 border-2 border-dashed border-[#54a5d5] text-[#54a5d5] rounded-lg hover:bg-[#54a5d5] hover:text-white transition-colors text-sm font-medium">
                    <ExternalLink size={15} /> Preview Page (what scanners see)
                  </a>
                  <div className="grid grid-cols-2 gap-3 mb-3">
                    <button onClick={() => downloadPNG(currentItem.item_name, "main-qr")}
                      className="flex items-center justify-center gap-2 py-2.5 bg-[#54a5d5] text-white rounded-lg hover:bg-[#FF746C] transition-colors text-sm font-medium">
                      <Download size={15} /> Download PNG
                    </button>
                    <button onClick={() => downloadPDF(currentItem, "main-qr")}
                      className="flex items-center justify-center gap-2 py-2.5 bg-[#27438a] text-white rounded-lg hover:bg-[#FF746C] transition-colors text-sm font-medium">
                      <Download size={15} /> Download PDF
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <button onClick={() => printLabel(currentItem, "main-qr")}
                      className="flex items-center justify-center gap-2 py-2.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-[#FF746C] hover:text-white hover:border-[#FF746C] transition-colors text-sm font-medium">
                      <Printer size={15} /> Print Label
                    </button>
                    <button onClick={() => { setShowPreview(false); setSuccessAnim(false); setCurrentItem(null); setForm(blank); }}
                      className="flex items-center justify-center gap-2 py-2.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-[#FF746C] hover:text-white hover:border-[#FF746C] transition-colors text-sm font-medium">
                      <Plus size={15} /> Generate Another
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Previously Generated */}
        <div>
          <h3 className="text-2xl font-bold text-gray-800 mb-6">Previously Generated</h3>
          {items.length === 0 ? (
            <div className="bg-white rounded-2xl shadow-md p-10 text-center border-2 border-dashed border-gray-200">
              <QrCode size={36} className="mx-auto mb-3 text-gray-300" />
              <p className="text-gray-400">No registered items yet.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {items.map(item => (
                <div key={item.id} className="bg-white rounded-2xl shadow-md p-5 hover:shadow-lg transition-shadow">
                  <div className="flex items-start justify-between mb-3">
                    <div className="min-w-0">
                      <h4 className="font-semibold text-gray-800 truncate">{item.item_name}</h4>
                      <p className="text-sm text-gray-400">{item.category}{item.brand ? ` · ${item.brand}` : ""}</p>
                    </div>
                  </div>
                  <div className="flex justify-center my-3">
                    <QRCodeCanvas id={`qr-${item.id}`} value={item.qr_url} size={120} level="H"
                      bgColor="#ffffff" fgColor="#27438a"
                      imageSettings={{ src: bearLogo, height: 24, width: 24, excavate: true }} />
                  </div>
                  <p className="text-xs text-gray-400 text-center mb-3">
                    {new Date(item.created_at).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => setModalItem(item)}
                      className="flex items-center justify-center gap-1.5 py-2 text-sm border border-gray-200 rounded-lg hover:bg-[#54a5d5] hover:text-white hover:border-[#54a5d5] transition-colors">
                      <Eye size={14} /> View
                    </button>
                    <a href={item.qr_url} target="_blank" rel="noopener noreferrer"
                      className="flex items-center justify-center gap-1.5 py-2 text-sm border border-gray-200 rounded-lg hover:bg-[#54a5d5] hover:text-white hover:border-[#54a5d5] transition-colors">
                      <ExternalLink size={14} /> Preview
                    </a>
                    <button onClick={() => downloadPNG(item.item_name, `qr-${item.id}`)}
                      className="flex items-center justify-center gap-1.5 py-2 text-sm border border-gray-200 rounded-lg hover:bg-[#54a5d5] hover:text-white hover:border-[#54a5d5] transition-colors">
                      <Download size={14} /> PNG
                    </button>
                    <button onClick={() => printLabel(item, `qr-${item.id}`)}
                      className="flex items-center justify-center gap-1.5 py-2 text-sm border border-gray-200 rounded-lg hover:bg-[#54a5d5] hover:text-white hover:border-[#54a5d5] transition-colors">
                      <Printer size={14} /> Print
                    </button>
                    <button onClick={() => handleDelete(item.id)}
                      className="col-span-2 flex items-center justify-center gap-1.5 py-2 text-sm border border-red-200 text-red-500 rounded-lg hover:bg-red-500 hover:text-white hover:border-red-500 transition-colors">
                      <Trash2 size={14} /> Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {modalItem && (
          <motion.div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setModalItem(null)}>
            <motion.div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-sm"
              initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
              onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-5">
                <h3 className="text-lg font-bold text-gray-800 truncate mr-3">{modalItem.item_name}</h3>
                <button onClick={() => setModalItem(null)} className="p-1.5 rounded-lg hover:bg-gray-100 shrink-0"><X size={20} /></button>
              </div>
              <div className="flex justify-center mb-4">
                <QRCodeCanvas id="modal-qr" value={modalItem.qr_url} size={240} level="H"
                  bgColor="#ffffff" fgColor="#27438a"
                  imageSettings={{ src: bearLogo, height: 48, width: 48, excavate: true }} />
              </div>
              <p className="text-center text-sm text-gray-400 mb-4">Scan if this item is found.</p>
              <div className="grid grid-cols-3 gap-2 mb-3">
                <button onClick={() => downloadPNG(modalItem.item_name, "modal-qr")}
                  className="flex items-center justify-center gap-1 py-2 text-xs bg-[#54a5d5] text-white rounded-lg hover:bg-[#FF746C] transition-colors">
                  <Download size={12} /> PNG
                </button>
                <button onClick={() => downloadPDF(modalItem, "modal-qr")}
                  className="flex items-center justify-center gap-1 py-2 text-xs bg-[#27438a] text-white rounded-lg hover:bg-[#FF746C] transition-colors">
                  <Download size={12} /> PDF
                </button>
                <button onClick={() => printLabel(modalItem, "modal-qr")}
                  className="flex items-center justify-center gap-1 py-2 text-xs border border-gray-300 text-gray-700 rounded-lg hover:bg-[#FF746C] hover:text-white hover:border-[#FF746C] transition-colors">
                  <Printer size={12} /> Print
                </button>
              </div>
              <a href={modalItem.qr_url} target="_blank" rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 w-full py-2 text-xs border-2 border-dashed border-[#54a5d5] text-[#54a5d5] rounded-lg hover:bg-[#54a5d5] hover:text-white transition-colors">
                <ExternalLink size={12} /> Preview Page
              </a>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
