import { useState, useEffect } from "react";
import { X, Accessibility, Type, AlignJustify, Minus, Plus, Moon, Sun, Contrast, Eye, Link, MousePointer, Keyboard, Layout, RotateCcw } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

// ─── State ────────────────────────────────────────────────────────────────────

interface A11yState {
  fontSize: number;        // 100 = default (%)
  dyslexiaFont: boolean;
  lineHeight: boolean;
  letterSpacing: boolean;
  darkMode: boolean;
  highContrast: boolean;
  grayscale: boolean;
  saturation: number;      // 100 = default (%)
  invertColors: boolean;
  highlightLinks: boolean;
  biggerCursor: boolean;
  keyboardNav: boolean;
  focusIndicators: boolean;
  simplifiedLayout: boolean;
}

const DEFAULT: A11yState = {
  fontSize: 100,
  dyslexiaFont: false,
  lineHeight: false,
  letterSpacing: false,
  darkMode: false,
  highContrast: false,
  grayscale: false,
  saturation: 100,
  invertColors: false,
  highlightLinks: false,
  biggerCursor: false,
  keyboardNav: false,
  focusIndicators: false,
  simplifiedLayout: false,
};

const LS_KEY = "a11y_settings";

function load(): A11yState {
  try { return { ...DEFAULT, ...JSON.parse(localStorage.getItem(LS_KEY) || "{}") }; }
  catch { return DEFAULT; }
}

// ─── CSS builder ─────────────────────────────────────────────────────────────

function buildCSS(s: A11yState): string {
  const rules: string[] = [];

  if (s.fontSize !== 100) rules.push(`html { font-size: ${s.fontSize}% !important; }`);

  if (s.dyslexiaFont) rules.push(`
    * { font-family: 'Lexend', 'Arial', Helvetica, sans-serif !important; }
  `);

  if (s.lineHeight) rules.push(`
    p, li, span, label, input, textarea, td, div {
      line-height: 1.9 !important;
    }
  `);

  if (s.letterSpacing) rules.push(`
    p, li, span, label, button, a, input, textarea {
      letter-spacing: 0.07em !important;
      word-spacing: 0.12em !important;
    }
  `);

  if (s.highContrast) rules.push(`
    body, main, aside, header, footer, section, article, div {
      background-color: #000 !important;
      color: #fff !important;
    }
    button { background: #fff !important; color: #000 !important; border: 2px solid #fff !important; }
    input, select, textarea { background: #111 !important; color: #fff !important; border: 2px solid #ffff00 !important; }
    a { color: #ffff00 !important; text-decoration: underline !important; }
    img { filter: brightness(0.85); }
  `);

  if (s.highlightLinks) rules.push(`
    a, button[role="link"] {
      text-decoration: underline !important;
      text-underline-offset: 4px !important;
      text-decoration-thickness: 2px !important;
      background-color: rgba(255, 255, 100, 0.35) !important;
      color: #0000cc !important;
      padding: 0 2px !important;
      border-radius: 2px !important;
    }
  `);

  if (s.keyboardNav) rules.push(`
    *:focus {
      outline: 3px solid #FF746C !important;
      outline-offset: 3px !important;
    }
    [tabindex], a, button, input, select, textarea {
      outline-style: solid !important;
    }
  `);

  if (s.focusIndicators) rules.push(`
    *:focus-visible {
      outline: 4px solid #54A5D5 !important;
      outline-offset: 4px !important;
      box-shadow: 0 0 0 7px rgba(84, 165, 213, 0.28) !important;
    }
  `);

  if (s.biggerCursor) rules.push(`
    *, *:hover {
      cursor: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 32 32'%3E%3Cpath d='M4 2L4 28L11 21L16 31L21 28.5L16 19L26 19Z' fill='%23000' stroke='%23fff' stroke-width='1.5'/%3E%3C/svg%3E") 4 2, auto !important;
    }
  `);

  if (s.simplifiedLayout) rules.push(`
    * {
      animation: none !important;
      transition: none !important;
      box-shadow: none !important;
      background-image: none !important;
    }
    .rounded-2xl, .rounded-xl, .rounded-lg, .rounded-full {
      border-radius: 6px !important;
    }
    [class*="backdrop-blur"] { backdrop-filter: none !important; }
  `);

  return rules.join("\n");
}

function buildFilter(s: A11yState): string {
  const f: string[] = [];
  if (s.grayscale)              f.push("grayscale(100%)");
  if (s.invertColors)           f.push("invert(100%)");
  if (s.saturation !== 100)     f.push(`saturate(${s.saturation}%)`);
  return f.join(" ");
}

function applyAll(s: A11yState) {
  // Font (dyslexia) — load Lexend if needed
  if (s.dyslexiaFont && !document.getElementById("a11y-lexend")) {
    const link = document.createElement("link");
    link.id = "a11y-lexend";
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Lexend:wght@300;400;500;600;700&display=swap";
    document.head.appendChild(link);
  }

  // CSS overrides
  let el = document.getElementById("a11y-styles") as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement("style");
    el.id = "a11y-styles";
    document.head.appendChild(el);
  }
  el.textContent = buildCSS(s);

  // Filter (grayscale / invert / saturation) on <html>
  const filter = buildFilter(s);
  document.documentElement.style.filter = filter;

  // Dark mode via Tailwind class
  document.documentElement.classList.toggle("dark", s.darkMode);

  localStorage.setItem(LS_KEY, JSON.stringify(s));
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function AccessibilityWidget() {
  const [open, setOpen] = useState(false);
  const [s, setS] = useState<A11yState>(load);

  const set = (patch: Partial<A11yState>) => {
    setS(prev => {
      const next = { ...prev, ...patch };
      applyAll(next);
      return next;
    });
  };

  // Apply saved settings on mount
  useEffect(() => { applyAll(s); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = () => { set(DEFAULT); };

  // ── Section helpers ────────────────────────────────────────────────────────
  const Toggle = ({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) => (
    <button onClick={onClick}
      className="flex items-center justify-between w-full px-3 py-2.5 rounded-xl text-sm font-medium transition-all"
      style={active
        ? { backgroundColor: "#54A5D5", color: "#fff" }
        : { backgroundColor: "#f3f4f6", color: "#374151" }}
      onMouseEnter={e => !active && (e.currentTarget.style.backgroundColor = "#e5e7eb")}
      onMouseLeave={e => !active && (e.currentTarget.style.backgroundColor = "#f3f4f6")}>
      {children}
      <span className={`w-5 h-5 rounded-full border-2 flex items-center justify-center text-xs shrink-0 ml-2 ${active ? "border-white bg-white/30" : "border-gray-400"}`}>
        {active ? "✓" : ""}
      </span>
    </button>
  );

  const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div>
      <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">{title}</p>
      <div className="space-y-1.5">{children}</div>
    </div>
  );

  return (
    <>
      {/* Floating button — bottom left */}
      <button
        onClick={() => setOpen(o => !o)}
        aria-label="Open accessibility settings"
        className="fixed bottom-6 left-6 z-50 w-14 h-14 rounded-full shadow-xl flex items-center justify-center transition-all hover:scale-110 active:scale-95"
        style={{ background: "linear-gradient(135deg,#54A5D5,#27438a)" }}>
        <Accessibility size={26} color="#fff" />
      </button>

      {/* Backdrop */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/30 z-40"
            onClick={() => setOpen(false)} />
        )}
      </AnimatePresence>

      {/* Side panel */}
      <AnimatePresence>
        {open && (
          <motion.aside
            initial={{ x: -360 }} animate={{ x: 0 }} exit={{ x: -360 }}
            transition={{ type: "spring", stiffness: 340, damping: 32 }}
            className="fixed left-0 top-0 bottom-0 z-50 w-80 bg-white shadow-2xl flex flex-col overflow-hidden"
            aria-label="Accessibility settings panel">

            {/* Header */}
            <div className="shrink-0 flex items-center justify-between px-5 py-4 text-white"
              style={{ background: "linear-gradient(135deg,#54A5D5,#27438a)" }}>
              <div className="flex items-center gap-2.5">
                <Accessibility size={22} />
                <div>
                  <h2 className="font-bold text-base leading-tight">Accessibility</h2>
                  <p className="text-white/70 text-xs">Customize your experience</p>
                </div>
              </div>
              <button onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/20 transition-colors" aria-label="Close">
                <X size={18} />
              </button>
            </div>

            {/* Settings */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">

              {/* ── Content ── */}
              <Section title="Content Adjustments">
                {/* Font size row */}
                <div className="flex items-center justify-between bg-gray-50 rounded-xl px-3 py-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                    <Type size={15} className="text-gray-500" />
                    Text Size
                    <span className="text-xs text-[#54A5D5] font-bold">{s.fontSize}%</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => set({ fontSize: Math.max(80, s.fontSize - 10) })}
                      disabled={s.fontSize <= 80}
                      className="w-7 h-7 rounded-lg bg-gray-200 hover:bg-[#54A5D5] hover:text-white flex items-center justify-center transition-colors disabled:opacity-30"
                      aria-label="Decrease text size">
                      <Minus size={13} />
                    </button>
                    <button onClick={() => set({ fontSize: Math.min(150, s.fontSize + 10) })}
                      disabled={s.fontSize >= 150}
                      className="w-7 h-7 rounded-lg bg-gray-200 hover:bg-[#54A5D5] hover:text-white flex items-center justify-center transition-colors disabled:opacity-30"
                      aria-label="Increase text size">
                      <Plus size={13} />
                    </button>
                  </div>
                </div>

                <Toggle active={s.dyslexiaFont} onClick={() => set({ dyslexiaFont: !s.dyslexiaFont })}>
                  <span className="flex items-center gap-2"><Type size={14} /> Dyslexia-Friendly Font</span>
                </Toggle>
                <Toggle active={s.lineHeight} onClick={() => set({ lineHeight: !s.lineHeight })}>
                  <span className="flex items-center gap-2"><AlignJustify size={14} /> Increased Line Height</span>
                </Toggle>
                <Toggle active={s.letterSpacing} onClick={() => set({ letterSpacing: !s.letterSpacing })}>
                  <span className="flex items-center gap-2">
                    <span className="text-sm font-mono tracking-widest">A·B</span> Letter Spacing
                  </span>
                </Toggle>
              </Section>

              {/* ── Color ── */}
              <Section title="Color Adjustments">
                <Toggle active={s.darkMode} onClick={() => set({ darkMode: !s.darkMode })}>
                  <span className="flex items-center gap-2">{s.darkMode ? <Sun size={14} /> : <Moon size={14} />} Dark Mode</span>
                </Toggle>
                <Toggle active={s.highContrast} onClick={() => set({ highContrast: !s.highContrast })}>
                  <span className="flex items-center gap-2"><Contrast size={14} /> High Contrast</span>
                </Toggle>
                <Toggle active={s.grayscale} onClick={() => set({ grayscale: !s.grayscale })}>
                  <span className="flex items-center gap-2"><Eye size={14} /> Grayscale</span>
                </Toggle>
                <Toggle active={s.invertColors} onClick={() => set({ invertColors: !s.invertColors })}>
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded-full bg-gray-800 border border-gray-300" />
                    Invert Colors
                  </span>
                </Toggle>

                {/* Saturation slider */}
                <div className="bg-gray-50 rounded-xl px-3 py-2.5">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-gray-700 flex items-center gap-2">
                      <span className="text-base">🎨</span> Saturation
                    </span>
                    <span className="text-xs font-bold text-[#54A5D5]">{s.saturation}%</span>
                  </div>
                  <input type="range" min={0} max={200} value={s.saturation}
                    onChange={e => set({ saturation: Number(e.target.value) })}
                    className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
                    style={{
                      background: `linear-gradient(to right, #54A5D5 ${s.saturation / 2}%, #e5e7eb ${s.saturation / 2}%)`,
                      accentColor: "#54A5D5",
                    }}
                    aria-label="Saturation" />
                  <div className="flex justify-between text-xs text-gray-400 mt-1">
                    <span>None</span><span>Default</span><span>High</span>
                  </div>
                </div>
              </Section>

              {/* ── Navigation ── */}
              <Section title="Navigation">
                <Toggle active={s.highlightLinks} onClick={() => set({ highlightLinks: !s.highlightLinks })}>
                  <span className="flex items-center gap-2"><Link size={14} /> Highlight Links</span>
                </Toggle>
                <Toggle active={s.biggerCursor} onClick={() => set({ biggerCursor: !s.biggerCursor })}>
                  <span className="flex items-center gap-2"><MousePointer size={14} /> Bigger Cursor</span>
                </Toggle>
                <Toggle active={s.keyboardNav} onClick={() => set({ keyboardNav: !s.keyboardNav })}>
                  <span className="flex items-center gap-2"><Keyboard size={14} /> Keyboard Navigation</span>
                </Toggle>
                <Toggle active={s.focusIndicators} onClick={() => set({ focusIndicators: !s.focusIndicators })}>
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded border-2 border-[#54A5D5]" />
                    Focus Indicators
                  </span>
                </Toggle>
              </Section>

              {/* ── Organization ── */}
              <Section title="Organization">
                <Toggle active={s.simplifiedLayout} onClick={() => set({ simplifiedLayout: !s.simplifiedLayout })}>
                  <span className="flex items-center gap-2"><Layout size={14} /> Simplified Layout</span>
                </Toggle>
              </Section>
            </div>

            {/* Footer — reset */}
            <div className="shrink-0 px-4 py-3 border-t border-gray-100">
              <button onClick={reset}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border-2 border-gray-200 text-gray-600 text-sm font-medium hover:border-[#FF746C] hover:text-[#FF746C] transition-colors">
                <RotateCcw size={14} /> Reset All Settings
              </button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
