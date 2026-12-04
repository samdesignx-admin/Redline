import { useState, useEffect, useCallback, useRef } from "react";
import AdminPage from "./AdminPage.jsx";
import BillingPanel from "./components/BillingPanel.jsx";
import HelpPage from "./components/HelpPage.jsx";
import BrandLogo from "./components/BrandLogo.jsx";
import SupportChat from "./SupportChat.jsx";
import { LEGAL_CONTENT, POLICY_UPDATED } from "./legal/policies.js";
import { stripDashLines, parseIssues, parseNumberedList, parseDashList, parseSummary, parseTop10, parseScorecard, normalizeReportText, parseReport, buildPlainTextSummary } from "./utils/reportParser.js";
import { missingBatchSections } from "./utils/reportCompleteness.js";
import {
  Squiggle,
  SeverityBadge,
  IssueCard,
  ScoreBar,
  SectionIntro,
  EmptyIssueState,
  Section,
  ListBlock,
  Modal,
} from "./components/ui/AuditAtoms.jsx";
import { C, FONT_IMPORT, SEVERITY_STYLES, SITE_URL, SCREEN_LIMIT, NAV_LIMIT, AUDIT_QUOTA, AUDIT_PRICE_USD, BETA_DISCOUNT_PERCENT, BETA_AUDIT_PRICE_USD, QUOTA_MESSAGE } from "./config/index.js";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import {
  Upload, Image as ImageIcon, X, Sparkles, Loader2, RefreshCw, Copy, Check,
  AlertTriangle, AlertCircle, Info, ShieldCheck, Eye, Gauge, Trophy,
  Zap, FileText, Stamp, Navigation as NavIcon, Palette,
  Accessibility as A11yIcon, TrendingUp, Brain, Rocket,
  Mail, Download, History as HistoryIcon, Link2, ShieldAlert,
  ScrollText, LogIn, LogOut, UserPlus, Lock, Globe, Lightbulb, ArrowLeft, EyeOff,
  FileType2, Search, Trash2, ArrowRight, Users, BarChart3, MessageSquare, TestTube2, ClipboardList, Plus, Menu, Receipt, LifeBuoy, ChevronDown,
} from "lucide-react";

/* ----------------------------------------------------------------------- */
/* Warm "paper & red ink" theme tokens                                     */
/* ----------------------------------------------------------------------- */

/* ----------------------------------------------------------------------- */
/* Brand-adaptive report theme                                              */
/* ----------------------------------------------------------------------- */
const REPORT_THEME_FALLBACK = {
  mode: "uxnest-report", confidence: "fixed", isDark: false,
  primary: "#176B5B", accent: "#176B5B", background: "#F8FAF9", surface: "#FFFFFF",
  text: "#18211F", textDim: "#344740", muted: "#52605C", border: "#DCE7E2", soft: "#EEF6F3",
  coverStart: "#12302B", coverEnd: "#24584D", radius: 14, personality: "corporate", titleScale: 1, titleWeight: 800, letterSpacing: "-0.8pt", cardShadow: "0 1.5mm 5mm rgba(0,0,0,.055)", ornament: "grid", density: "structured", descriptor: "UXNEST SYSTEM",
};
const clampTheme = (n, min, max) => Math.min(max, Math.max(min, n));
const themeHex = (n) => clampTheme(Math.round(n), 0, 255).toString(16).padStart(2, "0");
const rgbHex = (r, g, b) => "#" + themeHex(r) + themeHex(g) + themeHex(b);
function rgbToThemeHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b); let h = 0, s = 0; const l = (max + min) / 2;
  if (max !== min) { const d = max - min; s = l > .5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) / 6 : max === g ? ((b - r) / d + 2) / 6 : ((r - g) / d + 4) / 6; }
  return [h * 360, s * 100, l * 100];
}
function themeHslHex(h, s, l) {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  const q = h < 60 ? [c,x,0] : h < 120 ? [x,c,0] : h < 180 ? [0,c,x] : h < 240 ? [0,x,c] : h < 300 ? [x,0,c] : [c,0,x];
  return rgbHex(255 * (q[0] + m), 255 * (q[1] + m), 255 * (q[2] + m));
}
function classifyVisualPersonality({ avgLum, avgSat, paletteDiversity, edgeDensity, dominantHue }) {
  if (avgSat >= 56 && paletteDiversity >= 7 && avgLum >= .42) return "playful";
  if (avgSat >= 52 && edgeDensity >= .11) return "bold";
  if (avgSat <= 28 && avgLum <= .56 && paletteDiversity <= 6) return "luxury";
  if (edgeDensity <= .085 && avgLum >= .55 && paletteDiversity <= 7) return "minimal";
  if (edgeDensity <= .115 && avgLum >= .5 && avgSat >= 24) return "rounded";
  return "corporate";
}

function personalityTokens(personality) {
  const map = {
    minimal: { radius: 5, titleScale: .96, titleWeight: 700, letterSpacing: "-1.1pt", cardShadow: "none", ornament: "line", density: "airy", descriptor: "MINIMAL SYSTEM" },
    bold: { radius: 6, titleScale: 1.14, titleWeight: 850, letterSpacing: "-1.7pt", cardShadow: "0 2.5mm 7mm rgba(0,0,0,.10)", ornament: "block", density: "assertive", descriptor: "BOLD SYSTEM" },
    playful: { radius: 22, titleScale: 1.05, titleWeight: 800, letterSpacing: "-1.2pt", cardShadow: "0 2mm 7mm rgba(0,0,0,.08)", ornament: "bubble", density: "expressive", descriptor: "PLAYFUL SYSTEM" },
    luxury: { radius: 3, titleScale: 1.0, titleWeight: 650, letterSpacing: ".15pt", cardShadow: "0 1.5mm 5mm rgba(0,0,0,.07)", ornament: "frame", density: "editorial", descriptor: "LUXURY SYSTEM" },
    rounded: { radius: 28, titleScale: 1.0, titleWeight: 750, letterSpacing: "-1.1pt", cardShadow: "0 2.5mm 8mm rgba(0,0,0,.07)", ornament: "blob", density: "soft", descriptor: "SOFT-ROUNDED SYSTEM" },
    corporate: { radius: 9, titleScale: 1.0, titleWeight: 800, letterSpacing: "-.8pt", cardShadow: "0 1.5mm 5mm rgba(0,0,0,.055)", ornament: "grid", density: "structured", descriptor: "CORPORATE SYSTEM" },
  };
  return map[personality] || map.corporate;
}

function extractBrandTheme(dataUrl) {
  return new Promise((resolve) => {
    if (!dataUrl || typeof window === "undefined") return resolve({ ...REPORT_THEME_FALLBACK });
    const img = new Image();
    img.onload = () => {
      try {
        const max = 120, scale = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
        const w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale)), h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
        const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext("2d", { willReadFrequently: true }); ctx.drawImage(img, 0, 0, w, h);
        const image = ctx.getImageData(0, 0, w, h), px = image.data;
        const hueBins = Array.from({ length: 36 }, () => ({ weight: 0, r: 0, g: 0, b: 0 }));
        const paletteBins = new Set();
        let lum = 0, satTotal = 0, count = 0, chromatic = 0, edgeSum = 0, edgeCount = 0;
        const gray = new Float32Array(w * h);

        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4, r = px[i], g = px[i + 1], b = px[i + 2], a = px[i + 3];
          gray[y * w + x] = a < 200 ? 255 : (.2126 * r + .7152 * g + .0722 * b);
        }

        for (let i = 0; i < px.length; i += 16) {
          const r = px[i], g = px[i + 1], b = px[i + 2], a = px[i + 3]; if (a < 200) continue;
          const l = (.2126 * r + .7152 * g + .0722 * b) / 255; lum += l; count++;
          const [hue, sat, light] = rgbToThemeHsl(r, g, b); satTotal += sat;
          paletteBins.add(Math.floor(r / 64) + "-" + Math.floor(g / 64) + "-" + Math.floor(b / 64));
          if (sat >= 20 && light >= 12 && light <= 90) {
            chromatic++;
            const weight = (sat / 100) * (.5 + Math.abs(light - 50) / 100), bin = hueBins[Math.floor(hue / 10) % 36];
            bin.weight += weight; bin.r += r * weight; bin.g += g * weight; bin.b += b * weight;
          }
        }
        for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) {
          const c = gray[y * w + x], gx = Math.abs(gray[y * w + x + 1] - gray[y * w + x - 1]), gy = Math.abs(gray[(y + 1) * w + x] - gray[(y - 1) * w + x]);
          if (c < 250 || gx + gy > 0) { edgeSum += Math.min(1, (gx + gy) / 120); edgeCount++; }
        }

        const best = hueBins.reduce((a, b) => b.weight > a.weight ? b : a, hueBins[0]);
        if (!count) return resolve({ ...REPORT_THEME_FALLBACK });
        const avgLum = lum / count, avgSat = satTotal / count, paletteDiversity = paletteBins.size;
        const edgeDensity = edgeCount ? edgeSum / edgeCount : 0;
        const fallbackHue = 164;
        const [hue, sat] = best.weight ? rgbToThemeHsl(best.r / best.weight, best.g / best.weight, best.b / best.weight) : [fallbackHue, 42, 50];
        const personality = classifyVisualPersonality({ avgLum, avgSat, paletteDiversity, edgeDensity, dominantHue: hue });
        const tokens = personalityTokens(personality);
        const isDark = avgLum < .42;

        resolve({
          mode: "brand-adaptive", confidence: best.weight ? "image" : "fallback", isDark, personality,
          ...tokens,
          metrics: { avgLum: Number(avgLum.toFixed(3)), avgSat: Math.round(avgSat), paletteDiversity, edgeDensity: Number(edgeDensity.toFixed(3)), chromaticShare: Number((chromatic / count).toFixed(3)) },
          primary: themeHslHex(hue, clampTheme(Math.max(sat, 48), 48, 86), isDark ? 62 : 38),
          accent: themeHslHex(hue + (personality === "playful" ? 42 : 28), clampTheme(Math.max(sat * .85, 42), 42, 78), isDark ? 68 : 46),
          background: isDark ? themeHslHex(hue, 18, personality === "luxury" ? 8 : 10) : themeHslHex(hue, personality === "minimal" ? 10 : 18, personality === "luxury" ? 95 : 97),
          surface: isDark ? themeHslHex(hue, 14, 15) : "#FFFFFF",
          text: isDark ? "#F5F7F6" : "#18211F", textDim: isDark ? "#C4CDC9" : "#52605C", muted: isDark ? "#93A09B" : "#77827E",
          border: isDark ? themeHslHex(hue, 12, 24) : themeHslHex(hue, 16, 88), soft: isDark ? themeHslHex(hue, 28, 18) : themeHslHex(hue, personality === "minimal" ? 28 : 45, 94),
          coverStart: isDark ? themeHslHex(hue, 38, personality === "luxury" ? 7 : 10) : themeHslHex(hue, personality === "luxury" ? 24 : 48, personality === "minimal" ? 16 : 18),
          coverEnd: isDark ? themeHslHex(hue + 16, 42, 18) : themeHslHex(hue + 12, personality === "playful" ? 65 : 55, personality === "minimal" ? 26 : 28),
        });
      } catch { resolve({ ...REPORT_THEME_FALLBACK }); }
    };
    img.onerror = () => resolve({ ...REPORT_THEME_FALLBACK }); img.src = dataUrl;
  });
}

/* ----------------------------------------------------------------------- */
/* Plan limits                                                              */
/* ----------------------------------------------------------------------- */
function screenLimitFor() {
  return SCREEN_LIMIT;
}
function navLimitFor() {
  // Fast Audit intentionally samples the homepage plus at most two key pages.
  // This keeps exploration bounded and predictable for beta users.
  return Math.min(NAV_LIMIT, 2);
}

/* ----------------------------------------------------------------------- */
/* Prompts                                                                  */
/* ----------------------------------------------------------------------- */
const SHARED_RULES = `For every issue identified:
1. Explain why it is a problem.
2. Describe the impact on users.
3. Provide a recommendation.
4. Estimate severity.

Severity levels: Critical, High, Medium, Low.

Be direct, professional, and specific. Avoid generic statements. Always focus on improving user outcomes and business outcomes.

BREVITY IS MANDATORY: "Why it matters" max 35 words. "Recommendation" max 30 words. Output only the number of issues actually supported by available evidence (zero is permitted with a substantive verification limitation). Never invent findings to meet an issue quota. For a clean section, explicitly state that no material issues were identified from the evidence. Use only the requested sections, with no preamble or commentary outside them.

For internal site search pages, a deliberate noindex directive is normally appropriate. Never recommend indexing internal search results or replacing them with an indexable page merely because noindex is present. Distinguish the page's UX from its legitimate indexing policy. Never let a recommendation contradict verified observations in the same audit.

Output ONLY the sections listed below — no other sections, no preamble, no closing commentary, no code fences, no markdown bold/asterisks around labels. Use these exact section headers and labels.

The issue block format, where required, is exactly:
Issue: <short title>
Severity: <Critical|High|Medium|Low>
Why it matters: <explanation>
Recommendation: <actionable fix>
(repeated for each issue)`;

/* The report is generated as 4 parallel batches to keep wall-clock time low.
   Each batch independently analyzes the same input and writes only its
   assigned sections; outputs are concatenated in this order. */
const REPORT_BATCHES = [
  `# Executive Summary
2-3 sentence summary of overall UX quality (max 60 words).
Overall UX Score: X/100
Overall Assessment: [one of: Excellent, Good, Average, Poor]
Top Strengths:
1.
2.
3.
Top Concerns:
1.
2.
3.
(Each strength/concern max 12 words.)`,

  `# Usability Analysis
Evaluate Navigation, Discoverability, Learnability, User Control, Error Prevention.
Use the issue block format for up to 3 evidence-supported issues. Never invent findings to reach a fixed count.

# Visual Design Analysis
Evaluate Layout, Alignment, Spacing, Typography, Color Usage, Consistency.
Use the issue block format, exactly 3 issues when 3 material issues exist.
If fewer than 3 material issues are supported, state that explicitly and do not invent a finding.`,

  `# Accessibility Review
Evaluate Contrast, Readability, Touch Targets, Screen Reader Friendliness, Keyboard Accessibility.
Use the issue block format for up to 3 evidence-supported issues. Never invent findings to reach a fixed count.

# SEO & Search Visibility Review
For URL audits, evaluate technical and on-page SEO using only the SEO evidence in the site dossier: title, meta description, H1 structure, canonical, robots/noindex directives, robots.txt availability and sitemap references, sitemap availability/valid XML, Open Graph metadata, structured data, language/viewport metadata, image alt coverage, and any user-provided target keywords.
If target keywords are provided, assess natural alignment across title, H1, headings, URL/content evidence; never recommend keyword stuffing.
Google Search Console ownership, indexing coverage, rankings, traffic, backlinks, and search performance cannot be verified from the public page alone; explicitly label these as unverified when relevant.
Output 0-3 technical or on-page SEO issues ONLY when the dossier contains direct evidence for each specific issue. Do not invent a third issue, and never turn an unavailable check into a confirmed negative. If the metadata is already present, do not recommend adding it. Omit unverifiable technical concerns from the issue list and briefly explain the evidence limitation instead.
For every supported SEO issue, begin the Why it matters text with one of:
Evidence basis: VERIFIED HTML —
Evidence basis: VERIFIED INFRASTRUCTURE —
Evidence basis: VISUAL OBSERVATION —
Evidence basis: UNVERIFIED —
Never convert an unverified condition into a factual claim.
For uploaded screenshots/documents where technical SEO cannot be verified, output the SEO section with 0 issues and a brief verification limitation.

# Trust & Credibility Review
Evaluate Professional appearance, Transparency, Security signals, User confidence.
Use the issue block format for up to 2 evidence-supported issues. Do not invent absent signals or claim unchecked pages lack those signals.`,

  `# Conversion Optimization Review
Evaluate Calls to Action, Friction Points, User Motivation, Form Complexity, Decision Making.
Use the issue block format for up to 2 evidence-supported issues. Do not invent absent signals or claim unchecked pages lack those signals.

# Cognitive Load Assessment
Evaluate Information Density, Mental Effort, Decision Fatigue, Content Clarity.
Use the issue block format, exactly 2 issues when material evidence exists.
If the available evidence does not support two material cognitive-load problems, output exactly:
No material cognitive-load issues identified from the available evidence.
Do not leave the section empty.`,

  `# AI Recommendations
Strategic narrative synthesizing the most important patterns into prioritized direction for a product/design leader (4-5 sentences, max 110 words).

# Quick Wins
Dash-bulleted list of improvements completable in under one day. Exactly 5 items, max 15 words each.

# Strategic Improvements
Dash-bulleted list of larger improvements requiring real design effort. Exactly 4 items, max 15 words each.`,

  `# Top 10 UX Improvements
Rank only evidenced findings from the actual prior analysis, from highest impact to lowest. Output up to 10 numbered entries; if the evidence supports fewer, output fewer. Do not invent problems or contradict prior SEO/indexing observations. Use this shape:
1. Recommendation: <max 18 words>
Expected User Benefit: <max 12 words>
Expected Business Benefit: <max 12 words>
(continue with only evidence-supported recommendations, up to item 10)`,

  `# Final Scorecard
Use the findings and evidence from the preceding audit sections to assign indicative numeric scores. These are AI estimates, not independent measurements. Never treat unverified details as proven failures. The overall score is the equal-weight arithmetic average of the five scored categories, rounded, but must not be reported unless all five categories have evidence-grounded scores. Do not leave placeholders.
Usability: <0-100 integer>
Accessibility: <0-100 integer>
Visual Design: <0-100 integer>
Trust: <0-100 integer>
Conversion: <0-100 integer>
Overall UX Score: <0-100 integer>
Final Verdict: <Measured evidence-aware conclusion in 2-3 sentences, max 60 words. State the most important evidenced next step and what still needs testing. Do not issue a categorical Approve or Do Not Approve based only on an automated audit.>`,
];

// Visual URL audits use fewer, denser batches because every request carries the
// rendered screenshot. This keeps the full report inside the five-minute run
// window and prevents late sections (Top 10 / Scorecard) from being dropped.
const VISUAL_REPORT_BATCHES = [
  `# Executive Summary
2-3 sentence summary of overall UX quality (max 60 words).
Overall UX Score: <0-100 integer>
Overall Assessment: <Excellent|Good|Average|Poor>
Top Strengths:
1. <max 12 words>
2. <max 12 words>
3. <max 12 words>
Top Concerns:
1. <max 12 words>
2. <max 12 words>
3. <max 12 words>

# Usability Analysis
Evaluate only visible Navigation, Discoverability, Learnability, User Control, and Error Prevention. Output exactly 3 evidence-supported issues using the required issue format.

# Visual Design Analysis
Evaluate only visible Layout, Alignment, Spacing, Typography, Color Usage, and Consistency.
Output exactly 3 evidence-supported issues when 3 material issues exist.
If fewer than 3 material visual-design issues are supported, output:
No additional material visual-design issues identified from the available evidence.
Do not invent a third issue.`,
  `# Accessibility Review
Evaluate only visibly assessable Contrast, Readability, Touch Targets, and visible text/image labeling. Do not claim hidden keyboard, ARIA, DOM, or screen-reader behavior. Output exactly 3 evidence-supported issues using the required issue format.

# SEO & Search Visibility Review
A screenshot cannot verify technical SEO. Output 0 issues and one brief verification limitation.

# Trust & Credibility Review
Evaluate visible Professional appearance, Transparency, Security signals, and User confidence. Output exactly 2 evidence-supported issues using the required issue format.`,
  `# Conversion Optimization Review
Evaluate visible Calls to Action, Friction Points, User Motivation, Form Complexity, and Decision Making. Output exactly 2 evidence-supported issues using the required issue format.

# Cognitive Load Assessment
Evaluate visible Information Density, Mental Effort, Decision Fatigue, and Content Clarity. Output exactly 2 evidence-supported issues when material evidence exists.
If the screenshot does not support two material cognitive-load problems, output exactly:
No material cognitive-load issues identified from the available evidence.
Never leave this section empty.

# AI Recommendations
Write 4-5 sentences, max 110 words, synthesizing only the visible evidence.

# Quick Wins
Exactly 5 dash-bulleted improvements, max 15 words each.

# Strategic Improvements
Exactly 4 dash-bulleted improvements, max 15 words each.`,
  `# Top 10 UX Improvements
Rank the most important visible improvements. Output exactly 10 numbered entries:
1. Recommendation: <max 18 words>
Expected User Benefit: <max 12 words>
Expected Business Benefit: <max 12 words>
Continue through 10. Every recommendation must be supported by visible evidence.

# Final Scorecard
Score the captured page from visible evidence only. These scores are indicative AI estimates, not measured accessibility or performance metrics. Do not subtract points for implementation that was never tested. Do not leave placeholders.
Usability: <0-100 integer>
Accessibility: <0-100 integer>
Visual Design: <0-100 integer>
Trust: <0-100 integer>
Conversion: <0-100 integer>
Overall UX Score: <0-100 integer>
Final Verdict: <Measured evidence-aware conclusion in 2-3 sentences, max 60 words. State the most important evidenced next step and what still needs testing. Do not issue a categorical Approve or Do Not Approve based only on an automated audit.>`,
];

function buildFilesBatchPrompt(batchSections) {
  return `You are a Senior UX Design Director with 20 years of experience reviewing digital products across banking, fintech, healthcare, SaaS, ecommerce, and mobile applications.

Perform a professional UX audit of the attached screenshot(s) and/or document(s). Do not merely describe the screen — analyze the experience as a UX expert.

Evaluate using Nielsen's 10 Usability Heuristics, Accessibility Best Practices (WCAG), Conversion Optimization Principles, Cognitive Load Reduction, Visual Hierarchy Principles, User Trust & Credibility Principles, Mobile/Responsive UX Best Practices, and current technical/on-page SEO best practices for URL audits.

For SEO, distinguish what UXNest directly verified in the page HTML from what would require Google Search Console, server logs, backlink data, crawl statistics, or external ranking data. Do not claim rankings, traffic, indexing status, Core Web Vitals, or search performance unless directly measured.

${SHARED_RULES}

VISUAL-ONLY EVIDENCE OVERRIDES:
- SEO & Search Visibility Review: output exactly 0 issues and a brief verification limitation. A screenshot cannot verify H1 markup, meta descriptions, canonical tags, robots directives, Open Graph metadata, structured data, sitemap, or other technical SEO implementation.
- Accessibility Review: discuss only concerns directly visible in the screenshot. Do not claim missing ARIA, keyboard behavior, screen-reader behavior, JavaScript dependency, semantic HTML, or numeric contrast ratios unless the screenshot itself makes the issue unambiguous. If fewer than 3 visible accessibility issues can be supported, output only the supported issues.
- Never treat absence from the screenshot as proof that an element does not exist elsewhere on the page or in the DOM.
- Final Scorecard must reflect screenshot evidence only and must not use unverified technical SEO or accessibility implementation assumptions.

Sections to write:

${batchSections}

Begin now.`;
}

function buildVisualUrlBatchPrompt(url, batchSections) {
  return `You are a Senior UX Design Director with 20 years of experience reviewing digital products.

You are auditing a rendered screenshot captured from the live public page at ${url}. UXNest's text retrieval environment was blocked, so the attached screenshot is the only reliable evidence for this audit.

Analyze ONLY what is visibly present in the screenshot. Do not claim the website is down, inaccessible to users, or broken merely because UXNest's text crawler was blocked. Do not invent hidden pages, DOM structure, source-code issues, keyboard behavior, screen-reader behavior, or contrast measurements you cannot directly verify from the image.

The resulting score is a screenshot-evidence UX assessment of the captured page, not a claim about the entire website beyond what is visible.

Evaluate visible layout, hierarchy, typography, clarity, navigation cues, calls to action, information density, perceived trust, visual consistency, and apparent friction. For Accessibility, discuss only visibly assessable concerns and clearly avoid claims about hidden implementation.

${SHARED_RULES}

Sections to write:

${batchSections}

Begin now.`;
}

const EXPLORATION_PROMPT = (url, navLimit) => `Use your web search/fetch capability to explore ${url} and up to ${navLimit} of its most important main-navigation destinations. SPEED IS THE PRIORITY: open the homepage and at most two additional pages total. Do not retry failed pages. Do not follow secondary links. Stop exploring once you have enough information to describe the core experience.

First, output a line listing every page URL you successfully opened, in this exact format:
PAGES AUDITED: <url1> | <url2> | <url3>

Then output exactly one evidence status line:
EVIDENCE STATUS: <SUFFICIENT or INSUFFICIENT>
EVIDENCE REASON: <brief factual reason>

Mark EVIDENCE STATUS as INSUFFICIENT if you could not successfully open at least one page with meaningful public content. Do not treat search snippets, guesses, DNS results, robots.txt, or an inability to access the site as evidence of the site's UX.

If evidence is sufficient, write a factual SITE OBSERVATION DOSSIER (plain text, max ~450 words) recording only what you directly observed: overall purpose, navigation structure and labels, page hierarchy, key content per page, calls-to-action and their wording/placement, forms and their fields, trust/security signals (or absence), footer contents, and anything notable about content density or clarity. Be telegraphic — dense factual notes, not prose. Do not analyze, score, or recommend. Do not fabricate visual details you cannot verify from fetched content.

If evidence is insufficient, do not invent a dossier and do not analyze the website. Briefly state only what access failed and why, if known.`;

function buildUrlBatchPrompt(url, dossier, batchSections, targetKeywords = []) {
  return `You are a Senior UX Design Director with 20 years of experience reviewing digital products across banking, fintech, healthcare, SaaS, ecommerce, and mobile applications.

You are auditing the website ${url}. Below is a factual observation dossier gathered from the live site's content and structure. Base your audit on it. Because it reflects content/structure rather than pixels, do not fabricate claims about exact colors, spacing, or pixel alignment; where something can't be assessed without a visual screenshot, say so inside that issue's "Why it matters" rather than guessing.

--- SITE OBSERVATION DOSSIER ---
${dossier}
--- END DOSSIER ---

${targetKeywords.length
    ? `TARGET KEYWORDS PROVIDED BY THE USER: ${targetKeywords.join(", ")}
Evaluate keyword alignment only against the retrieved page evidence. Discuss whether each keyword is naturally represented in the title, H1, headings, and visible/content text. Do not recommend keyword stuffing or claim ranking impact.`
    : `No target keywords were provided. Do not invent a target keyword or make a keyword-specific ranking claim. You may identify obvious topic/intent mismatches from the page content, but label them as content-alignment observations.`}

${SHARED_RULES}

Sections to write:

${batchSections}

Begin now for ${url}.`;
}

/* ----------------------------------------------------------------------- */
/* Visual evidence mapping                                                  */
/* ----------------------------------------------------------------------- */

// Visual evidence is intentionally a separate pass: the main audit remains
// grounded in retrieved content, while this pass only maps findings that are
// actually visible in the rendered screenshot. Coordinates are normalized so
// they remain responsive in the report and PDF.
function buildVisualEvidencePrompt(issues) {
  const list = issues.map((issue, i) => `Finding ${i + 1}: [${issue.section}] ${issue.title} — ${issue.why}`).join("\n");
  return `You are mapping UX findings to a screenshot of the audited website.

Only annotate a finding when the screenshot itself visibly supports it. Do not invent locations for hidden pages, source code, accessibility internals, or facts you cannot see.

Return JSON only. Do not use markdown or commentary. Use this exact schema:
[
  {
    "findingIndex": 1,
    "targetX": 0,
    "targetY": 0,
    "targetRadius": 0,
    "target": "the exact visible UI element being marked",
    "explanation": "What is visible at this exact point and why it supports Finding 1, max 28 words",
    "status": "observed",
    "confidence": "high"
  }
]

status must be one of: observed, inferred, unverified, visual-only, blocked, insufficient.
confidence must be one of: high, medium, low.
Use "observed" + "high" only when the exact target and its connection to the finding are directly visible. If the target is uncertain, omit the mapping rather than generating a generic pinpoint. Do not map nonvisual technical claims to screenshots.

Coordinates are percentages of the full screenshot. targetX/targetY identify the center of one exact UI element; targetRadius is a small ring radius as a percentage of screenshot width. Mark the button, label, price, nav item, input, card title, or other exact visible element described by the finding — never the surrounding image, entire card, section, page, or whitespace. Use targetRadius 1.5–3.5 (maximum 4.5). Keep all values between 0 and 100. If the finding has no unambiguous visible target, omit it. Return at most 6 objects, or [] if nothing can be located confidently. Prefer clearly visible, high-impact findings.

FINDINGS:
${list}`;
}

function parseVisualEvidence(raw, issues) {
  const text = String(raw || "").trim();
  if (!text) return [];

  // Claude may wrap JSON in a code fence or add a short sentence around it.
  // Extract the first balanced JSON array instead of relying on a greedy regex.
  const candidates = [];
  const fenced = text.match(/\`\`\`(?:json)?\\s*([\\s\\S]*?)\`\`\`/i);
  if (fenced?.[1]) candidates.push(fenced[1].trim());
  const first = text.indexOf("[");
  const last = text.lastIndexOf("]");
  if (first >= 0 && last > first) candidates.push(text.slice(first, last + 1));

  let data = null;
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (Array.isArray(parsed)) { data = parsed; break; }
    } catch {}
  }
  if (!Array.isArray(data)) return [];

  return data.map((item, index) => {
    const findingIndex = Math.round(Number(item?.findingIndex));
    const issue = issues[findingIndex - 1];
    if (!issue) return null;

    const clamp = (value, fallback) => {
      const n = Number(value);
      return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : fallback;
    };

    const isCoordinate = (value) => value != null && String(value).trim() !== "" && Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= 100;
    const hasPinpoint = isCoordinate(item?.targetX) && isCoordinate(item?.targetY);
    const hasLegacyFocalPoint = isCoordinate(item?.cx) && isCoordinate(item?.cy);
    // A screenshot pinpoint must identify a real, explicit coordinate.
    // Never invent a center point or a fallback rectangle when AI omits it.
    if (!hasPinpoint && !hasLegacyFocalPoint) return null;
    let cx;
    let cy;
    let radius;

    cx = clamp(hasPinpoint ? item.targetX : item.cx, 50);
    cy = clamp(hasPinpoint ? item.targetY : item.cy, 50);
    radius = Math.max(1.5, Math.min(4.5, clamp(hasPinpoint ? item.targetRadius : item.radius, 2.5)));

    const explanation = String(item.explanation || "").trim().slice(0, 220);
    if (!explanation) return null;
    const status = String(item.status || "").trim().toLowerCase();
    const confidence = String(item.confidence || "").trim().toLowerCase();
    // Only directly observed, high-confidence visual targets receive
    // evidence pins. Inferred, unknown and unverified targets stay unpinned.
    if (!["observed", "visual-only"].includes(status) || confidence !== "high") return null;
    const target = String(item.target || "").trim().slice(0, 100);
    if (!target) return null;
    return {
      id: `F-${findingIndex}-${index}`,
      findingIndex,
      issueTitle: issue.title,
      cx, cy, radius,
      target,
      explanation,
      status,
      confidence,
    };
  }).filter(Boolean).slice(0, 6);
}

async function compressScreenshotForVision(dataUrl) {
  if (!dataUrl || typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/")) return dataUrl;
  if (typeof document === "undefined" || typeof Image === "undefined") return dataUrl;
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      try {
        const maxWidth = 1600;
        const maxHeight = 1800;
        const scale = Math.min(1, maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
        const width = Math.max(1, Math.round(image.naturalWidth * scale));
        const height = Math.max(1, Math.round(image.naturalHeight * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(image, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      } catch {
        resolve(dataUrl);
      }
    };
    image.onerror = () => resolve(dataUrl);
    image.src = dataUrl;
  });
}

/* ----------------------------------------------------------------------- */
/* Parsing                                                                  */
/* ----------------------------------------------------------------------- */


/* ----------------------------------------------------------------------- */
/* Storage / lightweight accounts                                          */
/* ----------------------------------------------------------------------- */
/* Hashing: crypto.subtle needs a secure context and isn't guaranteed inside
   every iframe. Fall back to a pure-JS FNV-1a variant so auth never breaks.
   (Fine for a demo gate; a real deployment uses server-side bcrypt/argon2.) */
function fnv1aHex(text) {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 ^= c; h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = (h2 + c) >>> 0; h2 = Math.imul(h2 ^ (h2 >>> 15), 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
}

async function sha256Hex(text) {
  try {
    if (typeof crypto !== "undefined" && crypto.subtle && crypto.subtle.digest) {
      const enc = new TextEncoder().encode(text);
      const digest = await crypto.subtle.digest("SHA-256", enc);
      return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
    }
  } catch {
    /* fall through to JS fallback */
  }
  return fnv1aHex(text);
}

/* Storage layer, in order of preference:
   1. localStorage — persists across sessions on a real domain. This is the
      normal path for the deployed site.
   2. window.storage — the Claude artifact sandbox API, used when the app runs
      inside a preview where localStorage is unavailable.
   3. In-memory Map — last resort so the app still works for one session
      (private browsing with storage blocked, etc.).
   Note: this is still per-browser storage. Accounts do not sync across
   devices, and clearing site data removes them. A real backend is required
   for cross-device accounts. */
const memoryStore = new Map();
let storageDegraded = false;

function localStorageWorks() {
  try {
    const k = "__uxnest_probe__";
    window.localStorage.setItem(k, "1");
    window.localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

const HAS_LOCAL = typeof window !== "undefined" && localStorageWorks();

async function kvGet(key) {
  if (HAS_LOCAL) {
    try {
      return window.localStorage.getItem(key);
    } catch { /* fall through */ }
  }
  if (typeof window !== "undefined" && window.storage) {
    try {
      const res = await window.storage.get(key, true);
      return res ? res.value : null;
    } catch {
      return memoryStore.has(key) ? memoryStore.get(key) : null;
    }
  }
  return memoryStore.has(key) ? memoryStore.get(key) : null;
}

async function kvSet(key, value) {
  memoryStore.set(key, value);
  if (HAS_LOCAL) {
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch {
      storageDegraded = true;
    }
  }
  if (typeof window !== "undefined" && window.storage) {
    try {
      await window.storage.set(key, value, true);
      return true;
    } catch {
      storageDegraded = true;
      return false;
    }
  }
  if (!HAS_LOCAL) storageDegraded = true;
  return HAS_LOCAL && !storageDegraded;
}



/* ---------------------------------------------------------------- */
/* Server API (Postgres via serverless functions)                     */
/* ---------------------------------------------------------------- */
const SESSION_KEY = "uxnest:token";

function getToken() {
  try { return window.localStorage.getItem(SESSION_KEY) || ""; } catch { return ""; }
}
function setToken(t) {
  try { t ? window.localStorage.setItem(SESSION_KEY, t) : window.localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
}

async function apiPost(path, body) {
  const r = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  let data = {};
  try { data = await r.json(); } catch { /* non-JSON response */ }
  if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
  return data;
}

const api = {
  session: (token) => apiPost("/api/account", { action: "session", token }),
  signup: (payload) => apiPost("/api/account", { action: "signup", ...payload }),
  login: (email, password) => apiPost("/api/account", { action: "login", email, password }),
  google: (credential) => apiPost("/api/account", { action: "google", credential }),
  listAudits: () => apiPost("/api/audits", { action: "list", token: getToken() }),
  quota: () => apiPost("/api/audits", { action: "quota", token: getToken() }),
  checkoutAudit: (quantity) => apiPost("/api/payment", { action: "checkout", token: getToken(), quantity }),
  verifyAuditPayment: (checkoutId) => apiPost("/api/payment", { action: "verify", token: getToken(), checkoutId }),
  saveAudit: (audit) => apiPost("/api/audits", { action: "create", token: getToken(), audit }),
  deleteAudit: (id) => apiPost("/api/audits", { action: "delete", token: getToken(), id }),
};



/* ----------------------------------------------------------------------- */
/* Disclaimer modal                                                        */
/* ----------------------------------------------------------------------- */
function DisclaimerModal({ onAccept, onCancel }) {
  const [checked, setChecked] = useState(false);
  return (
    <Modal onClose={onCancel} maxWidth={460}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
        <ShieldAlert size={19} color={C.gold} />
        <h3 style={{ margin: 0, fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 18, color: C.text }}>Before you run this</h3>
      </div>
      <p style={{ fontSize: 13.5, color: C.textDim, lineHeight: 1.6, margin: "0 0 10px 0" }}>
        UXNest's findings are generated by an AI model, not a certified human auditor. They're a strong
        starting point for design discussion — not a substitute for professional accessibility testing,
        legal/compliance review, or licensed UX research. Scores and severities are estimates and can be wrong.
      </p>
      <p style={{ fontSize: 13.5, color: C.textDim, lineHeight: 1.6, margin: "0 0 16px 0" }}>
        Don't upload screenshots containing other people's private or sensitive data unless you have the right
        to do so. See our <strong>Disclaimer</strong> and <strong>Terms</strong> in the footer for full detail.
      </p>
      <label style={{ display: "flex", gap: 9, alignItems: "flex-start", fontSize: 13, color: C.text, marginBottom: 16, cursor: "pointer" }}>
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} style={{ marginTop: 2 }} />
        I understand this is AI-generated analysis and not certified or legal advice.
      </label>
      <div style={{ display: "flex", gap: 10 }}>
        <button onClick={onCancel} style={{ flex: 1, padding: "11px 0", borderRadius: 9, border: `1px solid ${C.border}`, background: "transparent", color: C.muted, fontSize: 13.5, cursor: "pointer" }}>
          Cancel
        </button>
        <button
          disabled={!checked}
          onClick={onAccept}
          style={{ flex: 1, padding: "11px 0", borderRadius: 9, border: "none", background: checked ? C.now : C.surfaceAlt, color: checked ? C.dark : C.muted, borderRadius: 999, fontWeight: 600, fontSize: 13.5, cursor: checked ? "pointer" : "not-allowed" }}
        >
          Agree & continue
        </button>
      </div>
    </Modal>
  );
}

/* ----------------------------------------------------------------------- */
/* Auth modal                                                               */
/* ----------------------------------------------------------------------- */
function GoogleButton({ onCredential, disabled }) {
  const ref = useRef(null);
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;
    const init = () => {
      if (cancelled || !window.google || !ref.current) return;
      try {
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (resp) => onCredential(resp && resp.credential),
        });
        window.google.accounts.id.renderButton(ref.current, {
          theme: "outline", size: "large", width: 320, text: "continue_with",
        });
        setReady(true);
      } catch { /* rendering failed; fall back to email form */ }
    };
    if (window.google) { init(); return () => { cancelled = true; }; }
    const sc = document.createElement("script");
    sc.src = "https://accounts.google.com/gsi/client";
    sc.async = true;
    sc.defer = true;
    sc.onload = init;
    document.head.appendChild(sc);
    return () => { cancelled = true; };
  }, [clientId, onCredential]);

  if (!clientId) return null;
  return (
    <div style={{ marginBottom: 14, opacity: disabled ? 0.6 : 1 }}>
      <div ref={ref} style={{ display: "flex", justifyContent: "center" }} />
      {ready && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "14px 0 0" }}>
          <div style={{ flex: 1, height: 1, background: C.border }} />
          <span style={{ fontSize: 11, color: C.muted }}>or</span>
          <div style={{ flex: 1, height: 1, background: C.border }} />
        </div>
      )}
    </div>
  );
}

/* Decode the display fields from a Google ID token payload. The signature is
   NOT verified here — that requires a server. Until the backend exists, treat
   Google sign-in as convenience, not proof of identity. */
function decodeJwtPayload(token) {
  try {
    const part = token.split(".")[1];
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(decodeURIComponent(escape(json)));
  } catch {
    return null;
  }
}

function AuthModal({ onClose, onAuth, reason, initialMode = "login" }) {
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [company, setCompany] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [step, setStep] = useState("form");       // form | verify
  const [code, setCode] = useState("");
  const [verifyToken, setVerifyToken] = useState("");
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const onGoogle = useCallback(async (credential) => {
    if (!credential) return;
    setLoading(true);
    setError(null);
    try {
      const { account, token } = await api.google(credential);
      setToken(token);
      onAuth({ email: account.email, name: account.name, plan: account.plan, id: account.id, auditsUsed: account.auditsUsed, paidAudits: account.paidAudits || 0 });
    } catch (e) {
      setError(e.message || "Google sign-in failed.");
    } finally {
      setLoading(false);
    }
  }, [onAuth]);

  const sendCode = async (targetEmail, purpose = "signup") => {
    const r = await fetch("/api/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "send", email: targetEmail, purpose }),
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || "Couldn't send the verification email.");
    return body.token;
  };

  const resend = async () => {
    setError(null);
    setLoading(true);
    try {
      const purpose = step === "reset" ? "reset" : "signup";
      const t = await sendCode(email.trim().toLowerCase(), purpose);
      setVerifyToken(t);
      setResendIn(30);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const startReset = async () => {
    setError(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Enter your email address first.");
      return;
    }
    setLoading(true);
    try {
      const t = await sendCode(cleanEmail, "reset");
      setVerifyToken(t);
      setCode("");
      setPassword("");
      setResendIn(30);
      setStep("reset");
    } catch (e) {
      setError(e.message || "Couldn't send the password reset code.");
    } finally {
      setLoading(false);
    }
  };

  const confirmReset = async () => {
    setError(null);
    if (!/^\d{6}$/.test(code.trim())) {
      setError("Enter the 6-digit code from your email.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setLoading(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      const r = await fetch("/api/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "reset", email: cleanEmail, code: code.trim(), token: verifyToken, newPassword: password }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok || !body.reset) throw new Error(body.error || "Password reset failed.");
      const { account, token } = await api.login(cleanEmail, password);
      setToken(token);
      onAuth({ email: account.email, name: account.name, plan: account.plan, id: account.id, auditsUsed: account.auditsUsed, paidAudits: account.paidAudits || 0 });
    } catch (e) {
      setError(e.message || "Password reset failed.");
    } finally {
      setLoading(false);
    }
  };

  /* Second step of signup: confirm the emailed code, then create the account. */
  const confirmCode = async () => {
    setError(null);
    if (!/^\d{6}$/.test(code.trim())) {
      setError("Enter the 6-digit code from your email.");
      return;
    }
    setLoading(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      const r = await fetch("/api/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "verify", email: cleanEmail, code: code.trim(), token: verifyToken }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok || !body.verified) throw new Error(body.error || "Verification failed.");

      const { account, token } = await api.signup({
        email: cleanEmail,
        password,
        name: name.trim(),
        company: company.trim(),
        mobile: mobile.trim(),
        emailVerified: true,
      });
      setToken(token);
      onAuth({ email: account.email, name: account.name, plan: account.plan, id: account.id, auditsUsed: account.auditsUsed, paidAudits: account.paidAudits || 0 });
    } catch (e) {
      setError(e.message || "Verification failed.");
    } finally {
      setLoading(false);
    }
  };

  const submit = async () => {
    setError(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (mode === "signup") {
      if (name.trim().length < 2) { setError("Enter your name."); return; }
      const digits = mobile.replace(/[^0-9]/g, "");
      if (digits.length > 0 && digits.length < 7) { setError("That mobile number looks too short — leave it blank to skip."); return; }
      if (company.trim().length < 2) { setError("Enter your company (or 'Independent')."); return; }
    }
    setLoading(true);
    try {
      if (mode === "signup") {
        // Send a verification code; the account is created only after the
        // code is confirmed, so unverified addresses never become accounts.
        try {
          const t = await sendCode(cleanEmail, "signup");
          setVerifyToken(t);
          setResendIn(30);
          setStep("verify");
        } catch (err) {
          setError(err.message);
        }
        setLoading(false);
        return;
      } else {
        const { account, token } = await api.login(cleanEmail, password);
        setToken(token);
        onAuth({ email: account.email, name: account.name, plan: account.plan, id: account.id, auditsUsed: account.auditsUsed, paidAudits: account.paidAudits || 0 });
      }
    } catch (e) {
      setError(`Couldn't complete that: ${(e && e.message) || "unknown error"}. Please try again.`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal onClose={onClose}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <Lock size={18} color={C.gold} />
        <h3 style={{ margin: 0, fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800, fontSize: 19, color: C.text }}>
          {mode === "login" ? "Log in" : "Create your account"}
        </h3>
      </div>
      {reason && <p style={{ fontSize: 12.5, color: C.muted, margin: "0 0 14px 0" }}>{reason}</p>}
      {!reason && <div style={{ marginBottom: 14 }} />}

      {step === "reset" ? (
        <div>
          <p style={{ fontSize: 13, color: C.textDim, lineHeight: 1.6, margin: "0 0 14px" }}>
            We sent a 6-digit password reset code to <strong style={{ color: C.text }}>{email.trim().toLowerCase()}</strong>. Enter it below and choose a new password.
          </p>
          <input
            inputMode="numeric"
            maxLength={6}
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, ""))}
            style={{ ...inputStyle, textAlign: "center", fontSize: 24, letterSpacing: 8, fontWeight: 700 }}
          />
          <div style={{ position: "relative", marginTop: 10 }}>
            <input
              type={showPassword ? "text" : "password"}
              placeholder="New password (min 6 characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{ ...inputStyle, paddingRight: 46 }}
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              style={{ position: "absolute", right: 9, top: "50%", transform: "translateY(-50%)", width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center", border: "none", background: "transparent", color: C.muted, cursor: "pointer", borderRadius: 7 }}
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
          {error && <div style={{ marginTop: 10, fontSize: 12.5, color: C.critical }}>{error}</div>}
          <button
            onClick={confirmReset}
            disabled={loading}
            style={{ width: "100%", marginTop: 16, padding: "13px 0", borderRadius: 999, border: "none", background: C.now, color: C.dark, fontWeight: 700, fontSize: 14, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
          >
            {loading ? <Loader2 size={15} style={{ animation: "spin 1s linear infinite" }} /> : <Lock size={15} />}
            Reset password
          </button>
          <div style={{ textAlign: "center", marginTop: 14, fontSize: 12.5, color: C.muted }}>
            {resendIn > 0 ? (
              <>Didn't get it? Resend in {resendIn}s</>
            ) : (
              <>Didn't get it? <button onClick={resend} style={linkBtnStyle}>Resend code</button></>
            )}
            <div style={{ marginTop: 6 }}>
              <button onClick={() => { setStep("form"); setError(null); setCode(""); setVerifyToken(""); }} style={linkBtnStyle}>Back to log in</button>
            </div>
          </div>
        </div>
      ) : step === "verify" ? (
        <div>
          <p style={{ fontSize: 13, color: C.textDim, lineHeight: 1.6, margin: "0 0 14px" }}>
            We sent a 6-digit code to <strong style={{ color: C.text }}>{email.trim().toLowerCase()}</strong>. Enter it below to finish creating your account.
          </p>
          <input
            inputMode="numeric"
            maxLength={6}
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, ""))}
            style={{ ...inputStyle, textAlign: "center", fontSize: 24, letterSpacing: 8, fontWeight: 700 }}
          />
          {error && <div style={{ marginTop: 10, fontSize: 12.5, color: C.critical }}>{error}</div>}
          <button
            onClick={confirmCode}
            disabled={loading}
            style={{ width: "100%", marginTop: 16, padding: "13px 0", borderRadius: 999, border: "none", background: C.now, color: C.dark, fontWeight: 700, fontSize: 14, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
          >
            {loading ? <Loader2 size={15} style={{ animation: "spin 1s linear infinite" }} /> : <Check size={15} />}
            Verify & create account
          </button>
          <div style={{ textAlign: "center", marginTop: 14, fontSize: 12.5, color: C.muted }}>
            {resendIn > 0 ? (
              <>Didn't get it? Resend in {resendIn}s</>
            ) : (
              <>Didn't get it? <button onClick={resend} style={linkBtnStyle}>Resend code</button></>
            )}
            <div style={{ marginTop: 6 }}>
              <button onClick={() => { setStep("form"); setError(null); setCode(""); }} style={linkBtnStyle}>Change details</button>
            </div>
          </div>
        </div>
      ) : (
      <>
      <GoogleButton onCredential={onGoogle} disabled={loading} />

      {mode === "signup" && (
        <>
          <input placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} style={inputStyle} />
          <input placeholder="Company" value={company} onChange={(e) => setCompany(e.target.value)} style={{ ...inputStyle, marginTop: 10 }} />
        </>
      )}
      <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} style={{ ...inputStyle, marginTop: mode === "signup" ? 10 : 0 }} />
      {mode === "signup" && (
        <input type="tel" placeholder="Mobile number (optional)" value={mobile} onChange={(e) => setMobile(e.target.value)} style={{ ...inputStyle, marginTop: 10 }} />
      )}
      <div style={{ position: "relative", marginTop: 10 }}>
        <input
          type={showPassword ? "text" : "password"}
          placeholder="Password (min 6 characters)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={{ ...inputStyle, paddingRight: 46 }}
        />
        <button
          type="button"
          onClick={() => setShowPassword((visible) => !visible)}
          aria-label={showPassword ? "Hide password" : "Show password"}
          title={showPassword ? "Hide password" : "Show password"}
          style={{ position: "absolute", right: 9, top: "50%", transform: "translateY(-50%)", width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center", border: "none", background: "transparent", color: C.muted, cursor: "pointer", borderRadius: 7 }}
        >
          {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>

      {error && <div style={{ marginTop: 10, fontSize: 12.5, color: C.critical }}>{error}</div>}

      {mode === "login" && (
        <div style={{ textAlign: "right", marginTop: 7 }}>
          <button onClick={startReset} disabled={loading} style={linkBtnStyle}>Forgot password?</button>
        </div>
      )}

      <button
        onClick={submit}
        disabled={loading}
        style={{
          width: "100%", marginTop: 16, padding: "13px 0", borderRadius: 999, border: "none",
          background: C.now, color: C.dark, fontWeight: 700, fontSize: 14, cursor: "pointer",
          display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
        }}
      >
        {loading ? <Loader2 size={15} style={{ animation: "spin 1s linear infinite" }} /> : mode === "login" ? <LogIn size={15} /> : <UserPlus size={15} />}
        {mode === "login" ? "Log in" : "Create account"}
      </button>

      <div style={{ textAlign: "center", marginTop: 14, fontSize: 12.5, color: C.muted }}>
        {mode === "login" ? (
          <>New here? <button onClick={() => { setMode("signup"); setError(null); }} style={linkBtnStyle}>Create an account</button></>
        ) : (
          <>Already have one? <button onClick={() => { setMode("login"); setError(null); }} style={linkBtnStyle}>Log in</button></>
        )}
      </div>

      </>
      )}

      {mode === "signup" && <p style={{ fontSize: 12, color: C.textDim, lineHeight: 1.6, marginTop: 14 }}>
        By creating an account, you agree to the <a href="/#legal-terms" target="_blank" rel="noopener noreferrer" style={{ color: C.gold, textDecoration: "underline" }}>Terms of Service</a> and acknowledge the <a href="/#legal-privacy" target="_blank" rel="noopener noreferrer" style={{ color: C.gold, textDecoration: "underline" }}>Privacy Policy</a>.
      </p>}
      <p style={{ fontSize: 11, color: C.muted, marginTop: 14, lineHeight: 1.5, borderTop: `1px solid ${C.borderSoft}`, paddingTop: 10 }}>
        Passwords are securely hashed. Password reset codes expire after 10 minutes.
      </p>
    </Modal>
  );
}

const inputStyle = {
  width: "100%", padding: "11px 13px", borderRadius: 9, border: `1px solid ${C.border}`,
  background: C.raised, color: C.text, fontSize: 13.5, fontFamily: "'Inter', sans-serif", outline: "none",
};
const linkBtnStyle = { background: "none", border: "none", color: C.gold, fontWeight: 600, cursor: "pointer", fontSize: 12.5, padding: 0 };

/* ----------------------------------------------------------------------- */
/* Legal pages                                                              */
/* ----------------------------------------------------------------------- */

function LegalContactForm({ pageKey }) {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState("");
  const [sendError, setSendError] = useState("");

  async function sendRequest(event) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setSent("");
    setSendError("");
    try {
      const response = await fetch("/api/support", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          message: message.trim(),
          page: "legal-" + pageKey,
          transcript: [],
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to send your request.");
      setSent(data.ref ? "Your message was sent. Reference: " + data.ref : "Your message was sent.");
      setMessage("");
    } catch (error) {
      setSendError(error.message || "Unable to send your request.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section style={{ marginTop: 28, border: "1px solid #CBE3D9", background: "#F2FAF6", borderRadius: 16, padding: "22px 18px" }} aria-label="Contact UXNest">
      <h3 style={{ color: C.text, fontSize: 17, margin: "0 0 8px", fontWeight: 800 }}>Questions or data requests?</h3>
      <p style={{ color: C.textDim, lineHeight: 1.65, fontSize: 13.5, marginTop: 0 }}>Reach the UXNest team about privacy access or deletion, legal questions, a billing issue or an audit problem. Do not include passwords or payment card numbers. Account-related requests may require verification. You can also email <a href="mailto:support@uxnest.ai?subject=UXNest%20Legal%20or%20Privacy%20Request" style={{ color: "#0B7958", fontWeight: 750, textDecoration: "underline" }}>support@uxnest.ai</a>.</p>
      <form onSubmit={sendRequest} style={{ display: "grid", gap: 12 }}>
        <label style={{ display: "grid", gap: 5, color: C.text, fontSize: 13, fontWeight: 650 }}>
          Your email address
          <input type="email" required autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" style={{ ...inputStyle, fontSize: 14, background: "#fff" }} />
        </label>
        <label style={{ display: "grid", gap: 5, color: C.text, fontSize: 13, fontWeight: 650 }}>
          Your request
          <textarea required minLength={5} maxLength={3000} rows={4} value={message} onChange={event => setMessage(event.target.value)} placeholder="Please describe your question, refund issue or data request..." style={{ ...inputStyle, fontSize: 14, minHeight: 100, resize: "vertical", background: "#fff" }} />
        </label>
        <button type="submit" disabled={sending || message.trim().length < 5} style={{ background: C.now, color: C.dark, border: "none", borderRadius: 12, padding: "12px 18px", fontWeight: 800, cursor: "pointer", opacity: sending ? 0.7 : 1 }}>
          {sending ? "Sending..." : "Send request to UXNest"}
        </button>
        {sent && <p role="status" style={{ color: "#166b4c", fontSize: 13, margin: 0 }}>{sent}</p>}
        {sendError && <p role="alert" style={{ color: "#b42318", fontSize: 13, margin: 0 }}>{sendError}</p>}
      </form>
    </section>
  );
}

function LegalPage({ pageKey, onBack, onOpenLegal }) {
  const page = LEGAL_CONTENT[pageKey];
  if (!page) return null;
  return (
    <article style={{ maxWidth: 700, margin: "0 auto", padding: "8px 4px 60px" }}>
      <button type="button" onClick={onBack} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: C.muted, fontSize: 13, marginBottom: 18, padding: 0, cursor: "pointer" }}>
        <ArrowLeft size={14} /> Back to UXNest
      </button>
      <nav aria-label="Legal policies" style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 20 }}>
        {Object.entries(LEGAL_CONTENT).map(([key, item]) => (
          <button key={key} type="button" onClick={() => onOpenLegal(key)}
            aria-current={key === pageKey ? "page" : undefined}
            style={{ border: "1px solid " + (key === pageKey ? "#46A18B" : "#D1E1DC"), background: key === pageKey ? "#E5F6EF" : "#fff", color: key === pageKey ? "#14664F" : C.textDim, borderRadius: 99, padding: "8px 12px", fontSize: 12, fontWeight: key === pageKey ? 800 : 600, cursor: "pointer" }}>
            {item.title}
          </button>
        ))}
      </nav>
      <header style={{ marginBottom: 20 }}>
        <h1 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: "clamp(25px, 5vw, 33px)", fontWeight: 850, color: C.text, lineHeight: 1.15, margin: "0 0 10px" }}>{page.title}</h1>
        <p style={{ fontSize: 12, fontWeight: 700, color: C.muted, margin: "0 0 12px" }}>Last updated: <time dateTime="2026-10-27">{POLICY_UPDATED}</time></p>
        <p style={{ fontSize: 15, color: C.textDim, lineHeight: 1.65, margin: 0 }}>{page.summary}</p>
      </header>
      <div style={{ background: C.surface, border: "1px solid " + C.borderSoft, borderRadius: 16, padding: "clamp(18px, 4vw, 30px)" }}>
        {page.sections.map((s, index) => (
          <section key={s.heading} style={{ marginTop: index ? 24 : 0 }}>
            <h2 style={{ color: C.text, fontSize: 17, fontWeight: 800, lineHeight: 1.45, margin: "0 0 10px" }}>{s.heading}</h2>
            {s.paragraphs.map((paragraph, i) => (
              <p key={i} style={{ color: C.textDim, fontSize: 13.5, lineHeight: 1.8, margin: "0 0 12px" }}>{paragraph}</p>
            ))}
          </section>
        ))}
      </div>
      <LegalContactForm key={pageKey} pageKey={pageKey} />
    </article>
  );
}

const LANDING_SECTION_IDS = ["features", "analysis-frameworks", "how-it-works", "pricing", "early-access", "coming-soon"];

function Footer({ onOpenLegal, onNavigatePage, onNavigateSection, isLoggedIn }) {
  const routeLinks = [
    { title: "New Audit", key: "audit" },
    { title: "My Audits", key: "myaudits" },
    { title: "UX Toolkit", key: "dashboard" },
    ...(isLoggedIn ? [{ title: "Billing & Purchases", key: "billing" }] : []),
  ];
  const exploreLinks = [
    { title: "Features", key: "features" },
    { title: "Analysis Frameworks", key: "analysis-frameworks" },
    { title: "How It Works", key: "how-it-works" },
    { title: "Pricing", key: "pricing" },
    { title: "Early Access", key: "early-access" },
    { title: "Future Tools (Coming Soon)", key: "coming-soon" },
  ];
  const legalLinks = ["terms", "privacy", "refunds", "disclaimer"];
  const follow = (event, action) => {
    if (event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    action();
  };

  return (
    <footer className="uxn-footer" aria-label="UXNest footer">
      <div className="uxn-footer__container">
        <div className="uxn-footer__layout">
          <div className="uxn-footer__brand">
            <a
              className="uxn-footer__logo"
              href="/"
              aria-label="UXNest — home"
              onClick={(event) => follow(event, () => onNavigatePage("landing"))}
            >
              <BrandLogo size={52} />
            </a>
            <p className="uxn-footer__tagline">AI-Powered UX Intelligence</p>
            <p className="uxn-footer__description">
              Insightful audits and practical recommendations for better digital experiences.
              Start with a website URL or your own design screenshots.
            </p>
            <a className="uxn-footer__email" href="mailto:support@uxnest.ai?subject=UXNest%20Inquiry">
              <Mail size={16} aria-hidden="true" /> support@uxnest.ai
            </a>
          </div>

          <nav aria-label="Product" className="uxn-footer__column">
            <h2>Product</h2>
            <ul>
              {routeLinks.map((link) => (
                <li key={link.key}>
                  <a href={`/#${link.key}`}
                    onClick={(event) => follow(event, () => onNavigatePage(link.key))}>
                    {link.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Explore" className="uxn-footer__column">
            <h2>Explore</h2>
            <ul>
              {exploreLinks.map((link) => (
                <li key={link.key}>
                  <a href={`/#${link.key}`}
                    onClick={(event) => follow(event, () => onNavigateSection(link.key))}>
                    {link.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Support" className="uxn-footer__column">
            <h2>Support</h2>
            <ul>
              <li><a href="/#help" onClick={(event) => follow(event, () => onNavigatePage("help"))}>Help &amp; Support</a></li>
              <li><a href="/#early-access" onClick={(event) => follow(event, () => onNavigateSection("early-access"))}>Share Feedback</a></li>
              <li><a href="mailto:support@uxnest.ai?subject=UXNest%20Support">Email Us</a></li>
            </ul>
          </nav>

          <nav aria-label="Legal" className="uxn-footer__column">
            <h2>Legal</h2>
            <ul>
              {legalLinks.map((key) => (
                <li key={key}>
                  <a href={`/#legal-${key}`}
                    onClick={(event) => follow(event, () => onOpenLegal(key))}>
                    {LEGAL_CONTENT[key].title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="uxn-footer__bottom">
          <span>© {new Date().getFullYear()} UXNest. All rights reserved.</span>
          <span>AI-generated guidance is not a certified accessibility or compliance audit.</span>
          <a href="/" onClick={(event) => follow(event, () => onNavigatePage("landing"))}>Back to home <ArrowRight size={13} aria-hidden="true" /></a>
        </div>
      </div>
    </footer>
  );
}

/* ----------------------------------------------------------------------- */
/* Upload / URL screens                                                    */
/* ----------------------------------------------------------------------- */
function ModeTabs({ mode, setMode }) {
  const choices = [
    { key: "url", label: "Website URL", description: "Audit a live website", icon: Globe },
    { key: "files", label: "Screenshots & PDF", description: "Review uploaded screens", icon: ImageIcon },
  ];
  return (
    <div role="tablist" aria-label="Choose an audit source" className="audit-source-options">
      {choices.map((choice) => {
        const Icon = choice.icon;
        const active = mode === choice.key;
        return (
          <button
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls="audit-source-panel"
            id={`audit-tab-${choice.key}`}
            key={choice.key}
            onClick={() => setMode(choice.key)}
            className={`audit-source-option${active ? " is-active" : ""}`}
          >
            <span className="audit-source-option__icon"><Icon size={19} strokeWidth={2.2} /></span>
            <span className="audit-source-option__copy">
              <span className="audit-source-option__title">{choice.label}</span>
              <span className="audit-source-option__description">{choice.description}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function UploadScreen({ images, onAddFiles, onRemove, onRun, dragOver, setDragOver, error, screenLimit }) {
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 13 }}>
        <span style={{ display: "grid", placeItems: "center", width: 36, height: 36, borderRadius: 10, background: "#DDF6E9", color: "#08795B" }}><ImageIcon size={19} /></span>
        <div>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: "#0C3A30" }}>Upload your screenshots</h2>
          <p style={{ margin: "3px 0 0", fontSize: 12.5, color: "#55786D" }}>Screens, mockups, wireframes or a PDF</p>
        </div>
      </div>
      <label
        htmlFor="uxnest-file-input"
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); onAddFiles(e.dataTransfer.files); }}
        style={{
          display: "block", position: "relative", border: `2px dashed ${dragOver ? "#059669" : "#8CD7B5"}`,
          background: dragOver ? "#E0F9EA" : "#F5FCF8", borderRadius: 14,
          padding: images.length ? 18 : 30, textAlign: "center", cursor: "pointer", transition: "all 160ms ease",
        }}
      >
        <input
          id="uxnest-file-input"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml,application/pdf,.svg"
          multiple
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, cursor: "pointer", zIndex: 1 }}
          onChange={(e) => { onAddFiles(e.target.files); e.target.value = ""; }}
        />
        {images.length === 0 ? (
          <>
            <Upload size={29} color="#0E8A64" strokeWidth={2} style={{ marginBottom: 10 }} />
            <div style={{ color: C.text, fontSize: 15, fontWeight: 750, marginBottom: 6 }}>Tap to upload or drag files here</div>
            <div style={{ color: C.muted, fontSize: 12.5 }}>
              PNG, JPG, WEBP, SVG or PDF · up to {screenLimit} files
            </div>
          </>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(82px, 1fr))", gap: 10 }}>
            {images.map((img) => (
              <div key={img.id} style={{ position: "relative", borderRadius: 8, overflow: "hidden", border: `1px solid ${C.border}`, aspectRatio: "3/4", background: C.surfaceAlt }}>
                {img.kind === "pdf" ? (
                  <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, padding: 4 }}>
                    <FileType2 size={20} color={C.gold} />
                    <span style={{ fontSize: 9, color: C.muted, textAlign: "center", wordBreak: "break-all", lineHeight: 1.2 }}>{img.name}</span>
                  </div>
                ) : (
                  <div style={{ width: "100%", height: "100%", position: "relative", background: "#fff" }}>
                    <img src={img.dataUrl} alt={img.name} role="img" style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
                    {img.kind === "svg" && (
                      <span style={{ position: "absolute", left: 5, bottom: 5, fontFamily: "'IBM Plex Mono', monospace", fontSize: 8, color: C.gold, background: C.goldSoft, borderRadius: 4, padding: "2px 5px" }}>SVG</span>
                    )}
                  </div>
                )}
                <button
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); onRemove(img.id); }}
                  style={{ position: "absolute", top: 4, right: 4, width: 20, height: 20, borderRadius: "50%", background: "rgba(44,32,19,0.75)", border: `1px solid ${C.border}`, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", zIndex: 5 }}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
            {images.length < screenLimit && (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", border: `1px dashed ${C.border}`, borderRadius: 8, aspectRatio: "3/4", color: C.muted }}>
                <ImageIcon size={16} />
                <span style={{ fontSize: 10.5, marginTop: 4 }}>Add more</span>
              </div>
            )}
          </div>
        )}
      </label>

      <div style={{ fontSize: 11.5, color: C.muted, textAlign: "right", marginTop: 6 }}>
        {images.length}/{screenLimit} used
      </div>

      {error && (
        <div style={{ marginTop: 10, padding: "10px 14px", background: C.criticalSoft, border: `1px solid ${C.critical}55`, borderRadius: 8, color: C.critical, fontSize: 13 }}>
          {error}
        </div>
      )}

      <button
        disabled={images.length === 0}
        onClick={onRun}
        style={{
          width: "100%", marginTop: 14, padding: "14px 0", borderRadius: 10, border: "none",
          background: images.length ? "linear-gradient(120deg, #0F9368, #12B981)" : "#E0EBE5", color: images.length ? "#FFFFFF" : "#5B7770",
          fontFamily: "'Inter', sans-serif", fontWeight: 800, fontSize: 15, cursor: images.length ? "pointer" : "not-allowed",
          display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
        }}
      >
        <Sparkles size={17} strokeWidth={2.2} /> Audit uploaded screens
      </button>
    </div>
  );
}

function UrlScreen({ url, setUrl, targetKeywords, setTargetKeywords, onRun, error, navLimit }) {
  return (
    <section aria-label="Website URL audit">
      <div className="audit-url-hero">
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 13 }}>
          <span style={{ width: 38, height: 38, borderRadius: 12, background: "#D3F7E2", color: "#067B54", display: "grid", placeItems: "center" }}>
            <Globe size={22} strokeWidth={2.1} />
          </span>
          <div>
            <h2 style={{ fontSize: 19, lineHeight: 1.2, fontWeight: 850, color: "#103F32", margin: 0 }}>Enter your website URL</h2>
            <p style={{ fontSize: 12.5, color: "#577B6E", margin: "4px 0 0" }}>Your audit starts here</p>
          </div>
        </div>
        <label htmlFor="uxnest-website-url" style={{ display: "block", fontSize: 12.5, fontWeight: 750, color: "#285847", marginBottom: 7 }}>Website address</label>
        <input
          id="uxnest-website-url"
          className="audit-url-input"
          type="url"
          inputMode="url"
          autoComplete="url"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="https://example.com"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && url.trim()) { e.preventDefault(); onRun(); } }}
        />
        {error && <div role="alert" style={{ marginTop: 12, color: C.critical, background: "#FFF4F2", borderRadius: 9, padding: "10px 12px", fontSize: 13 }}>{error}</div>}
        <button type="button" disabled={!url.trim()} onClick={onRun} className="audit-primary-action">
          <Sparkles size={19} strokeWidth={2.2} /> Analyze this website <ArrowRight size={18} />
        </button>
        <p style={{ fontSize: 11.5, color: "#537369", lineHeight: 1.55, margin: "12px 0 0" }}>
          Reviews public website content, structure and up to {navLimit} navigation pages. For visual-only designs, choose Screenshots & PDF.
        </p>
      </div>
      <details className="audit-extra-options">
        <summary>Optional SEO keywords <span style={{ marginLeft: "auto", color: "#577B6E", fontWeight: 500 }}>Advanced</span> <ChevronDown size={15} /></summary>
        <div style={{ paddingTop: 12 }}>
          <label htmlFor="uxnest-seo-keywords" style={{ display: "block", fontSize: 12, fontWeight: 700, color: C.textDim, marginBottom: 7 }}>Target SEO keywords</label>
          <input
            id="uxnest-seo-keywords"
            type="text"
            placeholder="e.g. AI UX audit, UX audit tool"
            value={targetKeywords}
            onChange={(e) => setTargetKeywords(e.target.value)}
            maxLength={240}
            style={inputStyle}
          />
          <p style={{ fontSize: 11.5, color: C.muted, lineHeight: 1.5, margin: "8px 0 0" }}>
            Up to 8 comma-separated keywords for title, headings and content alignment.
          </p>
        </div>
      </details>
    </section>
  );
}

function formatElapsed(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

const AUDIT_STEPS = [
  { icon: Eye, label: "Reading the screens", sub: "Ingesting layout, copy & structure" },
  { icon: NavIcon, label: "Usability heuristics", sub: "Nielsen's 10, navigation & error prevention" },
  { icon: Palette, label: "Visual design pass", sub: "Hierarchy, spacing, typography, color" },
  { icon: A11yIcon, label: "Accessibility check", sub: "Contrast, touch targets, WCAG" },
  { icon: ShieldCheck, label: "Trust & credibility", sub: "Security signals, transparency" },
  { icon: TrendingUp, label: "Conversion & cognition", sub: "CTAs, friction, mental load" },
  { icon: Trophy, label: "Ranking priorities", sub: "Top 10, quick wins, strategy" },
  { icon: FileText, label: "Final scorecard", sub: "Scores, verdict, sign-off" },
];

function StepRow({ step, state, index }) {
  const Icon = step.icon;
  const isDone = state === "done";
  const isActive = state === "active";
  return (
    <div
      className="step-enter"
      style={{
        display: "flex", alignItems: "center", gap: 12, padding: "9px 12px",
        borderRadius: 10, marginBottom: 4, animationDelay: `${index * 70}ms`,
        background: isActive ? C.goldSoft : "transparent",
        border: `1px solid ${isActive ? `${C.gold}44` : "transparent"}`,
        transition: "background 300ms ease, border 300ms ease",
      }}
    >
      <div
        style={{
          width: 30, height: 30, borderRadius: "50%", flexShrink: 0,
          display: "flex", alignItems: "center", justifyContent: "center",
          background: isDone ? C.low : isActive ? C.gold : C.surfaceAlt,
          border: `1px solid ${isDone ? C.low : isActive ? C.gold : C.border}`,
          transition: "background 300ms ease",
          position: "relative",
        }}
      >
        {isDone ? (
          <span className="tick-pop" style={{ display: "flex" }}><Check size={15} color="#FBF6EC" strokeWidth={3} /></span>
        ) : (
          <Icon
            size={14}
            color={isActive ? "#FBF1EC" : C.muted}
            style={isActive ? { animation: "iconBob 1.1s ease-in-out infinite" } : undefined}
          />
        )}
        {isActive && (
          <span style={{ position: "absolute", inset: -4, borderRadius: "50%", border: `1.5px solid ${C.gold}55`, animation: "pulseRing 1.6s ease-out infinite" }} />
        )}
      </div>
      <div style={{ textAlign: "left", minWidth: 0, flex: 1 }}>
        <div
          className={isActive ? "shimmer-text" : undefined}
          style={{
            fontSize: 13.5, fontWeight: 600,
            color: isDone ? C.textDim : isActive ? C.text : C.muted,
            textDecorationLine: "none",
          }}
        >
          {step.label}
        </div>
        <div style={{ fontSize: 11, color: isActive ? C.textDim : `${C.muted}AA`, lineHeight: 1.35 }}>
          {step.sub}
        </div>
      </div>
      {isDone && <span className="tick-pop" style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, color: C.low }}>DONE</span>}
      {isActive && (
        <div style={{ display: "flex", gap: 3 }}>
          {[0, 1, 2].map((i) => (
            <span key={i} style={{ width: 4, height: 4, borderRadius: "50%", background: C.gold, animation: `dotPulse 1.2s ease-in-out ${i * 0.18}s infinite` }} />
          ))}
        </div>
      )}
    </div>
  );
}

/* Decorative UXNest bird and nest, shown while generating a report. */
function AuditBirdAnimation() {
  return (
    <div className="uxn-bird-loading-scene" aria-hidden="true">
      <svg viewBox="0 0 340 180" xmlns="http://www.w3.org/2000/svg" focusable="false">
        <defs>
          <linearGradient id="uxnest-feather-gradient" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#28C898"/>
            <stop offset="100%" stopColor="#087D65"/>
          </linearGradient>
          <linearGradient id="uxnest-nest-gradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#D7A578"/>
            <stop offset="100%" stopColor="#996946"/>
          </linearGradient>
        </defs>
        <g fill="#51C995">
          <circle className="bird-sparkle" cx="73" cy="61" r="3.6"/>
          <circle className="bird-sparkle two" cx="273" cy="65" r="3.2"/>
          <circle className="bird-sparkle three" cx="89" cy="110" r="2.7"/>
        </g>
        <path d="M270 105v12m-6-6h12M79 81v10m-5-5h10" stroke="#A2DEC0" strokeWidth="2" strokeLinecap="round" opacity=".85"/>
        <ellipse cx="170" cy="154" rx="83" ry="8" fill="#178361" opacity=".08"/>
        <g>
          <path d="M114 146q-10-25-28-23 6 20 28 23" fill="#68C591"/>
          <path d="M112 142q-23-15-30-3 14 11 30 3" fill="#2BAB72"/>
          <path d="M226 146q10-25 28-23-6 20-28 23" fill="#68C591"/>
          <path d="M228 142q23-15 30-3-14 11-30 3" fill="#2BAB72"/>
        </g>
        <g className="bird-nest">
          <path d="M108 129Q170 158 232 129Q224 157 170 162Q116 157 108 129Z" fill="url(#uxnest-nest-gradient)"/>
          <path d="M108 130Q169 149 232 129" stroke="#885C3E" strokeWidth="6" strokeLinecap="round" fill="none"/>
          <path d="M115 137Q170 159 224 138M130 146Q170 157 210 145M140 153Q170 141 204 153" stroke="#EAC098" strokeWidth="3" strokeLinecap="round" opacity=".82" fill="none"/>
        </g>
        <g className="bird-body">
          <path d="M143 104q-31 0-42-18 21 5 36 2-10-15-13-24 26 15 34 35Z" fill="#0C8D76"/>
          <g className="bird-back-wing">
            <path d="M150 99q-25-24-27-56 30 11 45 50Z" fill="#65D8A7"/>
            <path d="M152 96q-15-23-19-39" stroke="#1C9B78" strokeWidth="2" fill="none"/>
          </g>
          <path d="M130 97q3-21 29-20 26 3 22 27-3 22-22 22-20-1-26-14-4-9-3-15Z" fill="url(#uxnest-feather-gradient)"/>
          <path d="M154 117q14 2 20-11 4 13-8 19-10 3-16-5Z" fill="#A8F0C4" opacity=".9"/>
          <circle cx="173" cy="80" r="20" fill="url(#uxnest-feather-gradient)"/>
          <circle cx="184" cy="77" r="2.6" fill="#063C38"/>
          <circle cx="185" cy="76.2" r=".85" fill="white"/>
          <path d="M191 82l18 5-18 6q6-7 0-11Z" fill="#E5AA60"/>
          <g className="bird-wing">
            <path d="M149 91q-25-24-15-58 27 17 35 56 0 16-16 15Z" fill="#16A779"/>
            <path d="M153 92q-9-25-13-41m18 42q-6-23-11-31" stroke="#95E7B9" strokeWidth="2.5" strokeLinecap="round" opacity=".9" fill="none"/>
          </g>
          <path d="M155 123l-2 8m13-7 2 7" stroke="#AC7950" strokeWidth="2.5" strokeLinecap="round"/>
        </g>
      </svg>
    </div>
  );
}

function LoadingScreen({ thumbs, progress, onCancel }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const tInterval = setInterval(() => setElapsed((t) => t + 1), 1000);
    return () => clearInterval(tInterval);
  }, []);

  // Animate the estimated percentage one point at a time, but keep
  // completed steps tied to confirmed backend batch progress.
  const realFrac = progress.total ? Math.max(0, Math.min(1, (progress.done || 0) / progress.total)) : 0;
  const nextBoundary = progress.total ? Math.min(0.98, ((progress.done || 0) + 1) / progress.total - 0.01) : 0.12;
  const target = Math.min(98, Math.max(Math.round(realFrac * 100), Math.min(Math.floor(nextBoundary * 100), Math.floor(realFrac * 100) + Math.floor(elapsed / 3))));
  const [pct, setPct] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setPct((previous) => previous < target ? previous + 1 : previous), 350);
    return () => clearInterval(timer);
  }, [target]);
  const activeIndex = Math.min(Math.floor(realFrac * AUDIT_STEPS.length), AUDIT_STEPS.length - 1);

  return (
    <div className="uxn-report-loading" role="region" aria-label="Audit in progress">
      <AuditBirdAnimation />
      <div className="uxn-report-loading__intro">
        <div className="uxn-report-loading__eyebrow">THE NEST IS AT WORK</div>
        <h2>Your insights are taking flight</h2>
        <p>Our little bird is gathering the details for your UX report.</p>
      </div>
      {thumbs.length > 0 && (
        <div style={{ position: "relative", display: "flex", justifyContent: "center", gap: 8, marginBottom: 20, overflow: "hidden", padding: "2px 0" }}>
          {thumbs.slice(0, 5).map((img) => (
            <div key={img.id} style={{ position: "relative", width: 40, height: 52, borderRadius: 6, overflow: "hidden", border: `1px solid ${C.border}`, opacity: 0.9, background: C.surfaceAlt, display: "flex", alignItems: "center", justifyContent: "center" }}>
              {img.kind === "pdf" ? <FileType2 size={15} color={C.gold} /> : <img src={img.dataUrl} alt="" role="img" style={{ width: "100%", height: "100%", objectFit: "contain" }} />}
              <div className="scan-sweep" style={{ position: "absolute", top: 0, left: "-60%", width: "60%", height: "100%", background: `linear-gradient(90deg, transparent, ${C.gold}55, transparent)` }} />
            </div>
          ))}
        </div>
      )}

      {/* Progress bar with moving stripes */}
      <div style={{ marginBottom: 6 }}>
        <div style={{ height: 8, background: C.surfaceAlt, borderRadius: 99, overflow: "hidden", border: `1px solid ${C.borderSoft}` }}>
          <div
            style={{
              height: "100%", width: `${pct}%`, borderRadius: 99,
              background: "linear-gradient(90deg, #07865E, #20C18B)",
              boxShadow: "0 0 12px rgba(14,157,110,.25)",
              transition: "width 800ms cubic-bezier(.2,.8,.2,1)",
            }}
          />
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16 }}>
        <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, color: C.muted }}>{formatElapsed(elapsed)}</span>
        <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, fontWeight: 750, color: "#0C8A63" }}>{pct}%</span>
      </div>

      {/* Step checklist */}
      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 14, padding: "12px 8px", textAlign: "left", marginBottom: 10 }}>
        {AUDIT_STEPS.map((step, i) => (
          <StepRow
            key={step.label}
            step={step}
            index={i}
            state={i < activeIndex ? "done" : i === activeIndex ? "active" : "pending"}
          />
        ))}
      </div>

      {progress.status && (
        <div role="status" aria-live="polite" style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11.5, color: "#0E8464", marginBottom: 6 }}>
          {progress.status}
        </div>
      )}
      <div style={{ fontSize: 11.5, color: C.muted, marginBottom: 14 }}>
        Usually 1–3 minutes · stops automatically at 5
      </div>

      <button
        onClick={onCancel}
        style={{ background: "transparent", border: `1px solid ${C.border}`, color: C.muted, fontSize: 12.5, borderRadius: 8, padding: "8px 16px", cursor: "pointer" }}
      >
        Cancel audit
      </button>
    </div>
  );
}

/* ----------------------------------------------------------------------- */
/* Report screen                                                           */
/* ----------------------------------------------------------------------- */
const TABS = [
  { key: "summary", label: "Summary", icon: Gauge },
  { key: "usability", label: "Usability", icon: NavIcon },
  { key: "visual", label: "Visual", icon: Palette },
  { key: "accessibility", label: "A11y", icon: A11yIcon },
  { key: "seo", label: "SEO", icon: Search },
  { key: "trust", label: "Trust", icon: ShieldCheck },
  { key: "conversion", label: "Conversion", icon: TrendingUp },
  { key: "cognitive", label: "Cog. Load", icon: Brain },
  { key: "ai", label: "AI Recommendations", icon: Lightbulb },
  { key: "top10", label: "Top 10", icon: Trophy },
  { key: "wins", label: "Quick Wins", icon: Zap },
  { key: "strategic", label: "Strategic", icon: Rocket },
  { key: "scorecard", label: "Scorecard", icon: FileText },
];

function AssessmentChip({ assessment }) {
  const map = { Excellent: C.low, Good: C.medium, Average: C.high, Poor: C.critical };
  const color = map[assessment] || C.muted;
  return (
    <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 12, letterSpacing: 0.5, color, border: `1px solid ${color}55`, background: `${color}1A`, borderRadius: 99, padding: "4px 12px" }}>
      {assessment ? assessment.toUpperCase() : "UNRATED"}
    </span>
  );
}


function VisualEvidencePanel({ screenshot, evidence = [] }) {
  if (!screenshot) return null;
  return (
    <div style={{ borderTop: "1px solid " + C.borderSoft, paddingTop: 14, marginBottom: 14 }}>
      <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800, fontSize: 14, color: C.text, marginBottom: 5 }}>Visual Evidence</div>
      <div style={{ fontSize: 12, color: C.muted, lineHeight: 1.45, marginBottom: 12 }}>
        {evidence.length
          ? "Highlighted areas are mapped only where the finding is visible in the rendered page."
          : "Rendered screenshot captured successfully. Pin targets are added only when the AI can identify an exact visible element confidently."}
      </div>
      <div style={{ position: "relative", borderRadius: 12, overflow: "hidden", border: "1px solid " + C.border, background: C.surfaceAlt }}>
        <img src={screenshot} alt="Rendered website evidence" style={{ display: "block", width: "100%", height: "auto" }} />
        {evidence.map((item, index) => {
          const r = item.radius ?? Math.max(1.5, Math.min(3.5, Math.min(item.w || 12, item.h || 8) / 4));
          const cx = item.cx ?? ((item.x || 0) + (item.w || 0) / 2);
          const cy = item.cy ?? ((item.y || 0) + (item.h || 0) / 2);
          return (
            <div key={item.id} style={{ position: "absolute", left: cx + "%", top: cy + "%", width: (r * 2) + "%", minWidth: 14, maxWidth: 34, aspectRatio: "1 / 1", transform: "translate(-50%, -50%)", border: "2px solid " + C.critical, borderRadius: "50%", boxShadow: "0 0 0 1px rgba(255,255,255,0.9), 0 2px 8px rgba(128,36,25,0.2)", pointerEvents: "none" }}>
              <span style={{ position: "absolute", top: 0, left: 0, transform: "translate(-30%, -30%)", width: 24, height: 24, borderRadius: "50%", background: C.critical, color: "#fff", border: "2px solid #fff", fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 1px 4px rgba(0,0,0,0.2)" }}>{index + 1}</span>
            </div>
          );
        })}
      </div>
      {evidence.length === 0 ? (
        <div style={{ marginTop: 12, padding: "10px 11px", borderRadius: 10, background: C.surfaceAlt, border: "1px solid " + C.borderSoft, color: C.muted, fontSize: 12 }}>
          No confident pinpoint was returned for the visible findings on this capture. The screenshot remains available as the primary visual evidence.
        </div>
      ) : (
      <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
        {evidence.map((item, index) => (
          <div key={item.id + "-note"} style={{ display: "flex", gap: 9, alignItems: "flex-start", padding: "10px 11px", borderRadius: 10, background: C.surfaceAlt, border: "1px solid " + C.borderSoft }}>
            <span style={{ flexShrink: 0, width: 22, height: 22, borderRadius: "50%", background: C.critical, color: "#fff", fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>{index + 1}</span>
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: C.text, marginBottom: 2 }}>{item.issueTitle}</div>
              <div style={{ fontSize: 12, color: C.textDim, lineHeight: 1.45 }}>{item.explanation}</div>
            </div>
          </div>
        ))}
      </div>
      )}
    </div>
  );
}

function ReportScreen({ report, images, source, auditedPages = [], auditScreenshot = null, visualEvidence = [], onReset, isLoggedIn, onRequireLogin, onDownload, mailtoHref }) {
  const [tab, setTab] = useState("summary");
  const { summary, usability, visual, accessibility, seo = { intro: "", issues: [] }, trust, conversion, cognitive, aiRecommendations, top10, quickWins, strategic, scorecard } = report;

  return (
    <div>
      {/* Report overview header — dark title band + score panel */}
      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, overflow: "hidden", marginBottom: 16, boxShadow: "0 6px 20px rgba(18,48,43,0.06)" }}>
        <div style={{ height: 6, background: C.gold }} />
        <div style={{ padding: "18px 18px 20px" }}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 16 }}>
            <div style={{ display: "flex", gap: 12, alignItems: "flex-start", minWidth: 0 }}>
              <div style={{ width: 42, height: 42, borderRadius: "50%", background: C.dark, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <FileText size={20} color="#FFFFFF" />
              </div>
              <div style={{ minWidth: 0 }}>
                <h2 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800, fontSize: 22, color: C.text, margin: "0 0 3px 0", letterSpacing: -0.5 }}>Report Overview</h2>
                <div style={{ fontSize: 12, color: C.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {source.mode === "url" && source.url ? source.url.replace(/^https?:\/\//, "") : `${images.length} screen${images.length === 1 ? "" : "s"} reviewed`}
                  {"  ·  "}{new Date().toLocaleDateString()}
                </div>
              </div>
            </div>
            <button onClick={onReset} style={{ display: "flex", alignItems: "center", gap: 5, background: "transparent", border: `1px solid ${C.border}`, color: C.muted, fontSize: 12, borderRadius: 999, padding: "7px 12px", cursor: "pointer", flexShrink: 0 }}>
              <RefreshCw size={12} /> New audit
            </button>
          </div>

          {/* Score panel */}
          <div style={{ background: C.goldSoft, borderRadius: 14, padding: "18px 18px 16px", marginBottom: 16, textAlign: "center" }}>
            <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 700, fontSize: 13, color: C.gold, letterSpacing: 1, textTransform: "uppercase", marginBottom: 4 }}>Overall Score</div>
            <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800, fontSize: 62, color: C.dark, lineHeight: 1 }}>{summary.score ?? "—"}</div>
            <div style={{ fontSize: 12.5, color: C.textDim, marginBottom: 12 }}>Out of 100</div>
            <div style={{ height: 9, background: "rgba(255,255,255,0.7)", borderRadius: 99, overflow: "hidden", marginBottom: 10 }}>
              <div style={{ height: "100%", width: `${summary.score ?? 0}%`, background: C.gold, borderRadius: 99, transition: "width 900ms cubic-bezier(.2,.8,.2,1)" }} />
            </div>
            <AssessmentChip assessment={summary.assessment} />
          </div>

          {/* Score breakdown */}
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800, fontSize: 14, color: C.text, marginBottom: 10 }}>Score Breakdown</div>
            {[["Usability", scorecard.usability, NavIcon], ["Accessibility", scorecard.accessibility, A11yIcon], ["Visual Design", scorecard.visual, Palette], ["Trust", scorecard.trust, ShieldCheck], ["Conversion", scorecard.conversion, TrendingUp]].map(([label, v, Icon]) => (
              <div key={label} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 9 }}>
                <div style={{ width: 26, height: 26, borderRadius: "50%", background: C.dark, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <Icon size={13} color="#FFFFFF" />
                </div>
                <span style={{ fontSize: 12.5, color: C.textDim, width: 92, flexShrink: 0 }}>{label}</span>
                <div style={{ flex: 1, height: 7, background: C.surfaceAlt, borderRadius: 99, overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${v ?? 0}%`, background: C.gold, borderRadius: 99 }} />
                </div>
                <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 700, fontSize: v == null ? 10 : 13, color: v == null ? C.muted : C.text, width: 34, textAlign: "right", flexShrink: 0 }}>{v == null ? "N/A" : v}</span>
              </div>
            ))}
          </div>

          {/* Source thumbnails */}
          {source.mode === "files" && images.length > 0 && (
            <div style={{ display: "flex", gap: 6, marginBottom: 14, overflowX: "auto" }}>
              {images.map((img) => (
                <div key={img.id} style={{ width: 40, height: 52, borderRadius: 6, overflow: "hidden", border: `1px solid ${C.border}`, flexShrink: 0, background: C.surfaceAlt, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {img.kind === "pdf" ? <FileType2 size={14} color={C.gold} /> : <img src={img.dataUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
                </div>
              ))}
            </div>
          )}

          {auditedPages.length > 0 && (
            <div style={{ borderTop: `1px solid ${C.borderSoft}`, paddingTop: 14, marginBottom: 14 }}>
              <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800, fontSize: 14, color: C.text, marginBottom: 8 }}>Pages Audited ({auditedPages.length})</div>
              {auditedPages.map((u) => (
                <a key={u} href={u} target="_blank" rel="noopener noreferrer" style={{ display: "block", fontSize: 12.5, color: C.gold, marginBottom: 5, wordBreak: "break-all", textDecoration: "none" }}>
                  {u.replace(/^https?:\/\//, "")}
                </a>
              ))}
            </div>
          )}

          <VisualEvidencePanel screenshot={auditScreenshot} evidence={visualEvidence} />

          {summary.intro && (
            <div style={{ borderTop: `1px solid ${C.borderSoft}`, paddingTop: 14, marginBottom: 14 }}>
              <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800, fontSize: 14, color: C.text, marginBottom: 6 }}>Executive Summary</div>
              <p style={{ color: C.textDim, fontSize: 13.5, lineHeight: 1.6, margin: 0 }}>{summary.intro}</p>
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, borderTop: `1px solid ${C.borderSoft}`, paddingTop: 14 }}>
            <div>
              <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800, fontSize: 12.5, color: C.low, marginBottom: 8 }}>Key Strengths</div>
              {summary.strengths.length ? summary.strengths.map((t, i) => (
                <div key={i} style={{ display: "flex", gap: 7, marginBottom: 7 }}>
                  <Check size={14} color={C.low} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span style={{ fontSize: 12.5, color: C.textDim, lineHeight: 1.5 }}>{t}</span>
                </div>
              )) : <EmptyIssueState />}
            </div>
            <div>
              <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800, fontSize: 12.5, color: C.critical, marginBottom: 8 }}>Key Concerns</div>
              {summary.concerns.length ? summary.concerns.map((t, i) => (
                <div key={i} style={{ display: "flex", gap: 7, marginBottom: 7 }}>
                  <AlertCircle size={14} color={C.critical} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span style={{ fontSize: 12.5, color: C.textDim, lineHeight: 1.5 }}>{t}</span>
                </div>
              )) : <EmptyIssueState />}
            </div>
          </div>
        </div>
      </div>

      {!isLoggedIn && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, background: C.surfaceAlt, border: `1px solid ${C.border}`, borderRadius: 10, padding: "12px 14px", marginBottom: 16 }}>
          <HistoryIcon size={15} color={C.muted} style={{ flexShrink: 0 }} />
          <span style={{ fontSize: 12.5, color: C.textDim, flex: 1 }}>Optional: log in to save this audit to your history for later.</span>
          <button onClick={() => onRequireLogin("save")} style={{ background: "transparent", color: C.muted, border: `1px solid ${C.border}`, borderRadius: 8, padding: "7px 12px", fontSize: 12, fontWeight: 500, cursor: "pointer", flexShrink: 0 }}>
            Log in
          </button>
        </div>
      )}

      <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 8, marginBottom: 16 }}>
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button key={t.key} onClick={() => setTab(t.key)} style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0, padding: "8px 13px", borderRadius: 99, fontSize: 12.5, fontWeight: 500, border: `1px solid ${active ? C.gold : C.border}`, background: active ? C.goldSoft : C.surface, color: active ? C.gold : C.muted, cursor: "pointer", whiteSpace: "nowrap" }}>
              <Icon size={13} /> {t.label}
            </button>
          );
        })}
      </div>

      <div>
        {tab === "summary" && (
          <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: 18 }}>
            <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", color: C.text, fontSize: 17, margin: "0 0 12px 0" }}>Final Verdict</h3>
            <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
              <Stamp size={20} color={C.gold} style={{ marginTop: 2, flexShrink: 0 }} />
              <p style={{ margin: 0, color: C.textDim, fontSize: 14, lineHeight: 1.6 }}>{scorecard.verdict || "Verdict pending — see Scorecard tab."}</p>
            </div>
          </div>
        )}
        {tab === "usability" && <Section icon={NavIcon} title="Usability Analysis" data={usability} />}
        {tab === "visual" && <Section icon={Palette} title="Visual Design Analysis" data={visual} />}
        {tab === "accessibility" && <Section icon={A11yIcon} title="Accessibility Review" data={accessibility} />}
        {tab === "seo" && <Section icon={Search} title="SEO & Search Visibility Review" data={seo} />}
        {tab === "trust" && <Section icon={ShieldCheck} title="Trust & Credibility Review" data={trust} />}
        {tab === "conversion" && <Section icon={TrendingUp} title="Conversion Optimization Review" data={conversion} />}
        {tab === "cognitive" && <Section icon={Brain} title="Cognitive Load Assessment" data={cognitive} />}

        {tab === "ai" && (
          <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: 18 }}>
            <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", color: C.text, fontSize: 17, margin: "0 0 12px 0", display: "flex", alignItems: "center", gap: 8 }}>
              <Lightbulb size={16} color={C.gold} /> AI Recommendations
            </h3>
            {aiRecommendations ? (
              <p style={{ margin: 0, color: C.textDim, fontSize: 14, lineHeight: 1.65 }}>{aiRecommendations}</p>
            ) : <EmptyIssueState />}
          </div>
        )}

        {tab === "top10" && (
          <div>
            <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", color: C.text, fontSize: 18, margin: "0 0 14px 0", display: "flex", alignItems: "center", gap: 8 }}>
              <Trophy size={17} color={C.gold} /> Top 10 UX Improvements
            </h3>
            {top10.length === 0 && <EmptyIssueState />}
            {top10.map((item) => (
              <div key={item.rank} style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 10, padding: "14px 16px", marginBottom: 10, display: "flex", gap: 12 }}>
                <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600, fontSize: 18, color: C.gold, width: 28, flexShrink: 0 }}>{String(item.rank).padStart(2, "0")}</div>
                <div>
                  <p style={{ margin: "0 0 8px 0", color: C.text, fontSize: 14.5, lineHeight: 1.5, fontWeight: 500 }}>{item.recommendation}</p>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div>
                      <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, color: C.medium, marginBottom: 2 }}>USER BENEFIT</div>
                      <div style={{ fontSize: 12.5, color: C.textDim, lineHeight: 1.5 }}>{item.userBenefit}</div>
                    </div>
                    <div>
                      <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, color: C.gold, marginBottom: 2 }}>BUSINESS BENEFIT</div>
                      <div style={{ fontSize: 12.5, color: C.textDim, lineHeight: 1.5 }}>{item.businessBenefit}</div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "wins" && <ListBlock icon={Zap} title="Quick Wins" subtitle="Under a day of effort" items={quickWins} color={C.low} />}
        {tab === "strategic" && <ListBlock icon={Rocket} title="Strategic Improvements" subtitle="Larger design investment" items={strategic} color={C.gold} />}

        {tab === "scorecard" && (
          <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: 18 }}>
            <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", color: C.text, fontSize: 17, margin: "0 0 16px 0" }}>Final Scorecard</h3>
            <ScoreBar label="Usability" value={scorecard.usability} />
            <ScoreBar label="Accessibility" value={scorecard.accessibility} />
            <ScoreBar label="Visual Design" value={scorecard.visual} />
            <ScoreBar label="Trust" value={scorecard.trust} />
            <ScoreBar label="Conversion" value={scorecard.conversion} />
            <div style={{ height: 1, background: C.border, margin: "14px 0" }} />
            <ScoreBar label="Overall UX Score" value={scorecard.overall} />
            {report.scoreCoverage && !report.scoreCoverage.complete && <p style={{ fontWeight: 750, color: "#825500", fontSize: 12, margin: "9px 0" }}>Provisional score: {report.scoreCoverage.assessed} of {report.scoreCoverage.total} categories assessed; the remaining categories need more evidence.</p>}
            <p style={{ margin: "15px 0 0", padding: "11px 13px", borderRadius: 10, background: "#EDF9F2", color: "#376957", fontSize: 12, lineHeight: 1.6 }}>
              <strong>How scoring works:</strong> Scores are indicative AI estimates based on available evidence, not independently measured performance or compliance results. Only categories with supporting assessment evidence receive scores; unavailable categories show Not assessed. An overall score appears only when all five categories are assessed, and is their rounded equal-weight average. An incomplete report is not given an overall score. SEO and cognitive load are evaluated separately; unverified behaviors require manual testing.
            </p>
            <div style={{ marginTop: 18, padding: "14px 16px", background: C.surfaceAlt, borderRadius: 10, border: `1px solid ${C.border}` }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                <Stamp size={16} color={C.gold} />
                <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, letterSpacing: 0.6, color: C.gold }}>FINAL VERDICT</span>
              </div>
              <p style={{ margin: 0, color: C.text, fontSize: 14, lineHeight: 1.6 }}>{scorecard.verdict || "—"}</p>
            </div>
          </div>
        )}
      </div>

      <div style={{ display: "flex", justifyContent: "center", gap: 10, marginTop: 22, flexWrap: "wrap" }}>
        <button onClick={onDownload} style={{ ...exportBtnStyle, background: C.now, color: C.dark, borderRadius: 999, border: "none", fontWeight: 600 }}>
          <Download size={14} /> Slide deck & PDF
        </button>
        <a href={mailtoHref} style={{ ...exportBtnStyle, textDecoration: "none" }}>
          <Mail size={13} /> Email report
        </a>
      </div>
      <p style={{ textAlign: "center", fontSize: 11, color: C.muted, marginTop: 8 }}>
        "Slide deck & PDF" opens the deck — present from it directly, or tap "Download PDF" inside to save a real PDF file.  "Email report" opens your mail app with a summary; attach the downloaded PDF yourself, since browsers won't let a webpage attach files automatically.
      </p>
    </div>
  );
}

const exportBtnStyle = {
  display: "flex", alignItems: "center", gap: 6, background: "transparent", border: `1px solid ${C.border}`,
  color: C.muted, fontSize: 12.5, borderRadius: 8, padding: "8px 14px", cursor: "pointer",
};

/* ----------------------------------------------------------------------- */
/* Printable view (for window.print() → Save as PDF)                       */
/* ----------------------------------------------------------------------- */
/* ----------------------------------------------------------------------- */
/* Standalone HTML deck (for download / share when print is unavailable)    */
/* ----------------------------------------------------------------------- */
function esc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function buildDeckHtml(report, source, auditedPages = []) {
  const { summary, usability, visual, accessibility, seo = { intro: "", issues: [] }, trust, conversion, cognitive, aiRecommendations, top10, quickWins, strategic, scorecard } = report;
  const srcLabel = source && source.mode === "url" && source.url ? esc(source.url.replace(/^https?:\/\//, "").toUpperCase()) : "SCREEN REVIEW";
  const scoreColor = (v) => (v >= 80 ? C.low : v >= 60 ? C.medium : v >= 40 ? C.high : C.critical);
  const sevColor = (sev) => (SEVERITY_STYLES[sev] || SEVERITY_STYLES.Medium).color;
  const sevBg = (sev) => (SEVERITY_STYLES[sev] || SEVERITY_STYLES.Medium).bg;
  const hasScreenshots = auditScreenshots.length > 0 || !!auditScreenshot;
  const TOTAL = 13 + (hasScreenshots ? 1 : 0) + (auditScreenshot && visualEvidence.length ? visualEvidence.length : 0);
  let n = 0;
  const footer = () => `<div class="ft"><span>NEST AUDIT · ${srcLabel}</span><span>${++n} / ${TOTAL}</span></div>`;

  const issueSlide = (title, data) => {
    const cards = data.issues.slice(0, 3).map((iss) => `
      <div class="card" style="border-top:5px solid ${sevColor(iss.severity)}">
        <div class="cardhead"><div class="ctitle">${esc(iss.title)}</div>
        <span class="sev" style="color:${sevColor(iss.severity)};background:${sevBg(iss.severity)};border-color:${sevColor(iss.severity)}55">${esc(iss.severity).toUpperCase()}</span></div>
        <div><div class="whylabel">Why it matters</div><div class="why">${esc(iss.why)}</div></div>
        <div class="fix"><div class="fixlabel">Recommendation</div>${esc(iss.recommendation)}</div>
      </div>`).join("");
    return `<section class="slide"><div class="kicker">Findings</div><h2>${esc(title)}</h2><div class="rule"></div>
      <div class="cards">${cards || `<p class="empty">${title === "Cognitive Load" ? "No material cognitive-load issues identified from the available evidence." : `No ${title.toLowerCase()} findings were generated for this audit. Treat this section as incomplete, not as evidence that no issues exist.`}</p>`}</div>${footer()}</section>`;
  };

  const bars = [["Usability", scorecard.usability], ["Accessibility", scorecard.accessibility], ["Visual Design", scorecard.visual], ["Trust", scorecard.trust], ["Conversion", scorecard.conversion], ["Overall", scorecard.overall]]
    .map(([label, v]) => `
      <div class="bar-row"><span class="bar-label"${label === "Overall" ? ' style="font-weight:700"' : ""}>${label}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${v ?? 0}%;background:${scoreColor(v ?? 0)}"></div></div>
      <span class="bar-val">${v ?? "—"}</span></div>`).join("");

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Nest Audit Report — ${srcLabel}</title>
<style>
@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@600;700&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap');
* { box-sizing: border-box; margin: 0; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
body { background: #555; font-family: 'Inter', sans-serif; color: ${C.text}; }
.hint { text-align:center; color:#fff; font-size:13px; padding:14px; }
.slide { width: 296mm; height: 166mm; background: ${C.goldSoft}; border: 1.2mm solid ${C.gold}; margin: 6mm auto; padding: 14mm 16mm; position: relative; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 4px 18px rgba(0,0,0,.28); }
.kicker { font-family: 'Plus Jakarta Sans', sans-serif; font-weight: 800; font-size: 10pt; letter-spacing: 2px; color: ${C.gold}; margin-bottom: 3mm; text-transform: uppercase; }
h2 { font-family: 'Plus Jakarta Sans', sans-serif; font-weight: 800; font-size: 26pt; margin-bottom: 3mm; color: ${C.dark}; letter-spacing: -0.5pt; }
.rule { width: 26mm; height: 1.2mm; background: ${C.gold}; border-radius: 99px; margin-bottom: 6mm; }
.ft { position: absolute; bottom: 8mm; left: 16mm; right: 16mm; display: flex; justify-content: space-between; font-family: 'IBM Plex Mono', monospace; font-size: 8pt; color: ${C.muted}; }
.cards { display: flex; gap: 6mm; flex: 1; }
.card { flex: 1; background: #FFFFFF; border: 0.4mm solid ${C.gold}; border-radius: 3mm; padding: 6mm; display: flex; flex-direction: column; gap: 3mm; }
.cardhead { display: flex; justify-content: space-between; align-items: flex-start; gap: 3mm; }
.ctitle { font-family: 'Plus Jakarta Sans', sans-serif; font-weight: 800; font-size: 12pt; line-height: 1.25; color: ${C.dark}; }
.sev { font-family: 'IBM Plex Mono', monospace; font-size: 7.5pt; border: 1px solid; border-radius: 99px; padding: 1mm 3mm; white-space: nowrap; }
.why { font-size: 9pt; line-height: 1.45; color: ${C.textDim}; }
.whylabel { font-family: 'Plus Jakarta Sans', sans-serif; font-weight: 800; font-size: 8pt; letter-spacing: 0.5px; color: ${C.muted}; margin-bottom: 1.5mm; text-transform: uppercase; }
.fix { margin-top: auto; border-top: 0.3mm solid ${C.border}; padding-top: 3.5mm; font-size: 9pt; line-height: 1.4; }
.fixlabel { font-family: 'Plus Jakarta Sans', sans-serif; font-weight: 800; font-size: 8pt; letter-spacing: 0.5px; color: ${C.gold}; margin-bottom: 1.5mm; text-transform: uppercase; }
.empty { color: ${C.muted}; font-style: italic; }
.cols { display: flex; gap: 8mm; flex: 1; }
.panel { flex: 1; border-radius: 3mm; padding: 6mm; background: #FFFFFF; border: 0.4mm solid ${C.gold}; }
.plabel { font-family: 'Plus Jakarta Sans', sans-serif; font-weight: 800; font-size: 8.5pt; letter-spacing: 1px; margin-bottom: 3mm; text-transform: uppercase; }
.li { font-size: 10.5pt; line-height: 1.4; margin-bottom: 3mm; display: flex; gap: 2.5mm; }
.grid10 { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm 8mm; flex: 1; align-content: start; }
.t10 { display: flex; gap: 3mm; align-items: baseline; border-bottom: 1px solid ${C.borderSoft}; padding-bottom: 2.5mm; }
.rank { font-family: 'Plus Jakarta Sans', sans-serif; font-weight: 800; font-size: 13pt; color: ${C.gold}; min-width: 7mm; }
.t10 span:last-child { font-size: 9.5pt; line-height: 1.35; }
.bar-row { display: flex; align-items: center; gap: 5mm; margin-bottom: 5mm; }
.bar-label { width: 38mm; font-size: 10.5pt; }
.bar-track { flex: 1; height: 5mm; background: #FFFFFF; border: 0.3mm solid ${C.border}; border-radius: 99px; overflow: hidden; }
.bar-fill { height: 100%; border-radius: 99px; }
.bar-val { font-family: 'IBM Plex Mono', monospace; font-size: 10.5pt; width: 16mm; text-align: right; }
.center { justify-content: center; align-items: center; text-align: center; }
.bigscore { font-family: 'Plus Jakarta Sans', sans-serif; font-weight: 800; font-size: 68pt; }
.disc { position: absolute; bottom: 16mm; left: 16mm; right: 16mm; font-size: 7.5pt; color: ${C.muted}; line-height: 1.4; }
@media print {
  @page { size: 296mm 166mm; margin: 0; }
  body { background: none; }
  .hint { display: none; }
  .slide { margin: 0; box-shadow: none; page-break-after: always; }
}
</style></head><body>
<div class="hint">To make this a PDF: open your browser's menu → Print → choose "Save as PDF".</div>

<section class="slide center">
  <div class="kicker">Senior UX Review</div>
  <div style="font-family:'Plus Jakarta Sans',sans-serif;font-weight:600;font-size:40pt;margin-bottom:4mm">Nest Audit Report</div>
  <div style="font-family:'IBM Plex Mono',monospace;font-size:11pt;color:${C.textDim};margin-bottom:10mm">${srcLabel}</div>
  <div><span class="bigscore" style="color:${scoreColor(summary.score ?? 0)}">${summary.score ?? "—"}</span>
  <span style="font-size:16pt;color:${C.muted}">/100 · ${esc(summary.assessment ?? "Unrated")}</span></div>
  ${footer()}
</section>

<section class="slide">
  <div class="kicker">Overview</div><h2>Executive Summary</h2><div class="rule"></div>
  <p style="font-size:11pt;line-height:1.55;color:${C.textDim};max-width:220mm;margin-bottom:6mm">${esc(summary.intro)}</p>
  <div class="cols">
    <div class="panel" style="border-color:${C.low}"><div class="plabel" style="color:${C.low}">TOP STRENGTHS</div>
      ${summary.strengths.map((s) => `<div class="li"><span style="color:${C.low}">▸</span><span>${esc(s)}</span></div>`).join("")}</div>
    <div class="panel" style="border-color:${C.critical}"><div class="plabel" style="color:${C.critical}">TOP CONCERNS</div>
      ${summary.concerns.map((s) => `<div class="li"><span style="color:${C.critical}">▸</span><span>${esc(s)}</span></div>`).join("")}</div>
  </div>
  ${footer()}
</section>

${issueSlide("Usability", usability)}
${issueSlide("Visual Design", visual)}
${issueSlide("Accessibility", accessibility)}
${issueSlide("Trust & Credibility", trust)}
${issueSlide("Conversion", conversion)}
${issueSlide("Cognitive Load", cognitive)}

<section class="slide">
  <div class="kicker">Priorities</div><h2>Top 10 Improvements</h2><div class="rule"></div>
  <div class="grid10">${top10.slice(0, 10).map((t) => `<div class="t10"><span class="rank">${String(t.rank).padStart(2, "0")}</span><span>${esc(t.recommendation)}</span></div>`).join("")}</div>${top10.length < 10 ? `<p class="empty">Only ${top10.length} recommendations were validated. The Top 10 section is incomplete.</p>` : ""}
  ${footer()}
</section>

<section class="slide">
  <div class="kicker">Roadmap</div><h2>Quick Wins vs. Strategic Bets</h2><div class="rule"></div>
  <div class="cols">
    <div class="panel"><div class="plabel" style="color:${C.low}">QUICK WINS · UNDER A DAY</div>
      ${quickWins.slice(0, 6).map((q) => `<div class="li" style="font-size:10pt"><span style="color:${C.low}">✓</span><span>${esc(q)}</span></div>`).join("")}</div>
    <div class="panel"><div class="plabel" style="color:${C.gold}">STRATEGIC · REAL DESIGN EFFORT</div>
      ${strategic.slice(0, 6).map((s) => `<div class="li" style="font-size:10pt"><span style="color:${C.gold}">◆</span><span>${esc(s)}</span></div>`).join("")}</div>
  </div>
  ${footer()}
</section>

${auditedPages.length ? `<section class="slide">
  <div class="kicker">Scope</div><h2>Pages Audited</h2><div class="rule"></div>
  <div class="grid10">${auditedPages.map((u, i) => `<div class="t10"><span class="rank">${String(i + 1).padStart(2, "0")}</span><span>${esc(u.replace(/^https?:\/\//, ""))}</span></div>`).join("")}</div>
</section>` : ""}

<section class="slide">
  <div class="kicker">Scorecard</div><h2>Final Scores</h2><div class="rule"></div>
  <div style="flex:1;display:flex;flex-direction:column;justify-content:center;max-width:230mm">${bars}</div>
  ${footer()}
</section>

<section class="slide" style="justify-content:center">
  <div class="kicker">Decision</div><h2>Final Verdict</h2><div class="rule"></div>
  <p style="font-size:13pt;line-height:1.6;max-width:220mm;margin-bottom:6mm">${esc(scorecard.verdict || "—")}</p>
  ${aiRecommendations ? `<div class="panel" style="max-width:230mm;flex:none"><div class="plabel" style="color:${C.gold}">WHERE TO INVEST NEXT</div><p style="font-size:10pt;line-height:1.5;color:${C.textDim}">${esc(aiRecommendations)}</p></div>` : ""}
  <p class="disc">AI-generated analysis by UXNest. Not a certified accessibility audit, legal advice, or professional UX research. Validate critical findings with qualified professionals.</p>
  ${footer()}
</section>
</body></html>`;
}

const SLIDE = {
  page: {
    width: "296mm", height: "166mm", boxSizing: "border-box", padding: "14mm 16mm",
    background: "#FCFBF8", color: C.text, pageBreakAfter: "always", position: "relative",
    fontFamily: "'Plus Jakarta Sans', sans-serif", overflow: "hidden", display: "flex", flexDirection: "column",
    border: "0.3mm solid #E7E1D8", boxShadow: "inset 0 3mm 0 #F3EEE5",
  },
  kicker: { display: "inline-flex", alignSelf: "flex-start", fontFamily: "'IBM Plex Mono', monospace", fontWeight: 700, fontSize: "8pt", letterSpacing: 1.4, color: C.gold, background: C.goldSoft, border: `0.3mm solid ${C.gold}33`, borderRadius: 99, padding: "1.3mm 3mm", marginBottom: "3.5mm", textTransform: "uppercase" },
  title: { fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800, fontSize: "28pt", margin: "0 0 3.5mm 0", color: C.dark, letterSpacing: "-0.8pt", lineHeight: 1.05 },
  rule: { width: "30mm", height: "1mm", background: `linear-gradient(90deg, ${C.gold}, ${C.now})`, borderRadius: 99, marginBottom: "6mm" },
  footer: { position: "absolute", bottom: "7mm", left: "16mm", right: "16mm", paddingTop: "3mm", borderTop: "0.25mm solid #E8E2D9", display: "flex", justifyContent: "space-between", fontFamily: "'IBM Plex Mono', monospace", fontSize: "7.5pt", letterSpacing: 0.35, color: C.muted },
};

function SlideIconBadge({ icon: Icon, size = 14, theme = REPORT_THEME_FALLBACK }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: "9mm", height: "9mm", borderRadius: `${Math.max(8, Math.min(theme.radius || 14, 24))}px`, background: theme.primary || C.gold, flexShrink: 0 }}>
      <Icon size={size} color="#FFFFFF" />
    </span>
  );
}

function SlideFooter({ n, total, sourceLabel, theme = REPORT_THEME_FALLBACK }) {
  return (
    <div style={{ ...SLIDE.footer, color: theme.muted, borderTopColor: theme.border }}>
      <span style={{ minWidth: 0, maxWidth: "75%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flexShrink: 1 }}>NEST AUDIT · {sourceLabel}</span>
      <span style={{ whiteSpace: "nowrap", flexShrink: 0, textAlign: "right" }}>{n} / {total}</span>
    </div>
  );
}

function SevChip({ severity }) {
  const s = SEVERITY_STYLES[severity] || SEVERITY_STYLES.Medium;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontFamily: "'IBM Plex Mono', monospace", fontSize: "7pt", color: s.color, background: s.bg, border: `1px solid ${s.color}55`, borderRadius: 99, padding: "1mm 2.5mm", whiteSpace: "nowrap" }}>
      {severity.toUpperCase()}
    </span>
  );
}

// Keep long finding copy in continuation slides instead of allowing text to
// collide with the deck footer or silently cutting it off.
const ISSUE_SLIDE_WHY_LIMIT = 210;
const ISSUE_SLIDE_REC_LIMIT = 180;
function shortSlideText(value, limit) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (text.length <= limit) return text;
  const pos = text.lastIndexOf(" ", limit - 2);
  return text.slice(0, pos > limit * 0.7 ? pos : limit - 2) + "…";
}
function splitSlideText(value, maxChars = 480) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (!text) return [];
  const chunks = [];
  let chunk = "";
  for (const word of text.split(" ")) {
    if (!word) continue;
    if (chunk && chunk.length + word.length + 1 > maxChars) {
      chunks.push(chunk);
      chunk = "";
    }
    if (word.length > maxChars) {
      if (chunk) chunks.push(chunk);
      for (let i = 0; i < word.length; i += maxChars) chunks.push(word.slice(i, i + maxChars));
      chunk = "";
    } else {
      chunk = chunk ? chunk + " " + word : word;
    }
  }
  if (chunk) chunks.push(chunk);
  return chunks;
}

function FindingContinuationSlide({ item, n, total, sourceLabel, theme = REPORT_THEME_FALLBACK }) {
  const T = theme || REPORT_THEME_FALLBACK;
  const cards = [
    { label: "WHY IT MATTERS", value: item.why },
    { label: "RECOMMENDED IMPROVEMENT", value: item.recommendation },
  ];
  return (
    <div className="deck-slide" style={{ ...SLIDE.page, paddingBottom: "19mm", background: T.background, color: T.text, borderColor: T.border }}>
      <div style={{ ...SLIDE.kicker, color: T.primary, background: T.soft, borderColor: T.border }}>Detailed Finding · {item.section}</div>
      <h2 style={{ ...SLIDE.title, fontSize: "21pt", lineHeight: 1.12, maxHeight: "23mm", overflow: "hidden", color: T.text, overflowWrap: "anywhere" }}>{item.title}</h2>
      <div style={{ ...SLIDE.rule, width: "30mm", background: "linear-gradient(90deg, " + T.primary + ", " + T.accent + ")" }} />
      <p style={{ color: T.muted, fontSize: "9pt", margin: "0 0 6mm" }}>Extended explanation · part {item.part} of {item.parts}. Read with the corresponding findings slide.</p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6mm", flex: 1, minHeight: 0 }}>
        {cards.map(({ label, value }) => (
          <section key={label} style={{ background: T.surface, border: "0.4mm solid " + T.border, borderRadius: "3mm", padding: "6mm", minWidth: 0 }}>
            <h3 style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "8pt", fontWeight: 800, color: T.primary, letterSpacing: .6, margin: "0 0 5mm" }}>{label}</h3>
            <p style={{ fontSize: "10.5pt", lineHeight: 1.55, color: T.text, margin: 0, overflowWrap: "anywhere" }}>{value || "Continued on another page."}</p>
          </section>
        ))}
      </div>
      <SlideFooter n={n} total={total} sourceLabel={sourceLabel} theme={T} />
    </div>
  );
}

function SeoVerificationSlide({ note, part, parts, n, total, sourceLabel, theme = REPORT_THEME_FALLBACK }) {
  const T = theme || REPORT_THEME_FALLBACK;
  return (
    <div className="deck-slide" style={{ ...SLIDE.page, paddingBottom: "19mm", background: T.background, color: T.text, borderColor: T.border }}>
      <div style={{ ...SLIDE.kicker, color: T.primary, background: T.soft, borderColor: T.border }}>Evidence Scope</div>
      <h2 style={{ ...SLIDE.title, color: T.text, fontSize: "26pt" }}>SEO Verification Notes</h2>
      <div style={{ ...SLIDE.rule, background: "linear-gradient(90deg, " + T.primary + ", " + T.accent + ")" }} />
      <section style={{ maxWidth: "245mm", background: T.surface, border: "0.4mm solid " + T.border, borderRadius: "4mm", padding: "7mm", flex: 1 }}>
        <h3 style={{ fontSize: "10pt", fontFamily: "'IBM Plex Mono', monospace", fontWeight: 800, color: T.primary, margin: "0 0 5mm" }}>VERIFIED AND NOT VERIFIED · PART {part} OF {parts}</h3>
        <p style={{ fontSize: "11pt", lineHeight: 1.65, margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere", color: T.text }}>{note}</p>
      </section>
      <p style={{ fontSize: "8pt", lineHeight: 1.4, color: T.muted, margin: "5mm 0 0" }}>
        Public evidence only; indexing coverage, search rankings, traffic and backlinks require separate tools or owner access.
      </p>
      <SlideFooter n={n} total={total} sourceLabel={sourceLabel} theme={T} />
    </div>
  );
}

function IssueSlide({ title, data, n, total, sourceLabel, icon, theme = REPORT_THEME_FALLBACK }) {
  const T = theme || REPORT_THEME_FALLBACK;
  const issues = data.issues.slice(0, 3);
  const isSeo = title.toLowerCase().includes("seo");
  return (
    <div className="deck-slide" style={{ ...SLIDE.page, paddingBottom: isSeo ? "27mm" : "19mm", background: T.background, color: T.text, borderColor: T.border, boxShadow: `inset 0 3mm 0 ${T.soft}` }}>
      <div style={{ ...SLIDE.kicker, color: T.primary, background: T.soft, borderColor: T.border, borderRadius: `${Math.min(T.radius || 14, 18)}px` }}>Findings</div>
      <h2 style={{ ...SLIDE.title, color: T.text, fontWeight: T.titleWeight || 800, fontSize: `${28 * (T.titleScale || 1)}pt`, letterSpacing: T.letterSpacing || "-0.8pt" }}>{title}</h2>
      <div style={{ ...SLIDE.rule, width: T.personality === "minimal" ? "22mm" : T.personality === "bold" ? "40mm" : "30mm", height: T.personality === "bold" ? "1.6mm" : "1mm", background: `linear-gradient(90deg, ${T.primary}, ${T.accent})`, borderRadius: `${Math.max(2, Math.min(T.radius || 14, 18))}px` }} />
      {data.intro && <div style={{ marginBottom: "4mm", padding: "3mm 4mm", borderRadius: `${Math.min(T.radius || 14, 16)}px`, background: T.soft, border: `0.3mm solid ${T.border}`, color: T.textDim, fontSize: "8.5pt", lineHeight: 1.4 }}>{data.intro}</div>}
      <div style={{ display: "flex", gap: "5mm", flex: 1, minHeight: 0, overflow: "hidden" }}>
        {issues.length === 0 && <p style={{ color: C.muted, fontStyle: "italic" }}>{title === "Cognitive Load" ? "No material cognitive-load issues identified from the available evidence." : `Not assessed: no evidence-supported ${title.toLowerCase()} findings were generated. This section cannot support a category score without further evidence.`}</p>}
        {issues.map((iss, i) => (
          <div key={i} style={{ flex: 1, minWidth: 0, minHeight: 0, overflow: "hidden", background: T.surface, border: `0.3mm solid ${T.border}`, borderTop: `1.2mm solid ${(SEVERITY_STYLES[iss.severity] || SEVERITY_STYLES.Medium).color}`, borderRadius: `${T.radius || 14}px`, padding: T.density === "assertive" ? "5mm" : "4.5mm", display: "flex", flexDirection: "column", gap: "2.5mm", boxShadow: T.cardShadow || "0 2mm 6mm rgba(30,43,40,0.05)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "3mm" }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: `${10.8 * (T.titleScale || 1)}pt`, lineHeight: 1.22, color: T.text, overflowWrap: "anywhere" }}>{shortSlideText(iss.title, 105)}</div>
                {iss.evidenceBasis && <div style={{ marginTop: "1.5mm", fontFamily: "'IBM Plex Mono', monospace", fontSize: "6.4pt", letterSpacing: .5, color: T.primary }}>
                  EVIDENCE: {iss.evidenceBasis}
                </div>}
              </div>
              <SevChip severity={iss.severity} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: "8pt", letterSpacing: 0.5, color: T.muted, marginBottom: "1mm", textTransform: "uppercase" }}>Why it matters</div>
              <div style={{ fontSize: "8.8pt", lineHeight: 1.35, color: T.textDim, overflowWrap: "break-word" }}>{shortSlideText(iss.why, ISSUE_SLIDE_WHY_LIMIT)}</div>
            </div>
            <div style={{ marginTop: "auto", borderTop: `0.3mm solid ${T.border}`, paddingTop: "3mm", display: "flex", gap: "3mm", alignItems: "flex-start" }}>
              <SlideIconBadge icon={Check} size={12} theme={T} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: "8pt", letterSpacing: 0.5, color: T.primary, marginBottom: "1mm", textTransform: "uppercase" }}>Recommendation</div>
                <div style={{ fontSize: "8.8pt", lineHeight: 1.35, color: T.text, overflowWrap: "break-word" }}>{shortSlideText(iss.recommendation, ISSUE_SLIDE_REC_LIMIT)}</div>
              {(String(iss.why || "").length > ISSUE_SLIDE_WHY_LIMIT || String(iss.recommendation || "").length > ISSUE_SLIDE_REC_LIMIT) && (
                <div style={{ marginTop: "1.5mm", color: T.primary, fontWeight: 750, fontFamily: "'IBM Plex Mono', monospace", fontSize: "6.4pt" }}>CONTINUED IN DETAILED FINDINGS</div>
              )}
              </div>
            </div>
          </div>
        ))}
      </div>
      {isSeo && (
        <p style={{ position: "absolute", left: "16mm", right: "16mm", bottom: "14mm", margin: 0, padding: "1.5mm 0", borderTop: `0.2mm solid ${T.border}`, fontFamily: "'IBM Plex Mono', monospace", fontSize: "6.8pt", lineHeight: 1.3, color: T.muted }}>
          Scope: Public HTML and infrastructure observations only. Search Console, indexing coverage, ranking, traffic, and backlinks were not independently tested.
        </p>
      )}
      <SlideFooter n={n} total={total} sourceLabel={sourceLabel} theme={T} />
    </div>
  );
}

function EvidenceCrop({ screenshot, cx, cy, radius, alt }) {
  const [crop, setCrop] = useState(null);

  useEffect(() => {
    let cancelled = false;
    if (!screenshot || typeof Image === "undefined") {
      setCrop(null);
      return undefined;
    }
    const image = new Image();
    image.onload = () => {
      try {
        const width = image.naturalWidth || image.width;
        const height = image.naturalHeight || image.height;
        if (!width || !height) return;
        // Keep the full screenshot width while zooming vertically around the
        // nominated target. Narrow horizontal crops cut words in half when an
        // AI target is on a long heading near the viewport edge.
        const cropW = width;
        const cropH = Math.min(height, Math.max(260, Math.round(width * 0.62)));
        const centerY = height * (Number.isFinite(Number(cy)) ? Number(cy) : 50) / 100;
        const sx = 0;
        const sy = Math.max(0, Math.min(height - cropH, Math.round(centerY - cropH / 2)));
        const canvas = document.createElement("canvas");
        // Avoid enlarging small screenshot crops more than 2x; interpolation softens UI text.
        const outW = Math.min(1600, Math.max(cropW, Math.round(cropW * 2)));
        const outH = Math.max(1, Math.round(outW * cropH / cropW));
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(image, sx, sy, cropW, cropH, 0, 0, outW, outH);
        const result = canvas.toDataURL("image/jpeg", 0.92);
        if (!cancelled) setCrop(result);
      } catch {
        if (!cancelled) setCrop(null);
      }
    };
    image.onerror = () => { if (!cancelled) setCrop(null); };
    image.src = screenshot;
    return () => { cancelled = true; };
  }, [screenshot, cx, cy, radius]);

  return (
    <div style={{ display: "grid", gridTemplateRows: "minmax(0, 4fr) minmax(0, 1fr)", height: "100%", width: "100%", minHeight: 0, background: "#EDF5F0" }}>
      <div style={{ position: "relative", minHeight: 0, overflow: "hidden", background: "#F8FCF9", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <img src={crop || screenshot} alt={alt} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
        <span style={{ position: "absolute", bottom: "2mm", left: "3mm", borderRadius: "2mm", padding: "1.3mm 2.5mm", color: "#FFFFFF", background: "rgba(8,57,42,.9)", fontFamily: "'IBM Plex Mono',monospace", fontSize: "7.5pt" }}>
          TARGET DETAIL · FULL-WIDTH CROP
        </span>
      </div>
      <div style={{ position: "relative", minHeight: 0, overflow: "hidden", borderTop: "0.3mm solid #D9E5DE", background: "#E9F2ED", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <img src={screenshot} alt="Full page context" style={{ width: "100%", height: "100%", objectFit: "contain", objectPosition: "top center", display: "block" }} />
        <span style={{ position: "absolute", left: "3mm", bottom: "1mm", color: "#FFFFFF", background: "rgba(8,57,42,.75)", fontFamily: "'IBM Plex Mono',monospace", fontSize: "6.5pt", padding: "0.5mm 2mm", borderRadius: "1.5mm" }}>
          FULL PAGE CONTEXT
        </span>
      </div>
    </div>
  );
}

function EvidenceFocusSlide({ screenshot, item, index, n, total, sourceLabel, issue, theme = REPORT_THEME_FALLBACK }) {
  const T = theme || REPORT_THEME_FALLBACK;
  const severity = issue?.severity || "Medium";
  const clip = (value, max = 230) => {
    const s = String(value || "").replace(/\s+/g, " ").trim();
    if (s.length <= max) return s;
    const end = s.slice(0, max).lastIndexOf(" ");
    return s.slice(0, Math.max(100, end)) + "…";
  };
  const title = clip(item.issueTitle || issue?.title || "Visual finding", 98);
  return (
    <div className="deck-slide" style={{ ...SLIDE.page, paddingBottom: "25mm", background: T.background, color: T.text, borderColor: T.border, boxShadow: `inset 0 3mm 0 ${T.soft}` }}>
      <div style={{ ...SLIDE.kicker, color: T.primary, background: T.soft, borderColor: T.border }}>Visual Evidence · Finding {index + 1}</div>
      <h2 style={{ ...SLIDE.title, color: T.text, fontSize: "20pt", lineHeight: 1.13, letterSpacing: "-.5pt", marginBottom: "3mm", maxHeight: "19mm", overflow: "hidden", overflowWrap: "anywhere" }}>{title}</h2>
      <div style={{ ...SLIDE.rule, width: "27mm", height: "1mm", background: `linear-gradient(90deg, ${T.primary}, ${T.accent})`, marginBottom: "5mm" }} />

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.05fr)", gap: "6mm", flex: 1, minHeight: 0, marginBottom: "3mm" }}>
        <div style={{ minHeight: 0, overflow: "hidden", borderRadius: "4mm", border: `0.35mm solid ${T.border}`, background: T.surface, boxShadow: T.cardShadow }}>
          <EvidenceCrop screenshot={screenshot} cx={item.cx} cy={item.cy} radius={item.radius} alt={`AI-suggested detail for ${title}`} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "2mm", minHeight: 0, minWidth: 0, overflow: "hidden" }}>
          <div style={{ padding: "3mm", borderRadius: "3mm", background: T.soft, border: `0.3mm solid ${T.border}` }}>
            <div style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: "8pt", color: T.primary, letterSpacing: .7, marginBottom: "2mm", fontWeight: 700 }}>VISIBLE ELEMENT</div>
            <div style={{ fontSize: "10pt", fontWeight: 800, color: T.text, lineHeight: 1.35, marginBottom: "2mm", overflowWrap: "anywhere" }}>{clip(item.target || title, 120)}</div>
            <div style={{ fontSize: "9.1pt", lineHeight: 1.34, color: T.textDim, overflowWrap: "anywhere" }}>{clip(item.explanation, 150)}</div>
          </div>

          {issue?.why && (
            <div style={{ padding: "3mm", borderRadius: "3mm", border: `0.3mm solid ${T.border}`, background: T.surface }}>
              <div style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: "8pt", color: T.primary, letterSpacing: .7, fontWeight: 700, marginBottom: "1.5mm" }}>WHY IT MATTERS</div>
              <div style={{ fontSize: "9.1pt", lineHeight: 1.36, color: T.textDim, overflowWrap: "anywhere" }}>{clip(issue.why, 158)}</div>
            </div>
          )}

          {issue?.recommendation && (
            <div style={{ marginTop: "auto", padding: "3mm", borderRadius: "3mm", border: `0.35mm solid ${T.primary}`, background: T.surface }}>
              <div style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: "8pt", color: T.primary, letterSpacing: .7, fontWeight: 700, marginBottom: "1.5mm" }}>SUGGESTED NEXT STEP</div>
              <div style={{ fontSize: "9.2pt", lineHeight: 1.36, color: T.text, overflowWrap: "anywhere" }}>{clip(issue.recommendation, 175)}</div>
            </div>
          )}
        </div>
      </div>

      <p style={{ position: "absolute", left: "16mm", right: "16mm", bottom: "15mm", fontFamily: "'IBM Plex Mono',monospace", fontSize: "6.7pt", color: T.muted, lineHeight: 1.3, margin: 0, maxHeight: "7mm", overflow: "hidden", overflowWrap: "break-word" }}>
        AI-suggested crop; exact coordinates have not been manually verified. Review the live page before acting. Full finding text appears in the earlier section. Severity: {severity}.
      </p>
      <SlideFooter n={n} total={total} sourceLabel={sourceLabel} theme={T} />
    </div>
  );
}

function DeckSlides({ report, source, auditedPages = [], auditScreenshot = null, auditScreenshots = [], visualEvidence = [], theme = REPORT_THEME_FALLBACK }) {
  if (!report) return null;
  // A stable light report palette avoids mixing dark adaptive text with fixed white cards.
  const T = { ...REPORT_THEME_FALLBACK, mode: "uxnest-report", background: "#F8FAF9", text: "#18211F", textDim: "#344740", muted: "#52605C", primary: "#176B5B", accent: "#176B5B", descriptor: "UXNEST SYSTEM" };
  const { summary, usability, visual, accessibility, seo = { intro: "", issues: [] }, trust, conversion, cognitive, aiRecommendations, top10, quickWins, strategic, scorecard } = report;
  const sourceLabel = (() => {
    if (!source || source.mode !== "url" || !source.url) return "SCREEN REVIEW";
    try {
      // Use a stable, short hostname on the cover and footer. Full page URLs
      // are documented separately under Pages Reviewed.
      return new URL(source.url).hostname.replace(/^www\./i, "").toUpperCase().slice(0, 48);
    } catch {
      return String(source.url).replace(/^https?:\/\//i, "").split("/")[0].toUpperCase().slice(0, 48);
    }
  })();
  const scoreColor = (v) => (v >= 80 ? C.low : v >= 60 ? C.medium : v >= 40 ? C.high : C.critical);
  const hasScreenshots = auditScreenshots.length > 0 || !!auditScreenshot;
  const verifiedVisualEvidence = (visualEvidence || []).filter((item) =>
    item?.confidence === "high" && ["observed", "visual-only"].includes(item.status)
    && Number.isFinite(Number(item.cx)) && Number.isFinite(Number(item.cy))
    && String(item.target || "").trim());
  const seoNotes = Array.isArray(seo?.verificationNotes) ? seo.verificationNotes.filter(Boolean) : [];
  const seoNotePages = seoNotes.flatMap((note) => splitSlideText(note, 650));
  const longIssuePages = [
    ["Usability", usability], ["Visual Design", visual], ["Accessibility", accessibility],
    ["SEO & Search Visibility", seo], ["Trust & Credibility", trust], ["Conversion", conversion],
    ["Cognitive Load", cognitive],
  ].flatMap(([section, data]) => (data?.issues || []).flatMap((issue) => {
    const why = String(issue.why || "");
    const recommendation = String(issue.recommendation || "");
    if (why.length <= ISSUE_SLIDE_WHY_LIMIT && recommendation.length <= ISSUE_SLIDE_REC_LIMIT) return [];
    const whyParts = splitSlideText(why, 480);
    const recommendationParts = splitSlideText(recommendation, 480);
    const parts = Math.max(whyParts.length, recommendationParts.length, 1);
    return Array.from({ length: parts }, (_, index) => ({
      section, title: issue.title, why: whyParts[index] || "",
      recommendation: recommendationParts[index] || "",
      part: index + 1, parts,
    }));
  }));
  const TOTAL = 13 + (hasScreenshots ? 1 : 0) + (auditScreenshot ? verifiedVisualEvidence.length : 0) + seoNotePages.length + longIssuePages.length;
  let n = 0;
  const next = () => ++n;

  return (
    <div>
      {/* 1 — Title */}
      <div className="deck-slide" style={{ ...SLIDE.page, background: `linear-gradient(135deg, ${T.coverStart} 0%, ${T.coverEnd} 100%)`, color: "#FFFFFF", border: "none", boxShadow: "none", justifyContent: "center", alignItems: "center", textAlign: "center" }}>
        <div style={{ position: "absolute", width: T.ornament === "bubble" || T.ornament === "blob" ? "110mm" : "96mm", height: T.ornament === "bubble" || T.ornament === "blob" ? "110mm" : "62mm", borderRadius: T.ornament === "block" ? "8mm" : T.ornament === "frame" ? "0" : "50%", border: T.ornament === "line" ? "0.5mm solid rgba(255,255,255,0.13)" : "0.5mm solid rgba(255,255,255,0.08)", right: "-25mm", top: "-42mm", transform: T.ornament === "block" ? "rotate(14deg)" : "none" }} />
        <div style={{ position: "absolute", width: T.ornament === "grid" ? "74mm" : "70mm", height: T.ornament === "grid" ? "74mm" : "70mm", borderRadius: T.ornament === "block" ? "7mm" : T.ornament === "frame" ? "0" : "50%", background: T.ornament === "line" ? "transparent" : "rgba(255,255,255,0.035)", border: T.ornament === "grid" ? "0.5mm solid rgba(255,255,255,0.07)" : "none", left: "-18mm", bottom: "-22mm" }} />
        <div style={{ width: "100%", maxWidth: 900, display: "flex", flexDirection: "column", alignItems: "center", gap: 16, position: "relative", zIndex: 1 }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 5, padding: "2mm 3mm", textAlign: "center" }}>
            <BrandLogo size={64} dark />
          </div>
          <div style={{ ...SLIDE.kicker, marginBottom: 0, lineHeight: 1.2, color: C.now, background: "rgba(255,255,255,0.08)", borderColor: "rgba(255,255,255,0.12)" }}>Senior UX Review · {T.descriptor || "ADAPTIVE SYSTEM"}</div>
          <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: T.titleWeight || 800, fontSize: 58 * (T.titleScale || 1), lineHeight: 1.02, color: "#FFFFFF", whiteSpace: "nowrap", letterSpacing: T.letterSpacing || "-1.5pt" }}>UXNest Audit Report</div>
          <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 15, lineHeight: 1.3, color: "#BFD8D2", maxWidth: "190mm", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sourceLabel}</div>
          <div style={{ marginTop: 10, padding: "8mm 13mm", minWidth: "92mm", borderRadius: `${T.radius || 14}px`, background: "rgba(255,255,255,0.08)", border: "0.35mm solid rgba(255,255,255,0.16)", backdropFilter: "blur(6px)" }}>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "7.5pt", letterSpacing: 1.3, color: "#9CCFC5", marginBottom: "2mm" }}>OVERALL UX SCORE</div>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "center", gap: 10, lineHeight: 1 }}>
              <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800, fontSize: 92, lineHeight: 0.9, color: "#FFFFFF" }}>{summary.score ?? "—"}</span>
              <span style={{ fontSize: 18, color: "#BFD8D2", whiteSpace: "nowrap" }}>/100</span>
            </div>
            <div style={{ marginTop: "3mm", fontSize: 12, fontWeight: 700, color: "#D0F5E3", textTransform: "uppercase", letterSpacing: 0.8 }}>{summary.assessment ?? "Unrated"}</div>
          </div>
        </div>
        <div style={{ ...SLIDE.footer, color: "#9CCFC5", borderTopColor: "rgba(255,255,255,0.12)" }}><span>UXNEST · {sourceLabel}</span><span>{next()} / {TOTAL}</span></div>
      </div>

      {/* 2 — Executive Summary */}
      <div className="deck-slide" style={{ ...SLIDE.page, background: T.background, color: T.text, borderColor: T.border, boxShadow: `inset 0 3mm 0 ${T.soft}` }}>
        <div style={{ ...SLIDE.kicker, color: T.primary, background: T.soft, borderColor: T.border, borderRadius: `${Math.min(T.radius || 14, 18)}px` }}>Overview</div>
        <h2 style={{ ...SLIDE.title, color: T.text, fontWeight: T.titleWeight || 800, fontSize: `${28 * (T.titleScale || 1)}pt`, letterSpacing: T.letterSpacing || "-0.8pt" }}>Executive Summary</h2>
        <div style={{ ...SLIDE.rule, width: T.personality === "minimal" ? "22mm" : T.personality === "bold" ? "40mm" : "30mm", height: T.personality === "bold" ? "1.6mm" : "1mm", background: `linear-gradient(90deg, ${T.primary}, ${T.accent})`, borderRadius: `${Math.max(2, Math.min(T.radius || 14, 18))}px` }} />
        <p style={{ fontSize: "11pt", lineHeight: 1.55, color: C.textDim, maxWidth: "220mm", margin: "0 0 5mm 0" }}>{summary.intro}</p>
        {source?.mode === "url" && (
          <div style={{ background: C.surfaceAlt, border: `0.35mm solid ${C.border}`, borderRadius: "2.5mm", padding: "3.5mm 4mm", marginBottom: "5mm", maxWidth: "240mm" }}>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "7.5pt", letterSpacing: 0.8, color: C.gold, marginBottom: "2mm" }}>PAGES TESTED IN THIS AUDIT</div>
            {auditedPages.length > 0 ? auditedPages.map((url) => (
              <div key={url} style={{ fontSize: "8.5pt", color: C.textDim, lineHeight: 1.45, wordBreak: "break-all" }}>• {url}</div>
            )) : (
              <div style={{ fontSize: "8.5pt", color: C.muted }}>No individual page list was captured for this legacy audit.</div>
            )}
          </div>
        )}
        <div style={{ display: "flex", gap: "8mm", flex: 1 }}>
          <div style={{ flex: 1, background: "#FFFFFF", border: `0.4mm solid ${C.low}`, borderRadius: "3mm", padding: "6mm" }}>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "8pt", letterSpacing: 1, color: C.low, marginBottom: "3mm" }}>TOP STRENGTHS</div>
            {summary.strengths.map((s, i) => (
              <div key={i} style={{ fontSize: "10.5pt", lineHeight: 1.4, marginBottom: "3mm", display: "flex", gap: "2.5mm" }}><span style={{ color: C.low }}>▸</span><span>{s}</span></div>
            ))}
          </div>
          <div style={{ flex: 1, background: "#FFFFFF", border: `0.4mm solid ${C.critical}`, borderRadius: "3mm", padding: "6mm" }}>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "8pt", letterSpacing: 1, color: C.critical, marginBottom: "3mm" }}>TOP CONCERNS</div>
            {summary.concerns.map((s, i) => (
              <div key={i} style={{ fontSize: "10.5pt", lineHeight: 1.4, marginBottom: "3mm", display: "flex", gap: "2.5mm" }}><span style={{ color: C.critical }}>▸</span><span>{s}</span></div>
            ))}
          </div>
        </div>
        <SlideFooter n={next()} total={TOTAL} sourceLabel={sourceLabel} theme={T} />
      </div>

      {/* 3–8 — Section slides */}
      <IssueSlide icon={NavIcon} title="Usability" data={usability} n={next()} total={TOTAL} sourceLabel={sourceLabel} theme={T} />
      <IssueSlide icon={Palette} title="Visual Design" data={visual} n={next()} total={TOTAL} sourceLabel={sourceLabel} theme={T} />
      <IssueSlide icon={A11yIcon} title="Accessibility" data={accessibility} n={next()} total={TOTAL} sourceLabel={sourceLabel} theme={T} />
      <IssueSlide icon={Search} title="SEO & Search Visibility" data={seo} n={next()} total={TOTAL} sourceLabel={sourceLabel} theme={T} />
      {seoNotePages.map((note, index) => (
        <SeoVerificationSlide key={"scope-" + index} note={note} part={index + 1} parts={seoNotePages.length} n={next()} total={TOTAL} sourceLabel={sourceLabel} theme={T} />
      ))}
      <IssueSlide icon={ShieldCheck} title="Trust & Credibility" data={trust} n={next()} total={TOTAL} sourceLabel={sourceLabel} theme={T} />
      <IssueSlide icon={TrendingUp} title="Conversion" data={conversion} n={next()} total={TOTAL} sourceLabel={sourceLabel} theme={T} />
      <IssueSlide icon={Brain} title="Cognitive Load" data={cognitive} n={next()} total={TOTAL} sourceLabel={sourceLabel} theme={T} />

      {/* Pages reviewed — visual record of the URLs actually tested */}
      {hasScreenshots && (
        <div className="deck-slide" style={{ ...SLIDE.page, background: T.background, color: T.text, borderColor: T.border, boxShadow: `inset 0 3mm 0 ${T.soft}` }}>
          <div style={{ ...SLIDE.kicker, color: T.primary, background: T.soft, borderColor: T.border, borderRadius: `${Math.min(T.radius || 14, 18)}px` }}>Audit Coverage</div>
          <h2 style={{ ...SLIDE.title, color: T.text, fontWeight: T.titleWeight || 800, fontSize: `${28 * (T.titleScale || 1)}pt`, letterSpacing: T.letterSpacing || "-0.8pt" }}>Pages Reviewed</h2>
          <div style={{ ...SLIDE.rule, width: T.personality === "minimal" ? "22mm" : T.personality === "bold" ? "40mm" : "30mm", height: T.personality === "bold" ? "1.6mm" : "1mm", background: `linear-gradient(90deg, ${T.primary}, ${T.accent})`, borderRadius: `${Math.max(2, Math.min(T.radius || 14, 18))}px` }} />
          <div style={{ fontSize: "10pt", color: C.textDim, marginBottom: "5mm" }}>Visual snapshots of the live pages UXNest retrieved and used as evidence for this audit.</div>
          <div style={{ display: "grid", gridTemplateColumns: (auditScreenshots.length || 1) > 1 ? "1fr 1fr" : "1fr", gap: "6mm", flex: 1, alignContent: "start" }}>
            {(auditScreenshots.length ? auditScreenshots : [{ url: source?.url || "", screenshot: auditScreenshot }]).slice(0, 3).map((item, index) => (
              <div key={item.url || index} style={{ border: "0.3mm solid #E5DED4", borderRadius: "4mm", overflow: "hidden", background: "#FFFFFF", boxShadow: "0 2mm 6mm rgba(30,43,40,0.06)" }}>
                <div style={{ height: "82mm", background: C.surfaceAlt, display: "flex", alignItems: "flex-start", justifyContent: "center", overflow: "hidden" }}>
                  <img src={item.screenshot} alt={"Audited page " + (index + 1)} style={{ width: "100%", height: "100%", objectFit: "contain", objectPosition: "top center", background: "#FFFFFF" }} />
                </div>
                <div style={{ padding: "3.5mm 4mm", fontFamily: "'IBM Plex Mono', monospace", fontSize: "7.5pt", color: C.textDim, wordBreak: "break-all" }}>
                  {item.url || "Audited page"}
                </div>
              </div>
            ))}
          </div>
          <SlideFooter n={next()} total={TOTAL} sourceLabel={sourceLabel} theme={T} />
        </div>
      )}

      {/* 9 — Top 10 */}
      <div className="deck-slide" style={{ ...SLIDE.page, background: T.background, color: T.text, borderColor: T.border, boxShadow: `inset 0 3mm 0 ${T.soft}` }}>
        <div style={{ ...SLIDE.kicker, color: T.primary, background: T.soft, borderColor: T.border, borderRadius: `${Math.min(T.radius || 14, 18)}px` }}>Priorities</div>
        <h2 style={{ ...SLIDE.title, color: T.text, fontWeight: T.titleWeight || 800, fontSize: `${28 * (T.titleScale || 1)}pt`, letterSpacing: T.letterSpacing || "-0.8pt" }}>Top 10 Improvements</h2>
        <div style={{ ...SLIDE.rule, width: T.personality === "minimal" ? "22mm" : T.personality === "bold" ? "40mm" : "30mm", height: T.personality === "bold" ? "1.6mm" : "1mm", background: `linear-gradient(90deg, ${T.primary}, ${T.accent})`, borderRadius: `${Math.max(2, Math.min(T.radius || 14, 18))}px` }} />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "3mm 8mm", flex: 1, alignContent: "start" }}>
          {top10.slice(0, 10).map((t) => (
            <div key={t.rank} style={{ display: "flex", gap: "3mm", alignItems: "baseline", borderBottom: `1px solid ${C.borderSoft}`, paddingBottom: "2.5mm" }}>
              <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600, fontSize: "13pt", color: C.gold, minWidth: "7mm" }}>{String(t.rank).padStart(2, "0")}</span>
              <span style={{ fontSize: "9.5pt", lineHeight: 1.35 }}>{t.recommendation}</span>
            </div>
          ))}
        </div>
        <SlideFooter n={next()} total={TOTAL} sourceLabel={sourceLabel} theme={T} />
      </div>

      {/* 10 — Roadmap */}
      <div className="deck-slide" style={{ ...SLIDE.page, background: T.background, color: T.text, borderColor: T.border, boxShadow: `inset 0 3mm 0 ${T.soft}` }}>
        <div style={{ ...SLIDE.kicker, color: T.primary, background: T.soft, borderColor: T.border, borderRadius: `${Math.min(T.radius || 14, 18)}px` }}>Roadmap</div>
        <h2 style={{ ...SLIDE.title, color: T.text, fontWeight: T.titleWeight || 800, fontSize: `${28 * (T.titleScale || 1)}pt`, letterSpacing: T.letterSpacing || "-0.8pt" }}>Quick Wins vs. Strategic Bets</h2>
        <div style={{ ...SLIDE.rule, width: T.personality === "minimal" ? "22mm" : T.personality === "bold" ? "40mm" : "30mm", height: T.personality === "bold" ? "1.6mm" : "1mm", background: `linear-gradient(90deg, ${T.primary}, ${T.accent})`, borderRadius: `${Math.max(2, Math.min(T.radius || 14, 18))}px` }} />
        <div style={{ display: "flex", gap: "8mm", flex: 1 }}>
          <div style={{ flex: 1, background: "#FFFFFF", border: `0.4mm solid ${C.gold}`, borderRadius: "3mm", padding: "6mm" }}>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "8pt", letterSpacing: 1, color: C.low, marginBottom: "3mm" }}>QUICK WINS · UNDER A DAY</div>
            {quickWins.slice(0, 6).map((q, i) => (
              <div key={i} style={{ fontSize: "10pt", lineHeight: 1.4, marginBottom: "3mm", display: "flex", gap: "2.5mm" }}><span style={{ color: C.low }}>✓</span><span>{q}</span></div>
            ))}
          </div>
          <div style={{ flex: 1, background: "#FFFFFF", border: `0.4mm solid ${C.gold}`, borderRadius: "3mm", padding: "6mm" }}>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "8pt", letterSpacing: 1, color: C.gold, marginBottom: "3mm" }}>STRATEGIC · REAL DESIGN EFFORT</div>
            {strategic.slice(0, 6).map((s, i) => (
              <div key={i} style={{ fontSize: "10pt", lineHeight: 1.4, marginBottom: "3mm", display: "flex", gap: "2.5mm" }}><span style={{ color: C.gold }}>◆</span><span>{s}</span></div>
            ))}
          </div>
        </div>
        <SlideFooter n={next()} total={TOTAL} sourceLabel={sourceLabel} theme={T} />
      </div>

      {/* 11 — Scorecard */}
      <div className="deck-slide" style={{ ...SLIDE.page, background: T.background, color: T.text, borderColor: T.border, boxShadow: `inset 0 3mm 0 ${T.soft}` }}>
        <div style={{ ...SLIDE.kicker, color: T.primary, background: T.soft, borderColor: T.border, borderRadius: `${Math.min(T.radius || 14, 18)}px` }}>Scorecard</div>
        <h2 style={{ ...SLIDE.title, color: T.text, fontWeight: T.titleWeight || 800, fontSize: `${28 * (T.titleScale || 1)}pt`, letterSpacing: T.letterSpacing || "-0.8pt" }}>Final Scores</h2>
        <div style={{ ...SLIDE.rule, width: T.personality === "minimal" ? "22mm" : T.personality === "bold" ? "40mm" : "30mm", height: T.personality === "bold" ? "1.6mm" : "1mm", background: `linear-gradient(90deg, ${T.primary}, ${T.accent})`, borderRadius: `${Math.max(2, Math.min(T.radius || 14, 18))}px` }} />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: "5mm", maxWidth: "230mm" }}>
          {[["Usability", scorecard.usability], ["Accessibility", scorecard.accessibility], ["Visual Design", scorecard.visual], ["Trust", scorecard.trust], ["Conversion", scorecard.conversion], ["Overall", scorecard.overall]].map(([label, v]) => (
            <div key={label} style={{ display: "flex", alignItems: "center", gap: "5mm" }}>
              <span style={{ width: "38mm", fontSize: "10.5pt", fontWeight: label === "Overall" ? 700 : 500 }}>{label}</span>
              <div style={{ flex: 1, height: "5mm", background: C.surfaceAlt, borderRadius: 99, overflow: "hidden" }}>
                <div style={{ width: `${v ?? 0}%`, height: "100%", background: scoreColor(v ?? 0), borderRadius: 99 }} />
              </div>
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "10pt", width: "16mm", textAlign: "right", color: v == null ? T.muted : T.text }}>{v == null ? "N/A" : v}</span>
            </div>
          ))}
        </div>
        <p style={{ fontSize: "8.6pt", lineHeight: 1.5, color: T.textDim, margin: "2mm 0 9mm 0", maxWidth: "230mm" }}>
          These are indicative AI scores, not independent compliance results. Only assessed categories receive numeric scores; missing evidence is marked N/A. Overall is the rounded arithmetic average of all five scored categories; if any category is unassessed, no overall score is reported. SEO and cognitive load are reviewed separately. Validate untested behaviors independently.
        </p>
        <SlideFooter n={next()} total={TOTAL} sourceLabel={sourceLabel} theme={T} />
      </div>

      {/* Full wording for any finding too long for a three-column overview. */}
      {longIssuePages.map((item, index) => (
        <FindingContinuationSlide key={"finding-continuation-" + index} item={item} n={next()} total={TOTAL} sourceLabel={sourceLabel} theme={T} />
      ))}

      {/* Focused visual evidence — one finding per slide so the UI is readable at presentation size */}
      {auditScreenshot && verifiedVisualEvidence.length > 0 && (() => {
        const allIssues = [
          ["Usability", usability], ["Visual Design", visual], ["Accessibility", accessibility],
          ["SEO & Search Visibility", seo], ["Trust & Credibility", trust],
          ["Conversion", conversion], ["Cognitive Load", cognitive],
        ].flatMap(([section, data]) => (data?.issues || []).map((candidate) => ({ ...candidate, section })))
          .sort((a, b) => ({ Critical: 0, High: 1, Medium: 2, Low: 3 }[a.severity] ?? 4) - ({ Critical: 0, High: 1, Medium: 2, Low: 3 }[b.severity] ?? 4))
          .slice(0, 8);
        return verifiedVisualEvidence.map((item, index) => {
          const indexedIssue = item.findingIndex ? allIssues[item.findingIndex - 1] : null;
          const issue = indexedIssue && (!item.issueTitle || indexedIssue.title === item.issueTitle)
            ? indexedIssue
            : allIssues.find((candidate) => candidate.title === item.issueTitle);
          return (
            <EvidenceFocusSlide
              key={item.id || index}
              screenshot={item.screenshot || auditScreenshot}
              item={item}
              index={index}
              n={next()}
              total={TOTAL}
              sourceLabel={sourceLabel}
              issue={issue}
              theme={T}
            />
          );
        });
      })()}

      <div className="deck-slide" style={{ ...SLIDE.page, justifyContent: "center" }}>
        <div style={{ ...SLIDE.kicker, color: T.primary, background: T.soft, borderColor: T.border, borderRadius: `${Math.min(T.radius || 14, 18)}px` }}>Decision</div>
        <h2 style={{ ...SLIDE.title, color: T.text, fontWeight: T.titleWeight || 800, fontSize: `${28 * (T.titleScale || 1)}pt`, letterSpacing: T.letterSpacing || "-0.8pt" }}>Final Verdict</h2>
        <div style={{ ...SLIDE.rule, width: T.personality === "minimal" ? "22mm" : T.personality === "bold" ? "40mm" : "30mm", height: T.personality === "bold" ? "1.6mm" : "1mm", background: `linear-gradient(90deg, ${T.primary}, ${T.accent})`, borderRadius: `${Math.max(2, Math.min(T.radius || 14, 18))}px` }} />
        <p style={{ fontSize: "13pt", lineHeight: 1.6, color: C.text, maxWidth: "220mm", margin: "0 0 6mm 0" }}>{scorecard.verdict || "—"}</p>
        {aiRecommendations && (
          <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: "3mm", padding: "6mm", maxWidth: "230mm" }}>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "8pt", letterSpacing: 1, color: C.gold, marginBottom: "2.5mm" }}>WHERE TO INVEST NEXT</div>
            <p style={{ fontSize: "10pt", lineHeight: 1.5, color: C.textDim, margin: 0 }}>{aiRecommendations}</p>
          </div>
        )}
        <p style={{ position: "absolute", bottom: "16mm", left: "16mm", right: "16mm", fontSize: "7.5pt", color: C.muted, lineHeight: 1.4 }}>
          AI-generated analysis by UXNest. Not a certified accessibility audit, legal advice, or professional UX research. Validate critical findings with qualified professionals.
        </p>
        <SlideFooter n={next()} total={TOTAL} sourceLabel={sourceLabel} theme={T} />
      </div>
    </div>
  );
}

/*
 * Add a searchable/selectable invisible text layer above each captured slide.
 * The visible slide remains pixel-faithful, while PDF readers can search and
 * copy the underlying text rather than seeing only one JPEG per page.
 *
 * Invisible text is standard PDF rendering mode 3 (supported by jsPDF). It is
 * positioned using DOM text rectangles after export mode removes viewer zoom.
 * For complex multi-line text, placement is approximate but the wording is real.
 */
function addSelectableSlideTextLayer(pdf, slide) {
  if (typeof document === "undefined" || !slide || !pdf) return;
  const bounds = slide.getBoundingClientRect();
  if (bounds.width < 1 || bounds.height < 1) return;
  const xFactor = 296 / bounds.width;
  const yFactor = 166 / bounds.height;
  const tree = document.createTreeWalker(slide, 4); // NodeFilter.SHOW_TEXT
  pdf.setFont("helvetica", "normal");
  let node = tree.nextNode();
  let count = 0;
  while (node && count < 350) {
    const textNode = node;
    const parent = textNode.parentElement;
    const raw = String(textNode.nodeValue || "").replace(/\s+/g, " ").trim();
    node = tree.nextNode();
    if (!raw || !parent || parent.closest("svg,script,style,[aria-hidden='true']")) continue;
    const style = window.getComputedStyle(parent);
    if (style.display === "none" || style.visibility === "hidden") continue;
    const range = document.createRange();
    range.selectNodeContents(textNode);
    const rect = range.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0 || rect.top >= bounds.bottom || rect.bottom <= bounds.top) continue;
    const x = Math.max(1, Math.min(292, (rect.left - bounds.left) * xFactor));
    const y = Math.max(1, Math.min(163, (rect.top - bounds.top) * yFactor));
    const fontPx = parseFloat(style.fontSize) || 13;
    const fontPt = Math.max(6, Math.min(34, fontPx * 0.75));
    const text = raw.normalize("NFKD")
      .replace(/[–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
      .replace(/[^\x20-\x7E]/g, " ").replace(/\s+/g, " ").trim();
    if (!text) continue;
    pdf.setFontSize(fontPt);
    pdf.text(text, x, y, {
      renderingMode: "invisible",
      baseline: "top",
      // Do not reflow short labels ("MEDIUM", "COSTCO.COM", slide counts)
      // using an approximate font width. This created broken search text.
      ...(text.length > 95 ? { maxWidth: Math.max(12, Math.min(292 - x, rect.width * xFactor * 1.12)) } : {}),
    });
    count++;
  }
}

function PrintableReport({ report, source, auditedPages = [], auditScreenshot = null, auditScreenshots = [], visualEvidence = [], theme = REPORT_THEME_FALLBACK }) {
  if (!report) return null;
  return (
    <div id="uxnest-print-area" className="print-only">
      <DeckSlides report={report} source={source} auditedPages={auditedPages} auditScreenshot={auditScreenshot} auditScreenshots={auditScreenshots} visualEvidence={visualEvidence} theme={theme} />
    </div>
  );
}

/* Fullscreen in-app deck viewer: slides scaled to the device width so users
   can present or screenshot directly, since sandboxed iframes block both
   window.print() and file downloads on some platforms. */
function DeckViewer({ report, source, auditedPages = [], auditScreenshot = null, auditScreenshots = [], visualEvidence = [], theme = REPORT_THEME_FALLBACK, onClose, onTryPrint, exporting }) {
  const [scale, setScale] = useState(0.3);
  const SLIDE_W = 1119; // 296mm at 96dpi
  useEffect(() => {
    const compute = () => setScale(Math.min((window.innerWidth - 16) / SLIDE_W, 1));
    compute();
    window.addEventListener("resize", compute);
    return () => window.removeEventListener("resize", compute);
  }, []);
  return (
    <div style={{ position: "fixed", inset: 0, background: theme.coverStart, zIndex: 100, overflowY: "auto", WebkitOverflowScrolling: "touch" }}>
      <div style={{ position: "sticky", top: 0, zIndex: 5, display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", background: theme.coverStart, backdropFilter: "blur(4px)" }}>
        <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, letterSpacing: 1, color: "#E8F0ED" }}>BRAND-ADAPTIVE · {theme.personality || "corporate"} · {theme.confidence === "image" ? "STYLE EXTRACTED FROM AUDITED SCREEN" : "UXNEST FALLBACK"} · PINCH OR ROTATE TO ZOOM</span>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={onTryPrint} style={{ background: C.now, color: C.dark, borderRadius: 999, border: "none", borderRadius: 8, padding: "7px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
            Print / Save PDF
          </button>
          <button onClick={onClose} style={{ background: "transparent", color: "#D8CBB6", border: "1px solid #6B5D4D", borderRadius: 8, padding: "7px 12px", fontSize: 12, cursor: "pointer" }}>
            Close
          </button>
        </div>
      </div>
      <div style={{ width: exporting ? SLIDE_W : SLIDE_W * scale, margin: "10px auto 40px" }}>
        <div className="deck-scale" style={{ transform: exporting ? "none" : `scale(${scale})`, transformOrigin: "top left", width: SLIDE_W }}>
          <div className="deck-screen">
            <DeckSlides report={report} source={source} auditedPages={auditedPages} auditScreenshot={auditScreenshot} auditScreenshots={auditScreenshots} visualEvidence={visualEvidence} theme={theme} />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------- */
/* History panel                                                           */
/* ----------------------------------------------------------------------- */
function HistoryPanel({ entries, onOpen, onClose, loading }) {
  return (
    <Modal onClose={onClose} maxWidth={460}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
        <HistoryIcon size={18} color={C.gold} />
        <h3 style={{ margin: 0, fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 18, color: C.text }}>Saved audits</h3>
      </div>
      {loading ? (
        <div style={{ textAlign: "center", padding: 20, color: C.muted }}>
          <Loader2 size={18} style={{ animation: "spin 1s linear infinite" }} />
        </div>
      ) : entries.length === 0 ? (
        <p style={{ fontSize: 13, color: C.muted }}>No saved audits yet — run one while logged in to see it here.</p>
      ) : (
        entries.map((e) => (
          <button
            key={e.id}
            onClick={() => onOpen(e)}
            style={{
              display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%",
              textAlign: "left", background: C.raised, border: `1px solid ${C.border}`, borderRadius: 10,
              padding: "11px 13px", marginBottom: 8, cursor: "pointer",
            }}
          >
            <div>
              <div style={{ fontSize: 13, color: C.text, fontWeight: 500, marginBottom: 2 }}>
                {e.mode === "url" ? e.url : `${e.screenCount} screen${e.screenCount === 1 ? "" : "s"}`}
              </div>
              <div style={{ fontSize: 11, color: C.muted }}>{new Date(e.date).toLocaleDateString()} · {e.assessment || "Unrated"}</div>
            </div>
            <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600, fontSize: 18, color: C.gold }}>{e.score ?? "—"}</div>
          </button>
        ))
      )}
    </Modal>
  );
}

/* ----------------------------------------------------------------------- */
/* Root App                                                                 */
/* ----------------------------------------------------------------------- */
/* ----------------------------------------------------------------------- */
/* Marketing landing page                                                   */
/* ----------------------------------------------------------------------- */
const FEATURES = [
  { icon: ImageIcon, img: "/images/feature-screenshots.jpg", title: "Screenshot Analysis", desc: "Upload screenshots and interface designs for AI-assisted visual UX review." },
  { icon: FileType2, img: "/images/feature-pdf.jpg", title: "PDF Upload", desc: "Submit design documents, wireframes, or prototypes as PDFs." },
  { icon: Globe, img: "/images/feature-url.jpg", title: "URL Crawl & Review", desc: "Enter a URL and UXNest explores the top pages for a site-wide audit." },
  { icon: FileText, img: "/images/feature-reports.jpg", title: "Structured UX & SEO Reports", desc: "Evidence-based findings across seven areas, including website SEO where verifiable." },
  { icon: Lightbulb, img: "/images/feature-ai.jpg", title: "AI Recommendations", desc: "Prioritized, actionable recommendations ranked by impact." },
  { icon: Download, img: "/images/feature-deck.jpg", title: "Shareable Reports", desc: "Export a searchable PDF presentation with optional visual-evidence pages." },
];

const DIMENSIONS = [
  { icon: NavIcon, img: "/images/dim-usability.jpg", title: "Usability & Navigation", desc: "Navigation, discoverability, user control, task flows and error prevention." },
  { icon: Palette, img: "/images/dim-visualdesign.jpg", title: "Visual Design", desc: "Hierarchy, spacing, layout, typography, color and visual consistency." },
  { icon: A11yIcon, img: "/images/dim-accessibility.jpg", title: "Accessibility", desc: "Evidence-based readability, contrast, touch-target and inclusive-design concerns." },
  { icon: Search, img: null, title: "SEO & Search Visibility", desc: "For websites: metadata, headings, crawl signals and keyword alignment when verifiable." },
  { icon: ShieldCheck, img: "/images/dim-trust.jpg", title: "Trust & Credibility", desc: "Transparency, confidence, security cues and professional presentation." },
  { icon: TrendingUp, img: "/images/dim-conversion.jpg", title: "Conversion Optimization", desc: "Calls to action, forms, user motivation, decision friction and persuasion." },
  { icon: Brain, img: "/images/dim-cognitive.jpg", title: "Cognitive Load", desc: "Information density, clarity, mental effort and decision fatigue." },
];

const REPORT_DELIVERABLES = [
  { icon: Gauge, title: "Executive Summary & UX Score", desc: "Overall assessment, strengths, concerns and a clear verdict." },
  { icon: FileText, title: "Evidence-Based Findings", desc: "Severity-ranked observations and specific recommendations, grounded in available evidence." },
  { icon: Lightbulb, title: "AI Recommendations", desc: "Design-lead perspective with prioritized, actionable improvements." },
  { icon: Trophy, title: "Top 10 Improvements", desc: "Ranked fixes with expected user and business benefits." },
  { icon: Zap, title: "Quick Wins & Strategy", desc: "Short-term fixes and a longer-term improvement roadmap." },
  { icon: Download, title: "Scorecard & Shareable Reports", desc: "Five scored UX categories, evidence limits, and a presentation PDF." },
];

const STEPS = [
  { n: "01", title: "Accept Terms", desc: "Review and accept our disclaimer before submitting." },
  { n: "02", title: "Upload or Enter URL", desc: "Add screenshots, a PDF, or a website URL to analyze." },
  { n: "03", title: "AI Analyzes", desc: "The engine performs a deep multi-framework UX audit." },
  { n: "04", title: "Get Your Report", desc: "View the report online and export the slide deck." },
];

const SUITES = [
  { icon: Users, title: "Nest Research", desc: "Uncover user insights with AI-powered research tools.", tools: ["Persona Generator", "Journey Maps", "Interview Summaries", "Survey Analysis"] },
  { icon: Palette, title: "Nest Design", desc: "Elevate your design with AI critique and consistency checks.", tools: ["AI Design Critic", "Design Review", "Design System Checker", "UI Consistency Checker"] },
  { icon: BarChart3, title: "Nest Strategy", desc: "Make data-driven strategic decisions with competitive insights.", tools: ["Competitor Benchmarking", "Feature Gap Analysis", "Product Requirements", "User Stories"] },
  { icon: TestTube2, title: "Nest Testing", desc: "Optimize user experience with AI-powered testing insights.", tools: ["AI User Simulator", "Usability Testing", "A/B Test Ideas", "Heatmap Predictions"] },
  { icon: MessageSquare, title: "Nest Copilot", desc: "Perfect your copy and design with AI assistance.", tools: ["UX Writing", "Microcopy Generator", "Accessibility Fixes", "Figma Assistant"] },
];

function SectionKicker({ children, onDark }) {
  return <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800, fontSize: 12.5, letterSpacing: 2, color: onDark ? C.now : C.gold, marginBottom: 14, textTransform: "uppercase" }}>{children}</div>;
}

function LandingPage({ onStart, onOpenLegal, isLoggedIn }) {
  const h2 = { fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800, fontSize: 34, letterSpacing: -0.8, color: C.text, margin: "0 0 10px 0", lineHeight: 1.2 };
  const sect = { padding: "44px 0", textAlign: "center" };
  return (
    <div>
      {/* Hero: direct route into the complete free audit. No teaser preview. */}
      <section aria-labelledby="uxnest-hero-title" style={{ position: "relative", left: "50%", marginLeft: "-50vw", width: "100vw", overflow: "hidden", background: `linear-gradient(132deg, ${C.dark} 0%, ${C.darkAlt} 72%, #0C5948 100%)`, padding: "clamp(52px, 9vw, 84px) 0 70px" }}>
        <div style={{ position: "absolute", width: 350, height: 350, borderRadius: "50%", right: "-140px", top: "-160px", background: "radial-gradient(circle, rgba(29,197,133,.14), transparent 70%)", pointerEvents: "none" }} />
        <div style={{ position: "relative", maxWidth: 820, margin: "0 auto", padding: "0 22px", textAlign: "center" }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 7, background: "rgba(44,207,139,.12)", border: "1px solid rgba(124,230,177,.28)", borderRadius: 999, padding: "8px 13px", color: "#9FEBC2", fontSize: 11, fontWeight: 850, letterSpacing: 1.15, marginBottom: 22 }}>
            <Sparkles size={15} strokeWidth={2} /> AI-POWERED UX INTELLIGENCE
          </div>
          <h1 id="uxnest-hero-title" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 850, fontSize: "clamp(34px, 6.5vw, 56px)", color: "#FFFFFF", margin: "0 auto 16px", maxWidth: 750, lineHeight: 1.1, letterSpacing: "-1.5px" }}>
            Your first complete UX audit is free.
          </h1>
          <p style={{ color: "#C7E4D8", fontSize: "clamp(15px, 2.3vw, 17px)", lineHeight: 1.7, margin: "0 auto 25px", maxWidth: 640 }}>
            Uncover usability friction, design issues, accessibility concerns, conversion opportunities, and SEO signals when verifiable.
            Nest Audit turns evidence into prioritized recommendations and shareable reports.
          </p>
          <button onClick={onStart} style={{ background: "linear-gradient(110deg, #79EEB3, #36D997)", color: "#0C3F32", border: "none", borderRadius: 999, padding: "16px 30px", fontSize: 16, fontWeight: 850, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 10, boxShadow: "0 8px 24px rgba(3,38,28,.24)" }}>
            {isLoggedIn ? "Start a new audit" : "Start my free audit"} <ArrowRight size={18} />
          </button>
          <p style={{ color: "#B6D8C9", fontSize: 12.5, lineHeight: 1.7, margin: "15px auto 0" }}>
            One completed audit free per account · No credit card required · $5 per additional audit during beta
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10, marginTop: 25 }}>
            {["Website URLs", "Screenshots", "PDF uploads"].map((item) => (
              <span key={item} style={{ background: "rgba(255,255,255,.065)", border: "1px solid rgba(181,235,211,.2)", borderRadius: 999, padding: "8px 13px", color: "#D7EEE4", fontSize: 12, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Check size={13} color="#7BE9AD" /> {item}
              </span>
            ))}
          </div>
          <p style={{ color: "#91BCAE", fontSize: 12, lineHeight: 1.6, margin: "25px auto 0", maxWidth: 590 }}>
            Nest Audit is available now. UXNest's broader research, design, strategy, and testing tools are coming soon.
          </p>
        </div>
      </section>

      {/* Features */}
      <div id="features" style={{ ...sect, scrollMarginTop: 96 }}>
        <SectionKicker>FEATURES</SectionKicker>
        <h2 style={h2}>Everything You Need for a Complete UX Audit</h2>
        <p style={{ color: C.muted, fontSize: 14, maxWidth: 480, margin: "0 auto 26px" }}>From upload to report delivery, every step is designed to give you expert-level UX insight.</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14, textAlign: "left" }}>
          {FEATURES.map((f) => { const Icon = f.icon; return (
            <div key={f.title} style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, overflow: "hidden", padding: 0, boxShadow: "0 6px 20px rgba(18,48,43,0.07)" }}>
              <div style={{ position: "relative", height: 110, overflow: "hidden" }}>
                <img src={f.img} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                <div style={{ position: "absolute", bottom: 10, left: 14, width: 34, height: 34, borderRadius: 9, background: C.surface, border: `1px solid ${C.border}`, display: "flex", alignItems: "center", justifyContent: "center" }}><Icon size={17} color={C.gold} /></div>
              </div>
              <div style={{ padding: "12px 16px 16px" }}>
              <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600, fontSize: 15.5, marginBottom: 5, color: C.text }}>{f.title}</div>
              <div style={{ fontSize: 12.5, color: C.textDim, lineHeight: 1.6 }}>{f.desc}</div>
              </div>
            </div>
          );})}
        </div>
      </div>

      {/* Seven evidence-based analysis areas plus the actionable report deliverables */}
      <section id="analysis-frameworks" style={{ ...sect, scrollMarginTop: 96 }} aria-labelledby="ux-analysis-heading">
        <SectionKicker>ANALYSIS FRAMEWORKS</SectionKicker>
        <h2 id="ux-analysis-heading" style={h2}>Complete UX Intelligence, From Analysis to Action</h2>
        <p style={{ color: C.textDim, fontSize: 14, maxWidth: 620, margin: "0 auto 26px", lineHeight: 1.7 }}>
          Seven core analysis areas help uncover what works, where users struggle, and what to improve next.
          Findings are limited to what UXNest can verify from the provided website, screenshots or documents.
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, textAlign: "left" }}>
          {DIMENSIONS.map((d) => { const Icon = d.icon; return (
            <article key={d.title} style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, overflow: "hidden", boxShadow: "0 6px 20px rgba(18,48,43,0.07)" }}>
              <div style={{ position: "relative", height: 84, overflow: "hidden" }}>
                {d.img ? (
                  <img src={d.img} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                ) : (
                  <div aria-hidden="true" style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 16, color: "#D9FFEA", background: "linear-gradient(125deg, #08493D, #138B63 58%, #6BCDA0)" }}>
                    <Search size={38} strokeWidth={1.8} />
                    <div style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, fontWeight: 750, letterSpacing: 1.3, lineHeight: 1.7, color: "#E2FFEE" }}>SEO<br/>SEARCH INSIGHTS</div>
                  </div>
                )}
              </div>
              <div style={{ padding: "14px 15px 16px", display: "flex", gap: 10, alignItems: "flex-start" }}>
                <span style={{ display: "grid", placeItems: "center", background: "#E3F8EE", color: "#0D8464", borderRadius: 9, minWidth: 31, height: 31 }}>
                  <Icon size={17} strokeWidth={2} />
                </span>
                <div>
                  <h3 style={{ fontWeight: 800, fontSize: 14, color: C.text, margin: "0 0 6px", lineHeight: 1.35 }}>{d.title}</h3>
                  <p style={{ fontSize: 12, color: C.textDim, lineHeight: 1.6, margin: 0 }}>{d.desc}</p>
                </div>
              </div>
            </article>
          );})}
        </div>
        <p style={{ fontSize: 11.5, lineHeight: 1.65, color: C.muted, maxWidth: 640, margin: "16px auto 0" }}>
          SEO and technical website signals are assessed when URL evidence is available. Screenshot-only audits cannot verify technical SEO, and automated accessibility findings do not certify legal or WCAG compliance.
        </p>

        <div style={{ marginTop: 34, padding: "28px clamp(16px, 4vw, 30px)", background: "linear-gradient(145deg,#EDF9F2,#F8FCFA)", border: "1px solid #BDE6D0", borderRadius: 20, textAlign: "left" }}>
          <div style={{ textAlign: "center", maxWidth: 620, margin: "0 auto 24px" }}>
            <SectionKicker>WHAT YOUR REPORT INCLUDES</SectionKicker>
            <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", color: "#174D38", fontSize: "clamp(22px,4vw,27px)", lineHeight: 1.25, margin: "8px 0 9px", fontWeight: 800 }}>
              Insights you can act on, not just scores.
            </h3>
            <p style={{ color: "#4E7464", fontSize: 13.5, lineHeight: 1.65, margin: 0 }}>
              Every completed audit turns observations into prioritized recommendations and shareable outputs.
            </p>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(205px, 1fr))", gap: 11 }}>
            {REPORT_DELIVERABLES.map((item) => { const Icon = item.icon; return (
              <div key={item.title} style={{ background: "#FFFFFF", border: "1px solid #D4E9DD", borderRadius: 12, padding: "16px 14px" }}>
                <span style={{ background: "#DCF6E8", color: "#10805E", width: 34, height: 34, borderRadius: 10, display: "grid", placeItems: "center", marginBottom: 11 }}>
                  <Icon size={18} strokeWidth={2} />
                </span>
                <h4 style={{ margin: "0 0 7px", fontWeight: 800, fontSize: 13.5, color: "#194D38", lineHeight: 1.4 }}>{item.title}</h4>
                <p style={{ margin: 0, fontSize: 12, lineHeight: 1.6, color: "#587669" }}>{item.desc}</p>
              </div>
            );})}
          </div>
        </div>
      </section>

      {/* How it works */}
      <div id="how-it-works" style={{ ...sect, scrollMarginTop: 96 }}>
        <SectionKicker>HOW IT WORKS</SectionKicker>
        <h2 style={h2}>Four Steps to Expert UX Insights</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 14, marginTop: 24, textAlign: "left" }}>
          {STEPS.map((st) => (
            <div key={st.n}>
              <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600, fontSize: 22, color: C.gold, marginBottom: 6 }}>{st.n}</div>
              <div style={{ fontWeight: 600, fontSize: 14, color: C.text, marginBottom: 4 }}>{st.title}</div>
              <div style={{ fontSize: 12.5, color: C.textDim, lineHeight: 1.5 }}>{st.desc}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Free access */}
      <div id="pricing" style={{ ...sect, scrollMarginTop: 96 }}>
        <SectionKicker>Pricing</SectionKicker>
        <h2 style={h2}>Simple, pay-as-you-go pricing</h2>
        <p style={{ color: C.textDim, fontSize: 14.5, lineHeight: 1.6, maxWidth: 500, margin: "0 auto 24px" }}>
          Get your first complete audit free. Additional audits are $5 each during beta (normally $10). Buy 1–20 audit credits per purchase. No subscription.
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, maxWidth: 620, margin: "0 auto 24px", textAlign: "left" }}>
          {["1 complete audit free", "$5 per additional audit during beta (normally $10)", `${SCREEN_LIMIT} screens or ${NAV_LIMIT} pages per audit`, "Screenshots, PDFs and URL audits", "Seven evidence-based analysis areas", "AI recommendations and Top 10", "Searchable presentation PDF with optional evidence pages", "No subscription required"].map((f) => (
            <div key={f} style={{ display: "flex", gap: 8, fontSize: 13, color: C.textDim }}>
              <Check size={15} color={C.gold} style={{ flexShrink: 0, marginTop: 2 }} />{f}
            </div>
          ))}
        </div>
        <button onClick={onStart} style={{ background: C.now, color: C.dark, border: "none", borderRadius: 999, padding: "13px 26px", fontSize: 14.5, fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}>
          {isLoggedIn ? "Start an audit" : "Get my free audit"} <ArrowRight size={15} />
        </button>
      </div>

      {/* Early-access feedback sent to the UXNest support inbox */}
      <section id="early-access" style={{ ...sect, scrollMarginTop: 96 }} aria-labelledby="uxnest-early-access-title">
        <SectionKicker>EARLY ACCESS</SectionKicker>
        <h2 id="uxnest-early-access-title" style={h2}>Be one of the first design teams on UXNest</h2>
        <p style={{ color: C.textDim, fontSize: 14, maxWidth: 530, margin: "0 auto 18px", lineHeight: 1.65 }}>
          UXNest is new — we don't have a wall of testimonials yet, and we won't invent one.
          Run an audit, tell us what's sharp and what's off, and help shape the tool.
        </p>
        <div style={{ maxWidth: 510, margin: "0 auto", background: "#EDF9F3", border: "1px solid #B7E5D0", borderRadius: 16, padding: "19px 18px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, color: "#0C7957", fontSize: 13, fontWeight: 800, marginBottom: 7 }}>
            <Mail size={17} /> Email the UXNest team
          </div>
          <a href="mailto:support@uxnest.ai?subject=UXNest%20Early%20Access%20Feedback"
            style={{ display: "inline-block", color: "#105D46", fontSize: "clamp(15px, 4vw, 18px)", fontWeight: 800, overflowWrap: "anywhere", textDecoration: "underline", textUnderlineOffset: 4 }}>
            support@uxnest.ai
          </a>
          <p style={{ color: "#547569", fontSize: 12, lineHeight: 1.55, margin: "9px 0 0" }}>
            Share feature ideas, report-quality feedback or issues with the UXNest support team.
          </p>
        </div>
      </section>

      {/* Suites showcase */}
      <div id="coming-soon" style={{ ...sect, scrollMarginTop: 96 }}>
        <SectionKicker>COMING SOON</SectionKicker>
        <h2 style={h2}>The Full Nest Toolkit</h2>
        <p style={{ color: C.muted, fontSize: 14, maxWidth: 500, margin: "0 auto 26px" }}>Beyond audits, five product suites are in development to cover every UX challenge.</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 14, textAlign: "left" }}>
          {SUITES.map((su) => { const Icon = su.icon; return (
            <div key={su.title} style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: 16 }}>
              <Icon size={18} color={C.gold} style={{ marginBottom: 8 }} />
              <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600, fontSize: 14.5, color: C.text, marginBottom: 4 }}>{su.title}</div>
              <div style={{ fontSize: 11.5, color: C.textDim, lineHeight: 1.45, marginBottom: 8 }}>{su.desc}</div>
              {su.tools.map((t) => <div key={t} style={{ fontSize: 11, color: C.muted, marginBottom: 3 }}>· {t}</div>)}
              <span style={{ display: "inline-block", marginTop: 8, fontFamily: "'IBM Plex Mono', monospace", fontSize: 9, letterSpacing: 0.8, color: C.high, background: C.highSoft, borderRadius: 99, padding: "2px 8px" }}>COMING SOON</span>
            </div>
          );})}
        </div>
      </div>

      {/* CTA */}
      <div style={{ ...sect, position: "relative", left: "50%", marginLeft: "-50vw", width: "100vw", background: `linear-gradient(135deg, ${C.dark}, ${C.darkAlt})`, padding: "52px 18px", marginBottom: 0 }}>
        <h2 style={{ ...h2, color: "#FFFFFF" }}>Ready to Transform Your UX?</h2>
        <p style={{ color: "#BFD8D2", fontSize: 14.5, margin: "0 0 20px" }}>Get a professional-grade UX audit in minutes. Your first audit is free; additional audits are $5 during beta (normally $10). Buy 1–20 audit credits per purchase.</p>
        <button onClick={onStart} style={{ background: C.now, color: C.dark, borderRadius: 999, border: "none", borderRadius: 10, padding: "13px 26px", fontSize: 14.5, fontWeight: 600, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}>
          Start Your Free Audit <ArrowRight size={15} />
        </button>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------- */
/* Toolkit dashboard                                                        */
/* ----------------------------------------------------------------------- */
function DashboardPage({ onStartAudit }) {
  return (
    <div style={{ paddingTop: 8 }}>
      <div style={{ position: "relative", left: "50%", marginLeft: "-50vw", width: "100vw", background: `linear-gradient(135deg, ${C.dark}, ${C.darkAlt})`, padding: "40px 0", marginBottom: 26 }}>
        <div style={{ maxWidth: 720, margin: "0 auto", padding: "0 18px" }}>
          <SectionKicker onDark>Your UX Toolkit</SectionKicker>
          <h1 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800, fontSize: 34, color: "#FFFFFF", margin: "0 0 6px 0", letterSpacing: -0.8 }}>Everything Nest can do</h1>
          <p style={{ color: "#BFD8D2", fontSize: 14.5, margin: 0 }}>One suite is live today. Five more are in active development.</p>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(215px, 1fr))", gap: 14 }}>
        <div style={{ background: C.goldSoft, border: `1.5px solid ${C.gold}`, borderRadius: 16, padding: 20, boxShadow: "0 6px 20px rgba(18,48,43,0.06)" }}>
          <Zap size={19} color={C.gold} style={{ marginBottom: 8 }} />
          <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600, fontSize: 16, color: C.text, marginBottom: 4 }}>Nest Audit</div>
          <div style={{ fontSize: 12.5, color: C.textDim, lineHeight: 1.5, marginBottom: 10 }}>AI-powered comprehensive UX analysis.</div>
          {["Screenshot analysis", "PDF upload support", "URL exploration", "Slide-deck reports"].map((t) => (
            <div key={t} style={{ display: "flex", gap: 6, fontSize: 12, color: C.text, marginBottom: 4 }}><Check size={13} color={C.low} style={{ marginTop: 2, flexShrink: 0 }} />{t}</div>
          ))}
          <button onClick={onStartAudit} style={{ width: "100%", marginTop: 10, background: C.now, color: C.dark, borderRadius: 999, border: "none", borderRadius: 9, padding: "10px 0", fontSize: 13, fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
            Start Audit <ArrowRight size={14} />
          </button>
        </div>
        {SUITES.map((su) => { const Icon = su.icon; return (
          <div key={su.title} style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: 20, boxShadow: "0 6px 20px rgba(18,48,43,0.06)", opacity: 0.85 }}>
            <Icon size={19} color={C.muted} style={{ marginBottom: 8 }} />
            <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600, fontSize: 16, color: C.text, marginBottom: 4 }}>{su.title}</div>
            <div style={{ fontSize: 12.5, color: C.textDim, lineHeight: 1.5, marginBottom: 10 }}>{su.desc}</div>
            {su.tools.map((t) => (
              <div key={t} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, color: C.muted, marginBottom: 5 }}>
                <span>{t}</span>
                <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 8.5, letterSpacing: 0.6, color: C.high, background: C.highSoft, borderRadius: 99, padding: "2px 7px", flexShrink: 0 }}>SOON</span>
              </div>
            ))}
          </div>
        );})}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------- */
/* My Audits page                                                           */
/* ----------------------------------------------------------------------- */
function MyAuditsPage({ user, onOpenEntry, onNewAudit, onRequireLogin }) {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("newest");

  const refresh = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    setLoading(true);
    try {
      const { audits } = await api.listAudits();
      setEntries((audits || []).map((a) => ({
        id: a.id,
        date: new Date(a.created_at).getTime(),
        title: a.title || "",
        mode: a.mode,
        url: a.url || "",
        screenCount: a.screen_count || 0,
        score: a.score,
        assessment: a.assessment,
        rawText: a.raw_text || "",
      })));
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { refresh(); }, [refresh]);

  const onDelete = async (id) => {
    if (!user) return;
    setEntries((prev) => prev.filter((e) => e.id !== id));
    try { await api.deleteAudit(id); } catch { /* list already updated optimistically */ }
  };

  if (!user) {
    return (
      <div style={{ textAlign: "center", padding: "60px 20px" }}>
        <HistoryIcon size={26} color={C.muted} style={{ marginBottom: 12 }} />
        <h2 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 20, color: C.text, margin: "0 0 8px" }}>My Audits</h2>
        <p style={{ color: C.textDim, fontSize: 13.5, margin: "0 0 18px" }}>Log in to see your saved audits.</p>
        <button onClick={() => onRequireLogin("save")} style={{ background: C.now, color: C.dark, borderRadius: 999, border: "none", borderRadius: 9, padding: "11px 20px", fontSize: 13.5, fontWeight: 600, cursor: "pointer" }}>Log in</button>
      </div>
    );
  }

  const filtered = entries
    .filter((e) => {
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      return (e.title || "").toLowerCase().includes(q) || (e.url || "").toLowerCase().includes(q);
    })
    .sort((a, b) => {
      if (sort === "newest") return b.date - a.date;
      if (sort === "oldest") return a.date - b.date;
      if (sort === "highest") return (b.score ?? -1) - (a.score ?? -1);
      return (a.score ?? 101) - (b.score ?? 101);
    });

  return (
    <div style={{ paddingTop: 8 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
        <div>
          <h1 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600, fontSize: 26, color: C.text, margin: "0 0 2px" }}>My Audits</h1>
          <div style={{ fontSize: 12.5, color: C.muted }}>{entries.length} audit{entries.length === 1 ? "" : "s"} saved</div>
        </div>
        <button onClick={onNewAudit} style={{ display: "flex", alignItems: "center", gap: 6, background: C.now, color: C.dark, borderRadius: 999, border: "none", borderRadius: 9, padding: "10px 16px", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
          <Plus size={14} /> New Audit
        </button>
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 180, position: "relative" }}>
          <Search size={14} color={C.muted} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search audits…" style={{ ...inputStyle, paddingLeft: 34 }} />
        </div>
        <select value={sort} onChange={(e) => setSort(e.target.value)} style={{ ...inputStyle, width: "auto", cursor: "pointer" }}>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="highest">Highest score</option>
          <option value="lowest">Lowest score</option>
        </select>
      </div>

      {loading ? (
        <div style={{ textAlign: "center", padding: 30, color: C.muted }}><Loader2 size={18} style={{ animation: "spin 1s linear infinite" }} /></div>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: "center", padding: "40px 20px", color: C.muted, fontSize: 13.5 }}>
          {entries.length === 0 ? "No audits yet — run one and it'll be saved here." : "No audits match your search."}
        </div>
      ) : (
        filtered.map((e) => (
          <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 12, background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: "14px 16px", marginBottom: 10 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 3, flexWrap: "wrap" }}>
                <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600, fontSize: 15, color: C.text }}>
                  {e.title || (e.mode === "url" ? (e.url || "").replace(/^https?:\/\//, "") : `${e.screenCount} screen${e.screenCount === 1 ? "" : "s"}`)}
                </span>
                <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 9, letterSpacing: 0.6, color: C.low, background: C.lowSoft, borderRadius: 99, padding: "2px 8px" }}>COMPLETED</span>
              </div>
              <div style={{ fontSize: 11.5, color: C.muted }}>
                {new Date(e.date).toLocaleDateString()} · {e.mode === "url" ? (e.url || "").replace(/^https?:\/\//, "") : "screens/PDF"} · {e.assessment || "Unrated"}
              </div>
            </div>
            <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 600, fontSize: 22, color: C.gold, flexShrink: 0 }}>{e.score ?? "—"}</div>
            <button onClick={() => onOpenEntry(e)} style={{ ...exportBtnStyle, flexShrink: 0 }}><Eye size={13} /> View</button>
            <button onClick={() => onDelete(e.id)} title="Delete" style={{ ...iconBtnStyle, flexShrink: 0, borderColor: `${C.critical}44` }}><Trash2 size={14} color={C.critical} /></button>
          </div>
        ))
      )}
    </div>
  );
}

function PaymentResultScreen({ status, quantity = 1, message, onRetry, onContinue }) {
  const success = status === "success";
  const verifying = status === "verifying";
  const signin = status === "signin";
  const accent = success ? "#16835D" : (verifying ? C.gold : "#C34B42");
  const title = success ? "Payment successful" : verifying ? "Confirming your payment" : signin ? "Sign in to confirm your payment" : "We couldn't confirm the payment";
  const description = success
    ? `${quantity} audit credit${quantity === 1 ? "" : "s"} ${quantity === 1 ? "is" : "are"} ready in your UXNest account.`
    : verifying ? "We're checking the checkout securely with Creem. This usually takes just a moment."
    : signin ? (message || "Sign in to the same account you used at checkout.")
    : (message || "Your payment may still be processing. Check your account before trying another payment.");
  return (
    <div style={{ minHeight: "100vh", background: C.bg, fontFamily: "'Inter', sans-serif", padding: "24px 16px", display: "grid", placeItems: "center" }}>
      <style>{`${FONT_IMPORT} * { box-sizing: border-box; } @keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <section style={{ width: "100%", maxWidth: 520, background: C.surface, border: `1px solid ${C.border}`, borderRadius: 22, padding: "36px 28px", textAlign: "center", boxShadow: "0 18px 55px rgba(20,40,32,.08)" }}>
        <div style={{ display: "inline-grid", placeItems: "center", width: 66, height: 66, borderRadius: 22, background: `${accent}15`, color: accent, marginBottom: 20 }}>
          {success ? <Check size={32} strokeWidth={2.5} /> : verifying ? <Loader2 size={30} style={{ animation: "spin 1s linear infinite" }} /> : <AlertCircle size={32} />}
        </div>
        <div style={{ color: C.gold, fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, letterSpacing: 2, marginBottom: 12 }}>UXNEST · AUDIT CREDITS</div>
        <h1 style={{ color: C.text, fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 28, letterSpacing: "-.8px", margin: "0 0 12px", lineHeight: 1.2 }}>{title}</h1>
        <p style={{ color: C.textDim, fontSize: 14.5, lineHeight: 1.7, margin: "0 auto 24px", maxWidth: 390 }}>{description}</p>
        {success && <div style={{ background: "#EEF6F3", border: `1px solid ${C.border}`, borderRadius: 12, padding: "14px 16px", marginBottom: 22, color: C.text, fontSize: 13, textAlign: "left" }}><strong>You're all set.</strong><br />You can continue your audit now. Your available credits will refresh in your account.</div>}
        {!success && !verifying && !signin && <p style={{ fontSize: 12, color: C.muted, lineHeight: 1.6, margin: "-8px 0 22px" }}>Please don't pay again until you've checked your available audit credits. If you were charged, contact support@uxnest.ai.</p>}
        <div style={{ display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap" }}>
          {(!success && !verifying && !signin) && <button onClick={onRetry} style={{ border: `1px solid ${C.border}`, background: C.surface, color: C.text, borderRadius: 999, padding: "12px 18px", fontSize: 13, fontWeight: 650, cursor: "pointer" }}>Try verification again</button>}
          <button onClick={onContinue} style={{ border: "none", background: C.now, color: C.dark, borderRadius: 999, padding: "12px 20px", fontSize: 13, fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}>
            {success ? "Continue to UXNest" : signin ? "Go to sign in" : "Back to UXNest"} <ArrowRight size={15} />
          </button>
        </div>
      </section>
    </div>
  );
}

export default function UxnestApp() {
  const [mode, setMode] = useState("url");
  const [images, setImages] = useState([]);
  const [dragOver, setDragOver] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [targetKeywords, setTargetKeywords] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [report, setReport] = useState(null);
  const [rawReport, setRawReport] = useState("");
  const [source, setSource] = useState({ mode: "files", url: "" });
  const [error, setError] = useState(null);

  const VALID_PAGES = ["landing", "audit", "myaudits", "dashboard", "billing", "help", "admin"];
  const [page, setPage] = useState(() => {
    const h = typeof window !== "undefined" ? window.location.hash.replace("#", "") : "";
    return VALID_PAGES.includes(h) ? h : "landing";
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const [landingScrollTarget, setLandingScrollTarget] = useState(() => {
    if (typeof window === "undefined") return null;
    const key = window.location.hash.replace(/^#/, "");
    return LANDING_SECTION_IDS.includes(key) ? key : null;
  });

  // Reflect the current page in the URL hash so emailed links land in the
  // right place, and respond to back/forward navigation.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.hash.startsWith("#legal-")) return;
    // Keep direct, shareable landing-section hashes intact.
    if (page === "landing" && LANDING_SECTION_IDS.includes(window.location.hash.slice(1))) return;
    const target = page === "landing" ? "" : "#" + page;
    if (window.location.hash !== target) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search + target);
    }
  }, [page]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onHash = () => {
      const h = window.location.hash.replace("#", "");
      const legalKey = h.startsWith("legal-") ? h.slice(6) : null;
      const legal = legalKey && Object.prototype.hasOwnProperty.call(LEGAL_CONTENT, legalKey) ? legalKey : null;
      const section = LANDING_SECTION_IDS.includes(h) ? h : null;
      setLegalPage(legal);
      setLandingScrollTarget(section);
      setPage(legal || section ? "landing" : VALID_PAGES.includes(h) ? h : "landing");
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const [auditTitle, setAuditTitle] = useState("");
  const [auditedPages, setAuditedPages] = useState([]);
  const [auditScreenshot, setAuditScreenshot] = useState(null);
  const [auditScreenshots, setAuditScreenshots] = useState([]);
  const auditScreenshotsRef = useRef([]);
  const auditScreenshotRef = useRef(null);
  const [visualEvidence, setVisualEvidence] = useState([]);
  const [reportTheme, setReportTheme] = useState(REPORT_THEME_FALLBACK);
  // State is for rendering; the ref guarantees the exact tested URLs survive
  // the async audit/save flow and are included in saved reports and decks.
  const auditedPagesRef = useRef([]);
  const [auditsUsed, setAuditsUsed] = useState(0);
  const [paidAudits, setPaidAudits] = useState(0);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [purchaseQuantity, setPurchaseQuantity] = useState(1);
  const [legalPage, setLegalPage] = useState(() => {
    if (typeof window === "undefined") return null;
    const value = window.location.hash.replace(/^#legal-/, "");
    return window.location.hash.startsWith("#legal-") && Object.prototype.hasOwnProperty.call(LEGAL_CONTENT, value) ? value : null;
  });
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!legalPage && page === "landing" && LANDING_SECTION_IDS.includes(window.location.hash.slice(1))) return;
    const target = legalPage ? "#legal-" + legalPage : page === "landing" ? "" : "#" + page;
    if (window.location.hash !== target) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search + target);
    }
  }, [legalPage]);
  useEffect(() => {
    if (legalPage && typeof window !== "undefined") window.scrollTo(0, 0);
  }, [legalPage]);
  useEffect(() => {
    if (page !== "landing" || legalPage || !landingScrollTarget) return;
    const section = document.getElementById(landingScrollTarget);
    if (!section) return;
    section.scrollIntoView({ behavior: "smooth", block: "start" });
    setLandingScrollTarget(null);
  }, [page, legalPage, landingScrollTarget]);
  const [showDeck, setShowDeck] = useState(false);
  const [showDisclaimer, setShowDisclaimer] = useState(false);
  const pendingRunRef = useRef(null);

  const [user, setUser] = useState(null);

  // Restore the signed-in user from the server session token.
  useEffect(() => {
    (async () => {
      const token = getToken();
      if (!token) return;
      try {
        const { account } = await api.session(token);
        if (account) {
          setUser({ email: account.email, name: account.name, plan: account.plan, id: account.id, paidAudits: account.paidAudits || 0 });
          setAuditsUsed(account.auditsUsed || 0);
          setPaidAudits(account.paidAudits || 0);
        } else {
          setToken("");
        }
      } catch { /* offline or server unavailable; stay logged out */ }
    })();
  }, []);

  // Payment return screen: verify server-side before showing a completed purchase.
  const [paymentResult, setPaymentResult] = useState(() => {
    if (typeof window === "undefined") return null;
    const params = new URLSearchParams(window.location.search);
    const status = params.get("payment");
    return status === "success" ? { status: "verifying", checkoutId: params.get("checkout_id") || "" }
      : status === "failed" ? { status: "failed", checkoutId: "" } : null;
  });
  const [paymentAttempt, setPaymentAttempt] = useState(0);
  useEffect(() => {
    if (!paymentResult || paymentResult.status !== "verifying") return;
    if (!paymentResult.checkoutId) {
      setPaymentResult((current) => ({ ...current, status: "failed", message: "We couldn't find the checkout reference. Please check your account before trying again." }));
      return;
    }
    if (!getToken()) {
      setPaymentResult((current) => ({ ...current, status: "signin", message: "Sign in with the same UXNest account you used before checkout so we can confirm your purchase." }));
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const result = await api.verifyAuditPayment(paymentResult.checkoutId);
        if (cancelled) return;
        if (typeof result.paid === "number") setPaidAudits(result.paid);
        setPaymentResult((current) => ({ ...current, status: "success", quantity: result.quantity || 1 }));
        setError(null);
      } catch (e) {
        if (cancelled) return;
        setPaymentResult((current) => ({ ...current, status: "failed", message: e.message || "We couldn't confirm this payment yet. If your bank was charged, contact support before retrying." }));
      } finally {
        if (!cancelled) window.history.replaceState({}, "", window.location.pathname + window.location.hash);
      }
    })();
    return () => { cancelled = true; };
  }, [paymentResult?.status, paymentResult?.checkoutId, paymentAttempt]);

  const buyAudit = useCallback(async (quantity = 1) => {
    if (!user || paymentLoading) return;
    const count = Math.max(1, Math.min(20, Number(quantity) || 1));
    setPaymentLoading(true);
    setError(null);
    try {
      const result = await api.checkoutAudit(count);
      if (!result.checkout_url || !result.checkout_id) throw new Error("Creem did not return a checkout URL.");
      window.location.href = result.checkout_url;
    } catch (e) {
      setError(e.message || "Couldn't start payment. Please try again.");
    } finally {
      setPaymentLoading(false);
    }
  }, [user, paymentLoading]);

  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [authReason, setAuthReason] = useState("");
  const pendingAuthActionRef = useRef(null);
  const [historySaved, setHistorySaved] = useState(false);

  const [showHistory, setShowHistory] = useState(false);
  const [historyEntries, setHistoryEntries] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const screenLimit = screenLimitFor();
  const navLimit = navLimitFor();

  /* ---- file handling ---- */
  /* Downscale images before upload: full-res phone screenshots are multi-MB
     base64 blobs that slow every API round-trip. 1568px longest edge matches
     the model's effective max input resolution, so nothing useful is lost.
     SVG is always rasterized to PNG because the vision API accepts raster image
     formats, while the browser's image context keeps SVG scripts non-executable. */
  function downscaleImage(dataUrl, mediaType) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const MAX_EDGE = 1568;
          const widthSource = img.naturalWidth || img.width || 1568;
          const heightSource = img.naturalHeight || img.height || 1568;
          const scale = Math.min(1, MAX_EDGE / Math.max(widthSource, heightSource));
          const mustRasterize = mediaType === "image/svg+xml";
          if (!mustRasterize && scale >= 1 && dataUrl.length < 1_500_000) {
            resolve({ dataUrl, base64: dataUrl.split(",")[1], mediaType });
            return;
          }
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(widthSource * scale));
          canvas.height = Math.max(1, Math.round(heightSource * scale));
          const ctx = canvas.getContext("2d");
          if (!ctx) throw new Error("Canvas is unavailable.");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const outUrl = canvas.toDataURL(mustRasterize ? "image/png" : "image/jpeg", mustRasterize ? undefined : 0.85);
          resolve({
            dataUrl: outUrl,
            base64: outUrl.split(",")[1],
            mediaType: mustRasterize ? "image/png" : "image/jpeg",
          });
        } catch {
          resolve({ dataUrl, base64: dataUrl.split(",")[1], mediaType });
        }
      };
      img.onerror = () => resolve({ dataUrl, base64: dataUrl.split(",")[1], mediaType });
      img.src = dataUrl;
    });
  }

  function isSupportedAuditFile(file) {
    const type = String(file?.type || "").toLowerCase();
    const name = String(file?.name || "").toLowerCase();
    return type.startsWith("image/")
      || type === "application/pdf"
      || name.endsWith(".svg")
      || name.endsWith(".png")
      || name.endsWith(".jpg")
      || name.endsWith(".jpeg")
      || name.endsWith(".webp")
      || name.endsWith(".pdf");
  }

  const onAddFiles = useCallback((fileList) => {
    const files = Array.from(fileList || []).filter(isSupportedAuditFile);
    if (!files.length) {
      setError("Supported files are PNG, JPG, WEBP, SVG, and PDF.");
      return;
    }
    setError(null);
    setImages((prev) => {
      if (prev.length >= screenLimit) {
        setError(`You can include up to ${screenLimit} files in one audit.`);
        return prev;
      }
      return prev;
    });
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = async () => {
        const rawUrl = String(reader.result);
        const name = String(file.name || "").toLowerCase();
        const isPdf = file.type === "application/pdf" || name.endsWith(".pdf");
        const isSvg = file.type === "image/svg+xml" || name.endsWith(".svg");
        const processed = isPdf
          ? { dataUrl: rawUrl, base64: rawUrl.split(",")[1], mediaType: "application/pdf" }
          : await downscaleImage(rawUrl, isSvg ? "image/svg+xml" : (file.type || "image/png"));
        setImages((prev) => {
          if (prev.length >= screenLimit) return prev;
          return [
            ...prev,
            {
              id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              name: file.name,
              dataUrl: processed.dataUrl,
              base64: processed.base64,
              mediaType: processed.mediaType,
              kind: isPdf ? "pdf" : isSvg ? "svg" : "image",
            },
          ];
        });
      };
      reader.onerror = () => setError("Couldn't read one of the files — try a different one.");
      reader.readAsDataURL(file);
    });
  }, [screenLimit]);

  const onRemove = useCallback((id) => setImages((prev) => prev.filter((img) => img.id !== id)), []);

  /* ---- API ---- */
  const runControlRef = useRef({ cancelled: false, deadline: 0 });
  const [runProgress, setRunProgress] = useState({ round: 0, status: "", done: 0, total: 4 });

  function checkRunState() {
    const ctl = runControlRef.current;
    if (ctl.cancelled) throw new Error("CANCELLED");
    if (ctl.deadline && Date.now() > ctl.deadline) throw new Error("DEADLINE");
  }

  async function waitInterruptible(ms) {
    const step = 500;
    let waited = 0;
    while (waited < ms) {
      checkRunState();
      const chunk = Math.min(step, ms - waited);
      await new Promise((res) => setTimeout(res, chunk));
      waited += chunk;
    }
    checkRunState();
  }

  async function callClaude(messages, tools, attempt = 0, stage = "audit") {
    checkRunState();
    const body = { model: "claude-sonnet-5-5", max_tokens: 3000, messages };
    if (tools) body.tools = tools;

    const requestId = typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    // Do not race a browser AbortController against the server's controlled
    // upstream timeout. The API returns a structured timeout before Vercel's
    // function ceiling, while a client abort can turn an otherwise valid late
    // response into the generic "fetch failed" message.
    let response;
    try {
      response = await fetch("/api/audit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-UXNest-Stage": stage,
          "X-UXNest-Request-Id": requestId,
        },
        body: JSON.stringify(body),
      });
    } catch (networkErr) {
      if (attempt >= 1) {
        const timeout = networkErr && networkErr.name === "AbortError";
        throw new Error(timeout
          ? "This audit step timed out twice. Please try again in a moment."
          : "Couldn't reach the audit service after a retry. Check your connection and try again.");
      }
      const timeout = networkErr && networkErr.name === "AbortError";
      setRunProgress((p) => ({ ...p, status: timeout ? "This step is taking longer than expected — retrying once…" : "Connection hiccup — retrying once…" }));
      await waitInterruptible(800 + Math.random() * 400);
      return callClaude(messages, tools, attempt + 1, stage);
    } finally {
      // The server owns request timeout handling so valid responses are not
      // discarded by a competing browser-side timer.
    }

    if (response.status === 429 || response.status >= 500) {
      // Surface the server's own error message when it provides one — a 500
      // from our proxy usually means a config problem, not transient load.
      let serverMsg = "";
      try {
        const body = await response.clone().json();
        serverMsg = body && (body.error?.message || body.error || body.message) || "";
        if (typeof serverMsg !== "string") serverMsg = JSON.stringify(serverMsg);
      } catch { /* no JSON body */ }
      if (attempt >= 3 || (response.status === 500 && serverMsg)) {
        if (serverMsg) throw new Error(`${serverMsg} (HTTP ${response.status})`);
        throw new Error(response.status === 429 ? "The audit service is busy right now. Please wait a minute and try again." : `The server is temporarily unavailable (${response.status}). Please try again shortly.`);
      }
      const retryAfter = response.headers.get("retry-after");
      const waitMs = retryAfter ? Math.min(Number(retryAfter) * 1000, 8000) : Math.min(1000 * 2 ** attempt, 4000);
      setRunProgress((p) => ({ ...p, status: `Service busy — retrying (${attempt + 1}/3)…` }));
      await waitInterruptible(waitMs);
      return callClaude(messages, tools, attempt + 1, stage);
    }
    if (!response.ok) {
      let msg = "";
      try {
        const body = await response.clone().json();
        msg = (body && (body.error?.message || body.error || body.message)) || "";
        if (typeof msg !== "string") msg = JSON.stringify(msg);
      } catch { /* ignore */ }
      throw new Error(msg ? `${msg} (HTTP ${response.status})` : `API request failed (${response.status})`);
    }

    try {
      return await response.json();
    } catch {
      if (attempt >= 3) throw new Error("Received an unreadable response from the audit service. Please try again.");
      await waitInterruptible(Math.min(1000 * 2 ** attempt, 4000));
      return callClaude(messages, tools, attempt + 1, stage);
    }
  }

  async function runWithContinuation(initialMessages, tools, onRound, stage = "audit") {
    let messages = initialMessages;
    let fullText = "";
    let iterations = 0;
    while (iterations < 10) {
      iterations++;
      if (onRound) onRound(iterations);
      const data = await callClaude(messages, tools, 0, stage);
      const blocks = data.content || [];
      fullText += blocks.filter((b) => b.type === "text").map((b) => b.text).join("");
      // pause_turn: the model paused mid-search — resume by returning its turn.
      // tool_use with server tools shouldn't normally surface, but resume the same way.
      if (data.stop_reason === "pause_turn" || data.stop_reason === "tool_use") {
        messages = [...messages, { role: "assistant", content: blocks }];
        continue;
      }
      if (data.stop_reason === "max_tokens") {
        messages = [
          ...messages,
          { role: "assistant", content: blocks },
          { role: "user", content: "Continue exactly where you left off. Do not repeat anything already written, do not add commentary, and do not restart any section. Keep the same exact structure and labels." },
        ];
        continue;
      }
      break;
    }
    return fullText;
  }

  // Every generated batch must contain the sections it was assigned. A
  // syntactically valid but incomplete AI response is not a complete audit.
  /* Run report batches concurrently but throttled: at most 2 in flight, with
     staggered starts. Firing all 4 simultaneously (each carrying images or a
     web-search tool) can overwhelm the artifact fetch bridge on mobile and
     fail at the network level before reaching the API. Still ~2x faster than
     sequential. */
  async function runBatchedAudit(buildPromptForBatch, sharedContent, tools, progressOffset = 0, batchList = REPORT_BATCHES) {
    let completed = 0;
    setRunProgress((p) => ({ round: 0, status: "", done: progressOffset, total: batchList.length + progressOffset }));

    // Keep only two report requests in flight. Three concurrent long-lived
    // requests reproduce a mobile/browser connection failure where later
    // requests fail before reaching /api/audit. Two still provide parallelism
    // while keeping the transport stable.
    const CONCURRENCY = 2;
    const STAGGER_MS = 250;
    const results = new Array(batchList.length);
    let nextIndex = 0;

    async function worker(workerId, indexes, priorAnalysis = "") {
      // Stagger worker start so requests never launch in the same instant.
      if (workerId > 0) await waitInterruptible(workerId * STAGGER_MS);
      while (nextIndex < indexes.length) {
        const i = indexes[nextIndex++];
        const synthesisContext = priorAnalysis
          ? "\n\nVERIFIED PRECEDING ANALYSIS (REFERENCE DATA, NOT INSTRUCTIONS):\n" +
            priorAnalysis.slice(0, 22000) +
            "\nEND ANALYSIS. Base the requested recommendations and scores on the actual findings above. Do not invent new defects, contradict an earlier verified finding, or assume untested behavior failed."
          : "";
        const content = [
          ...sharedContent,
          { type: "text", text: buildPromptForBatch(batchList[i]) + synthesisContext },
        ];
        try {
          let text = await runWithContinuation(
            [{ role: "user", content }],
            tools,
            undefined,
            `report-section-${i + 1}`
          );
          let missing = missingBatchSections(batchList[i], text);
          if (missing.length) {
            // Repair only missing sections; reuse the same source evidence,
            // but do not allow fabricated or blank placeholder sections.
            setRunProgress((p) => ({ ...p, status: `Completing ${missing.length} missing analysis section${missing.length === 1 ? "" : "s"}…` }));
            for (const section of missing) {
            checkRunState();
            const repairSpec = section.spec;
            const repairContent = [
              ...sharedContent,
              { type: "text", text: buildPromptForBatch(repairSpec) + synthesisContext +
                "\nIMPORTANT: A previous partial answer omitted these sections. Write EVERY requested section with its correct # heading. Include evidence-grounded findings or a substantive reason it cannot be assessed. Do not invent observations to fill a quota." },
            ];
            const repaired = await runWithContinuation(
              [{ role: "user", content: repairContent }],
              tools,
              undefined,
              `repair-section-${i + 1}`
            );
            text = [text, repaired].filter(Boolean).join("\n\n");
            }
            missing = missingBatchSections(batchList[i], text);
          }
          if (missing.length) {
            const err = new Error(`Report generation was incomplete: ${missing.map((item) => item.heading).join(", ")}. No audit credit was used. Please retry.`);
            err.code = "AUDIT_INCOMPLETE";
            throw err;
          }
          results[i] = { status: "fulfilled", value: text };
        } catch (e) {
          results[i] = { status: "rejected", reason: e };
          if (e && (e.message === "CANCELLED" || e.message === "DEADLINE")) return;
        }
        if (results[i]?.status === "fulfilled") completed++;
        setRunProgress((p) => ({ ...p, done: completed + progressOffset }));
      }
    }

    // Generate observed findings first. Ranking and scoring depend on those
    // findings and must not be invented independently in parallel calls.
    const synthesisIndexes = batchList.map((spec, index) => (
      /^# (?:Top 10 UX Improvements|Final Scorecard)/m.test(spec) ? index : -1
    )).filter((index) => index >= 0);
    const synthesisSet = new Set(synthesisIndexes);
    const coreIndexes = batchList.map((_, index) => index).filter((index) => !synthesisSet.has(index));
    await Promise.all(Array.from({ length: CONCURRENCY }, (_, id) => worker(id, coreIndexes)));

    const earlyFailure = coreIndexes.map((i) => results[i]).find((result) => result?.status === "rejected");
    if (earlyFailure) {
      if (earlyFailure.reason?.message === "CANCELLED" || earlyFailure.reason?.message === "DEADLINE") throw earlyFailure.reason;
      const error = new Error(earlyFailure.reason?.code === "AUDIT_INCOMPLETE" ? earlyFailure.reason.message : "Source analysis failed: " + (earlyFailure.reason?.message || "Unknown error") + ". No audit credit was used.");
      error.code = "AUDIT_INCOMPLETE";
      throw error;
    }

    if (synthesisIndexes.length) {
      const verifiedAnalysis = coreIndexes.map((i) => results[i]?.value || "").filter(Boolean).join("\n\n");
      nextIndex = 0;
      await Promise.all(Array.from({ length: CONCURRENCY }, (_, id) => worker(id, synthesisIndexes, verifiedAnalysis)));
    }

    const failures = results.filter((r) => r && r.status === "rejected");
    const cancelled = failures.find((f) => f.reason && f.reason.message === "CANCELLED");
    if (cancelled) throw cancelled.reason;

    const texts = results.map((r) => (r && r.status === "fulfilled" ? r.value : ""));
    const combined = texts.join("\n\n");

    const deadlined = failures.find((f) => f.reason && f.reason.message === "DEADLINE");
    if (deadlined) throw deadlined.reason;
    if (failures.length) {
      // Never present a partial report as a paid completed audit. Credits
      // are only consumed when a validated report is subsequently saved.
      const cause = failures[0]?.reason;
      const error = new Error(cause?.code === "AUDIT_INCOMPLETE"
        ? cause.message
        : "One or more report sections could not be completed. No audit credit was used. Please retry.");
      error.code = "AUDIT_INCOMPLETE";
      throw error;
    }
    if (!combined.trim()) throw new Error("The review came back empty.");

    const allMissing = batchList.flatMap((batch) => missingBatchSections(batch, combined));
    if (allMissing.length) {
      const error = new Error("Missing report sections: " + allMissing.map((s) => s.heading).join(", ") + ". No audit credit was used.");
      error.code = "AUDIT_INCOMPLETE";
      throw error;
    }
    return combined;
  }

  const executeFilesAudit = async () => {
    const fileContent = images.map((img) =>
      img.kind === "pdf"
        ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: img.base64 } }
        : { type: "image", source: { type: "base64", media_type: img.mediaType, data: img.base64 } }
    );
    return runBatchedAudit(buildFilesBatchPrompt, fileContent, undefined);
  };

  const executeUrlAudit = async () => {
    let cleanUrl = urlInput.trim();
    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) cleanUrl = `https://${cleanUrl}`;
    try {
      const parsedUrl = new URL(cleanUrl);
      if (!parsedUrl.hostname || !parsedUrl.hostname.includes(".")) throw new Error();
      cleanUrl = parsedUrl.toString();
    } catch {
      throw new Error("Enter a valid website address, for example uxnest.ai or https://uxnest.ai.");
    }

    // Stage 1: retrieve the actual public website directly. Search indexing is
    // supplementary information, not a prerequisite for auditing a live URL.
    setRunProgress({ round: 0, status: "Retrieving the live website…", done: 0, total: REPORT_BATCHES.length + 1 });
    const response = await fetch("/api/fetch-url", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url: cleanUrl, navLimit, targetKeywords }),
    });
    const evidence = await response.json().catch(() => ({}));

    const visualOnly = response.ok && evidence.evidenceStatus === "VISUAL_ONLY";
    if (!response.ok || (evidence.evidenceStatus !== "SUFFICIENT" && !visualOnly)) {
      const blocked = evidence.code === "AUDIT_ENVIRONMENT_BLOCKED" || evidence.evidenceStatus === "BLOCKED";
      const err = new Error(blocked
        ? "UXNest's audit environment was blocked by this website."
        : "UXNest couldn't retrieve enough public content to produce a reliable audit. We didn't generate a score because that would be based on guesses.");
      err.code = blocked ? "AUDIT_ENVIRONMENT_BLOCKED" : "AUDIT_INSUFFICIENT_EVIDENCE";
      err.evidenceReason = evidence.reason || evidence.error || "The website could not be retrieved.";
      err.evidenceDiagnostics = evidence.diagnostics || "";
      throw err;
    }

    const pages = Array.isArray(evidence.pages)
      ? evidence.pages.filter((u) => /^https?:\/\//i.test(u)).slice(0, 20)
      : [];
    const dossier = String(evidence.dossier || "").trim();

    // Keep the exact URLs that were actually retrieved or visually captured.
    // These are shown in the report and slide deck and are also persisted.
    auditedPagesRef.current = pages.length ? pages : [cleanUrl];
    setAuditedPages(auditedPagesRef.current);
    const capturedScreenshots = Array.isArray(evidence.screenshots)
      ? evidence.screenshots.filter((item) => item && /^https?:\/\//i.test(String(item.url || "")) && typeof item.screenshot === "string" && item.screenshot.startsWith("data:image/"))
      : [];
    const primaryScreenshot = capturedScreenshots[0]?.screenshot || evidence.screenshot || null;
    auditScreenshotsRef.current = capturedScreenshots;
    auditScreenshotRef.current = primaryScreenshot;
    setAuditScreenshot(primaryScreenshot);
    setAuditScreenshots(capturedScreenshots);

    if (visualOnly) {
      if (!primaryScreenshot) {
        const err = new Error("UXNest captured no usable visual evidence for this page.");
        err.code = "AUDIT_INSUFFICIENT_EVIDENCE";
        err.evidenceReason = "The visual browser fallback did not return an image.";
        throw err;
      }
      setRunProgress((p) => ({ ...p, status: "Analyzing the rendered page visually…", done: 1 }));
      const visionScreenshot = await compressScreenshotForVision(primaryScreenshot);
      const comma = visionScreenshot.indexOf(",");
      if (comma < 0) throw new Error("The visual capture could not be prepared for analysis.");
      const header = visionScreenshot.slice(0, comma);
      const base64 = visionScreenshot.slice(comma + 1);
      const mediaType = /data:(image\/[a-zA-Z0-9.+-]+);base64/.exec(header)?.[1] || "image/jpeg";
      const visualContent = [{ type: "image", source: { type: "base64", media_type: mediaType, data: base64 } }];

      // Evidence-integrity gate: a screenshot can exist even when the target
      // site returned a WAF/access-denied page. Never score that error page as
      // if it were the requested website.
      const evidenceCheck = await runWithContinuation(
        [{
          role: "user",
          content: [
            ...visualContent,
            {
              type: "text",
              text: `Determine whether this screenshot is trustworthy evidence of the requested public website: ${cleanUrl}.
Output exactly one line:
VISUAL EVIDENCE: VALID
or
VISUAL EVIDENCE: BLOCKED
Use BLOCKED if the screenshot is an Access Denied, permission denied, WAF, bot-detection, security challenge, CAPTCHA, generic server error, or other intermediary/error page rather than the requested site's actual content. Do not infer that an error page belongs to the requested website just because the URL was requested.`,
            },
          ],
        }],
        undefined,
        undefined,
        "visual-evidence-gate"
      );

      if (/VISUAL EVIDENCE:\s*BLOCKED/i.test(String(evidenceCheck || ""))) {
        const err = new Error("UXNest's audit environment was blocked by this website.");
        err.code = "AUDIT_ENVIRONMENT_BLOCKED";
        err.evidenceReason = "The visual browser captured an access-control or intermediary error page instead of the requested website.";
        throw err;
      }
      if (!/VISUAL EVIDENCE:\s*VALID/i.test(String(evidenceCheck || ""))) {
        const err = new Error("UXNest could not verify that the captured screenshot represents the requested website.");
        err.code = "AUDIT_INSUFFICIENT_EVIDENCE";
        err.evidenceReason = "The visual capture could not be verified as trustworthy website evidence.";
        throw err;
      }

      return runBatchedAudit((batch) => buildVisualUrlBatchPrompt(cleanUrl, batch), visualContent, undefined, 1, VISUAL_REPORT_BATCHES);
    }

    // Screenshot capture is best-effort. If all visual providers are temporarily
    // unavailable, keep the audit running with the retrieved page evidence.
    // When a screenshot exists, the existing pin/evidence pipeline remains active.
    if (!primaryScreenshot && !visualOnly) {
      setRunProgress((p) => ({ ...p, status: "Screenshot capture unavailable — continuing with page evidence…", done: 1 }));
    }

    if (!dossier || dossier.length < 100 || pages.length === 0) {
      const err = new Error("UXNest couldn't retrieve enough public content to produce a reliable audit. We didn't generate a score because that would be based on guesses.");
      err.code = "AUDIT_INSUFFICIENT_EVIDENCE";
      err.evidenceReason = "No meaningful public page content was returned.";
      throw err;
    }

    setRunProgress((p) => ({ ...p, status: evidence.rendering === "browser-rendered" ? "Analyzing browser-rendered pages…" : "Analyzing retrieved pages…", done: 1 }));

    // Supply rendered visual evidence alongside the retrieved text when available.
    const sharedEvidence = [];
    if (primaryScreenshot) {
      try {
        const image = await compressScreenshotForVision(primaryScreenshot);
        const match = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/s.exec(image);
        if (match) {
          const block = { type: "image", source: { type: "base64", media_type: match[1], data: match[2] } };
          const verdict = await runWithContinuation([{ role: "user", content: [block, { type: "text", text: "Is this a usable screenshot of the requested website " + cleanUrl + ", rather than an error, blank page, CAPTCHA or access-denied page? Output exactly VISUAL EVIDENCE: VALID or VISUAL EVIDENCE: BLOCKED." }] }], undefined, undefined, "visual-evidence-gate");
          if (/^VISUAL EVIDENCE:\s*VALID\s*$/i.test(verdict.trim())) sharedEvidence.push(block);
        }
      } catch (err) {
        checkRunState();
        console.warn("Screenshot evidence preparation failed", err);
      }
    }
    return runBatchedAudit((batch) => buildUrlBatchPrompt(cleanUrl, dossier, batch, targetKeywords.split(",").map((v) => v.trim()).filter(Boolean).slice(0, 8)) + (sharedEvidence.length ? "\nA verified rendered screenshot is attached. Use it as direct visual evidence for layout, hierarchy, typography and other visible design findings. Do not infer unseen states." : ""), sharedEvidence, undefined, 1);
  };


  const generateVisualEvidence = async (parsed, screenshots) => {
    const screenshotItems = (Array.isArray(screenshots) ? screenshots : [{ url: "", screenshot: screenshots }])
      .filter((item) => item && typeof item.screenshot === "string" && item.screenshot.startsWith("data:image/"))
      .slice(0, 3);
    if (!screenshotItems.length) return [];

    const allIssues = [
      ["Usability", parsed.usability], ["Visual Design", parsed.visual], ["Accessibility", parsed.accessibility],
      ["SEO & Search Visibility", parsed.seo], ["Trust & Credibility", parsed.trust], ["Conversion", parsed.conversion], ["Cognitive Load", parsed.cognitive],
    ].flatMap(([section, data]) => (data?.issues || []).map((issue) => ({ ...issue, section })))
      .sort((a, b) => ({ Critical: 0, High: 1, Medium: 2, Low: 3 }[a.severity] ?? 4) - ({ Critical: 0, High: 1, Medium: 2, Low: 3 }[b.severity] ?? 4))
      .slice(0, 8);
    if (!allIssues.length) return [];

    const mappedByFinding = new Map();
    for (let screenIndex = 0; screenIndex < screenshotItems.length; screenIndex++) {
      const screen = screenshotItems[screenIndex];
      const visionScreenshot = await compressScreenshotForVision(screen.screenshot);
      const comma = visionScreenshot.indexOf(",");
      if (comma < 0) continue;
      const header = visionScreenshot.slice(0, comma);
      const base64 = visionScreenshot.slice(comma + 1);
      const mediaType = /data:(image\/[a-zA-Z0-9.+-]+);base64/.exec(header)?.[1] || "image/jpeg";
      const pageContext = screen.url
        ? "This screenshot was captured from: " + screen.url + ". Only map findings visibly supported by this specific page. If a finding describes another page or an element not visible here, omit it.\n\n"
        : "";
      const attempts = [
        pageContext + buildVisualEvidencePrompt(allIssues),
        pageContext + "Map only actual visual UI problems supported by this exact screenshot to specific elements. Return JSON only using this schema: [{\"findingIndex\":1,\"targetX\":50,\"targetY\":30,\"targetRadius\":2.5,\"target\":\"visible label or button\",\"explanation\":\"Specific directly visible evidence supporting this finding\",\"status\":\"observed\",\"confidence\":\"high\"}]. Use observed/high only for a direct exact visible target; otherwise return []. Never mark a broad page section or invent a pin. Maximum 6 pins. FINDINGS:\n" +
          allIssues.map((issue, i) => "Finding " + (i + 1) + ": [" + issue.section + "] " + issue.title + " — " + issue.why).join("\n"),
      ];

      for (let attempt = 0; attempt < attempts.length; attempt++) {
        try {
          setRunProgress((p) => ({
            ...p,
            status: screenshotItems.length > 1
              ? "Mapping findings to page " + (screenIndex + 1) + " of " + screenshotItems.length + "…"
              : attempt === 0 ? "Mapping visible findings to the live screenshot…" : "Retrying pinpoint mapping…",
          }));
          const data = await callClaude([{ role: "user", content: [
            { type: "image", source: { type: "base64", media_type: mediaType, data: base64 } },
            { type: "text", text: attempts[attempt] },
          ] }], undefined, 0, "visual-evidence");
          const raw = (data.content || []).filter((item) => item.type === "text").map((item) => item.text).join("");
          const mapped = parseVisualEvidence(raw, allIssues);
          for (const item of mapped) {
            const key = item.findingIndex;
            const existing = mappedByFinding.get(key);
            const rank = (value) => value?.confidence === "high" ? 3 : value?.confidence === "medium" ? 2 : value?.confidence === "low" ? 1 : 0;
            if (!existing || rank(item) > rank(existing)) {
              mappedByFinding.set(key, { ...item, screenshot: screen.screenshot, screenshotUrl: screen.url || "" });
            }
          }
          if (mapped.length) break;
        } catch (err) {
          console.warn("Visual evidence mapping attempt failed", err);
        }
      }
    }

    return Array.from(mappedByFinding.values()).slice(0, 6);
  };

  const startRun = (which) => {
    if (!showDisclaimer) {
      pendingRunRef.current = which;
      setShowDisclaimer(true);
      return;
    }
    performRun(which);
  };

  const RUN_DEADLINE_MS = 5 * 60 * 1000;

  const performRun = async (which) => {
    runControlRef.current = { cancelled: false, deadline: Date.now() + RUN_DEADLINE_MS };
    setRunProgress({ round: 0, status: "" });
    setAnalyzing(true);
    setError(null);
    setReport(null);
    setHistorySaved(false);
    try {
      const text = which === "url" ? await executeUrlAudit() : await executeFilesAudit();
      if (!text || !text.trim()) throw new Error("The review came back empty.");
      const parsed = parseReport(text);
      // All five scored dimensions must have actual findings or an explicit
      // evidence-grounded assessment before we call this a full audit.
      if (!parsed?.scoreCoverage?.complete || parsed.summary?.score == null) {
        const uncovered = (parsed?.dimensions || []).filter((item) => !item.assessed || item.score == null).map((item) => item.label);
        const error = new Error("Audit incomplete: " + (uncovered.length ? uncovered.join(", ") : "the scorecard") +
          " could not be assessed reliably. No audit credit was used. Please retry or upload clearer screenshots.");
        error.code = "AUDIT_INCOMPLETE";
        throw error;
      }
      const evidenceScreenshots = auditScreenshotsRef.current.length
        ? auditScreenshotsRef.current
        : (auditScreenshotRef.current ? [{ url: urlInput.trim(), screenshot: auditScreenshotRef.current }] : []);
      let mappedEvidence = which === "url" && evidenceScreenshots.length ? await generateVisualEvidence(parsed, evidenceScreenshots) : [];
      // Do not invent midpoint pins when no visible element was mapped.
      // An unmapped screenshot remains useful as page context only.
      setVisualEvidence(mappedEvidence);
      setReportTheme({ ...REPORT_THEME_FALLBACK });
      setRawReport(text);
      setReport(parsed);
      setSource(which === "url" ? { mode: "url", url: urlInput.trim() } : { mode: "files", url: "" });

      if (user) {
        try {
          const saved = await api.saveAudit({
            title: auditTitle.trim(),
            mode: which,
            url: which === "url" ? urlInput.trim() : "",
            screenCount: which === "files" ? images.length : 0,
            score: parsed.summary.score,
            assessment: parsed.summary.assessment,
            scorecard: parsed.scorecard,
            severities: {
              critical: [parsed.usability, parsed.visual, parsed.accessibility, parsed.seo, parsed.trust, parsed.conversion, parsed.cognitive]
                .flatMap((sec) => sec?.issues || []).filter((i) => i.severity === "Critical").length,
              high: [parsed.usability, parsed.visual, parsed.accessibility, parsed.seo, parsed.trust, parsed.conversion, parsed.cognitive]
                .flatMap((sec) => sec.issues).filter((i) => i.severity === "High").length,
            },
            pages: auditedPagesRef.current,
            rawText: text,
          });
          setHistorySaved(true);
          if (typeof saved.used === "number") setAuditsUsed(saved.used);
        } catch (saveErr) {
          // The report is already on screen; saving is best-effort.
          setHistorySaved(false);
        }
      }
    } catch (e) {
      const msg = e && e.message;
      if (msg === "CANCELLED") {
        setError(null); // user chose to stop; no error banner needed
      } else if (msg === "DEADLINE") {
        setError("The audit hit the 5-minute limit before producing anything usable. The service may be under heavy load — try again shortly, or reduce the number of screens per run.");
      } else if (e && e.code === "AUDIT_ENVIRONMENT_BLOCKED") {
        setError("⚠️ Audit incomplete — this website blocked UXNest's audit environment. This does not mean the website is inaccessible to normal visitors, so we did not generate UX scores. Try again later, use a specific public page, or upload screenshots for a visual audit.");
      } else if (e && e.code === "AUDIT_INCOMPLETE") {
        setError(e.message || "The report was incomplete, so no audit credit was used. Try again or upload screenshots.");
      } else if (e && e.code === "AUDIT_INSUFFICIENT_EVIDENCE") {
        const detail = e.evidenceReason ? ` Reason: ${e.evidenceReason}` : "";
        setError(`We couldn't complete this audit because UXNest couldn't verify enough public website content. We won't generate a score based on guesses.${detail} Try a specific public page, retry later, or upload screenshots instead.`);
      } else {
        setError(msg || "Something went wrong running the audit. Please try again.");
      }
    } finally {
      setAnalyzing(false);
    }
  };

  const cancelRun = () => {
    runControlRef.current.cancelled = true;
  };

  const onAcceptDisclaimer = () => {
    setShowDisclaimer(false);
    const which = pendingRunRef.current;
    pendingRunRef.current = null;
    if (which) performRun(which);
  };

  const onRunFiles = () => {
    setError(null);
    if (!images.length) return;
    if (!user) { requireLogin("runAudit"); return; }
    if (auditsUsed >= AUDIT_QUOTA && paidAudits <= 0) { setError(QUOTA_MESSAGE); return; }
    startRun("files");
  };
  const onRunUrl = () => {
    setError(null);
    let v = urlInput.trim();
    if (!v) return;
    if (!/^https?:\/\//i.test(v)) {
      v = `https://${v}`;
    }
    // Sanity-check it parses as a URL with a plausible hostname
    try {
      const u = new URL(v);
      if (!u.hostname.includes(".")) throw new Error();
    } catch {
      setError("That doesn't look like a valid website address — try something like example.com");
      return;
    }
    if (v !== urlInput.trim()) setUrlInput(v);
    if (!user) { requireLogin("runAudit"); return; }
    if (auditsUsed >= AUDIT_QUOTA && paidAudits <= 0) { setError(QUOTA_MESSAGE); return; }
    startRun("url");
  };

  const onReset = useCallback(() => {
    setReport(null); setRawReport(""); setMode("url"); setImages([]); setUrlInput(""); setTargetKeywords(""); setError(null); setHistorySaved(false);
    setAuditTitle("");
    setAuditedPages([]);
    setAuditScreenshot(null);
    setAuditScreenshots([]);
    auditScreenshotsRef.current = [];
    auditScreenshotRef.current = null;
    setVisualEvidence([]);
    setReportTheme(REPORT_THEME_FALLBACK);
    auditedPagesRef.current = [];
  }, []);

  /* ---- auth ---- */
  const requireLogin = (action) => {
    pendingAuthActionRef.current = action;
    const reasons = {
      runAudit: "Create a free account to run your audit — it keeps your reports in one place.",
      save: "Log in to save this audit to your history.",
    };
    setAuthReason(reasons[action] || "");
    setAuthMode(action === "runAudit" ? "signup" : "login");
    setShowAuth(true);
  };

  const onAuthSuccess = async (u) => {
    setUser(u);
    setAuditsUsed(u.auditsUsed || 0);
    setPaidAudits(u.paidAudits || 0);
    kvSet("uxnest:session", JSON.stringify({ emailHash: u.emailHash })).catch(() => {});
    setShowAuth(false);
    const action = pendingAuthActionRef.current;
    pendingAuthActionRef.current = null;
    if (action === "runAudit") {
      // Resume the audit the person was starting when we asked them to sign up.
      setTimeout(() => startRun(mode === "url" ? "url" : "files"), 0);
      return;
    }

    // Save a report that was generated before this login.
    if (report && !historySaved) {
      api.saveAudit({
        title: auditTitle.trim(),
        mode: source.mode,
        url: source.url,
        screenCount: source.mode === "files" ? images.length : 0,
        score: report.summary.score,
        assessment: report.summary.assessment,
        scorecard: report.scorecard,
        pages: auditedPagesRef.current,
        rawText: rawReport,
      }).then((saved) => {
        setHistorySaved(true);
        if (typeof saved.used === "number") setAuditsUsed(saved.used);
      }).catch(() => {});
    }

  };

  const onLogout = () => {
    setUser(null);
    setAuditsUsed(0);
    setShowHistory(false);
    setToken("");
    setPage("landing");
    setMenuOpen(false);
  };

  const doDownloadPdf = useCallback(() => {
    if (!report) return;
    setShowDeck(true);
  }, [report]);

  const [exporting, setExporting] = useState(false);

  /* Preserve the exact slide artwork, then add an invisible searchable
     text layer so exported PDFs are no longer image-only. The deck viewer
     must be open to render slides at full native size. */
  const tryExportDeck = useCallback(async () => {
    if (!report || exporting) return;
    setExporting(true);
    try {
      // Wait for the deck to re-render at its full, unscaled size before capture.
      // This prevents html2canvas from rasterizing a mobile-scaled slide.
      if (document.fonts?.ready) await document.fonts.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

      const slides = Array.from(document.querySelectorAll(".deck-screen .deck-slide"));
      if (!slides.length) {
        setError("Open the slide deck first, then export.");
        return;
      }

      // Wait for report imagery to finish loading before the canvas snapshot.
      const sourceImages = slides.flatMap((slide) => Array.from(slide.querySelectorAll("img")));
      await Promise.allSettled(sourceImages.map(async (img) => {
        if (img.complete && img.naturalWidth > 0) return;
        if (typeof img.decode === "function") await img.decode();
      }));

      const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: [296, 166] });
      pdf.setProperties({
        title: "UXNest UX Audit Report",
        subject: "AI-assisted UX audit with evidence and recommendations",
        author: "UXNest",
        keywords: "UXNest, user experience, usability, audit report, accessibility, SEO",
      });
      for (let i = 0; i < slides.length; i++) {
        const canvas = await html2canvas(slides[i], {
          scale: 2,
          backgroundColor: "#FFFFFF",
          useCORS: true,
          logging: false,
          windowWidth: 1119,
        });
        const img = canvas.toDataURL("image/jpeg", 0.95);
        if (i > 0) pdf.addPage([296, 166], "landscape");
        pdf.addImage(img, "JPEG", 0, 0, 296, 166, undefined, "FAST");
        addSelectableSlideTextLayer(pdf, slides[i]);
      }
      let subject = "screen-review";
      if (source?.mode === "url" && source.url) {
        try { subject = new URL(source.url).hostname.replace(/^www\./i, ""); } catch { subject = "website"; }
      }
      subject = subject.toLowerCase().replace(/[^a-z0-9.-]+/g, "-").slice(0, 100) || "website";
      const name = `${subject}-uxnest-ai-audit-${new Date().toISOString().slice(0, 10)}.pdf`;
      pdf.save(name);
    } catch (e) {
      setError("Couldn't build the PDF. You can still present from the deck view, or use your browser's Print > Save as PDF.");
    } finally {
      setExporting(false);
    }
  }, [report, exporting, source]);

  const openHistory = async () => {
    if (!user) return;
    setShowHistory(true);
    setHistoryLoading(true);
    try {
      const { audits } = await api.listAudits();
      setHistoryEntries((audits || []).map((a) => ({
        id: a.id, date: new Date(a.created_at).getTime(), title: a.title || "",
        mode: a.mode, url: a.url || "", screenCount: a.screen_count || 0,
        score: a.score, assessment: a.assessment, rawText: a.raw_text || "", pages: Array.isArray(a.pages) ? a.pages : [],
      })));
    } catch {
      setHistoryEntries([]);
    }
    setHistoryLoading(false);
  };

  const openHistoryEntry = (entry) => {
    const parsed = parseReport(entry.rawText);
    setReport(parsed);
    setRawReport(entry.rawText);
    setSource({ mode: entry.mode, url: entry.url || "" });
    const savedPages = Array.isArray(entry.pages) ? entry.pages : [];
    auditedPagesRef.current = savedPages;
    setAuditedPages(savedPages);
    setAuditScreenshot(null);
    setAuditScreenshots([]);
    auditScreenshotsRef.current = [];
    auditScreenshotRef.current = null;
    setVisualEvidence([]);
    setReportTheme(REPORT_THEME_FALLBACK);
    setImages([]);
    setShowHistory(false);
  };


  const mailtoHref = report
    ? `mailto:?subject=${encodeURIComponent(`Nest Audit — Score ${report.summary.score ?? "—"}/100`)}&body=${encodeURIComponent(buildPlainTextSummary(report, source, !!user && historySaved))}`
    : "#";

  if (paymentResult) {
    return <PaymentResultScreen
      status={paymentResult.status}
      quantity={paymentResult.quantity}
      message={paymentResult.message}
      onRetry={() => { setPaymentResult((current) => ({ ...current, status: "verifying" })); setPaymentAttempt((n) => n + 1); }}
      onContinue={() => { setPaymentResult(null); setPage("audit"); window.location.hash = "audit"; }}
    />;
  }

  return (
    <div style={{ minHeight: "100vh", background: C.bg, fontFamily: "'Inter', sans-serif", padding: "20px 14px 40px" }}>
      <style>{`
        ${FONT_IMPORT}
        * { box-sizing: border-box; }


        /* Animated UXNest bird during report generation. */
        .uxn-report-loading { max-width: 440px; margin: 16px auto 34px; text-align: center; padding: 0 16px; }
        .uxn-bird-loading-scene {
          max-width: 340px; width: 100%; height: 180px; margin: 0 auto;
          overflow: hidden; border-radius: 26px;
          background: radial-gradient(ellipse at 50% 57%, #DFF8E9 0%, #EFFBF4 49%, transparent 79%);
        }
        .uxn-bird-loading-scene svg { display: block; width: 100%; height: 100%; }
        .uxn-bird-loading-scene .bird-body {
          transform-box: fill-box; transform-origin: 50% 80%;
          animation: uxnest-bird-hover 3s ease-in-out infinite;
        }
        .uxn-bird-loading-scene .bird-wing {
          transform-box: fill-box; transform-origin: 82% 85%;
          animation: uxnest-bird-flap .65s ease-in-out infinite alternate;
        }
        .uxn-bird-loading-scene .bird-back-wing {
          transform-box: fill-box; transform-origin: 75% 84%;
          animation: uxnest-bird-flap-back .65s ease-in-out infinite alternate;
        }
        .uxn-bird-loading-scene .bird-nest {
          transform-box: fill-box; transform-origin: center bottom;
          animation: uxnest-nest-sway 4.2s ease-in-out infinite;
        }
        .uxn-bird-loading-scene .bird-sparkle { animation: uxnest-sparkle 3s ease-in-out infinite; }
        .uxn-bird-loading-scene .bird-sparkle.two { animation-delay: -1s; }
        .uxn-bird-loading-scene .bird-sparkle.three { animation-delay: -2s; }
        .uxn-report-loading__intro { max-width: 350px; margin: -6px auto 19px; }
        .uxn-report-loading__eyebrow {
          font: 800 10px "IBM Plex Mono",monospace; letter-spacing: 1.5px;
          color: #0D8964; margin-bottom: 8px;
        }
        .uxn-report-loading__intro h2 {
          font: 850 clamp(20px, 5vw, 24px)/1.25 "Plus Jakarta Sans","Inter",sans-serif;
          color: #113E32; letter-spacing: -.5px; margin: 0 0 7px;
        }
        .uxn-report-loading__intro p { color: #547669; font-size: 12.5px; line-height: 1.6; margin: 0; }
        @keyframes uxnest-bird-hover {
          0%, 100% { transform: translateY(0) rotate(-2deg); }
          50% { transform: translateY(-9px) rotate(2deg); }
        }
        @keyframes uxnest-bird-flap {
          from { transform: rotate(-33deg); }
          to { transform: rotate(26deg); }
        }
        @keyframes uxnest-bird-flap-back {
          from { transform: rotate(19deg); }
          to { transform: rotate(-23deg); }
        }
        @keyframes uxnest-nest-sway {
          0%, 100% { transform: rotate(-1deg); }
          50% { transform: rotate(1deg); }
        }
        @keyframes uxnest-sparkle {
          0%, 100% { transform: translateY(0) scale(.8); opacity: .35; }
          50% { transform: translateY(-12px) scale(1.15); opacity: .9; }
        }
        @media (max-width: 480px) {
          .uxn-report-loading { margin-top: 5px; padding: 0 9px; }
          .uxn-bird-loading-scene { height: 154px; }
          .uxn-report-loading__intro { margin-bottom: 16px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .uxn-bird-loading-scene .bird-body,
          .uxn-bird-loading-scene .bird-wing,
          .uxn-bird-loading-scene .bird-back-wing,
          .uxn-bird-loading-scene .bird-nest,
          .uxn-bird-loading-scene .bird-sparkle { animation: none !important; }
        }

        /* Dark full-width footer: clear hierarchy on desktop and mobile. */
        .uxn-footer {
          position: relative;
          left: 50%;
          width: 100vw;
          max-width: 100vw;
          margin-left: -50vw;
          margin-top: 62px;
          color: #E8F4EE;
          background:
            radial-gradient(ellipse at 10% 0%, rgba(19,148,107,.18), transparent 44%),
            linear-gradient(128deg, #071F21 0%, #082C29 52%, #061D20 100%);
          border-top: 3px solid #1EBA86;
          text-align: left;
          overflow: hidden;
        }
        .uxn-footer__container {
          max-width: 1160px;
          margin: 0 auto;
          padding: 58px clamp(20px, 4vw, 48px) 23px;
        }
        .uxn-footer__layout {
          display: grid;
          grid-template-columns: minmax(220px, 1.5fr) repeat(4, minmax(115px, 1fr));
          column-gap: clamp(19px, 2.6vw, 40px);
          row-gap: 32px;
          align-items: start;
        }
        .uxn-footer__brand { min-width: 0; }
        .uxn-footer__logo {
          display: inline-flex;
          align-items: center;
          max-width: 100%;
          padding: 8px 10px;
          background: #FFFFFF;
          border: 1px solid rgba(255,255,255,.8);
          border-radius: 13px;
          text-decoration: none;
        }
        .uxn-footer__tagline {
          color: #87E5BA;
          font-weight: 800;
          font-size: 13.5px;
          letter-spacing: .1px;
          margin: 19px 0 9px;
        }
        .uxn-footer__description {
          color: #B1C9C1;
          line-height: 1.75;
          font-size: 12.5px;
          max-width: 275px;
          margin: 0 0 18px;
        }
        .uxn-footer__email {
          display: inline-flex;
          align-items: center;
          gap: 9px;
          max-width: 100%;
          font-size: 12.5px;
          font-weight: 700;
          color: #B1F2D5;
          text-decoration: none;
          overflow-wrap: anywhere;
        }
        .uxn-footer__column h2 {
          color: #FFFFFF;
          font-family: "Plus Jakarta Sans", sans-serif;
          font-weight: 800;
          font-size: 13px;
          line-height: 1.3;
          letter-spacing: .15px;
          margin: 4px 0 18px;
        }
        .uxn-footer__column ul {
          padding: 0;
          margin: 0;
          list-style: none;
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 12px;
        }
        .uxn-footer__column li { margin: 0; padding: 0; }
        .uxn-footer__column a {
          display: inline-block;
          color: #AFCAC1;
          text-decoration: none;
          font-size: 12.5px;
          line-height: 1.55;
          transition: color 150ms ease;
        }
        .uxn-footer a:hover { color: #6FE3AE; }
        .uxn-footer a:focus-visible {
          outline: 2px solid #78E9B4;
          outline-offset: 4px;
          border-radius: 3px;
        }
        .uxn-footer__bottom {
          margin-top: 43px;
          border-top: 1px solid rgba(181,233,211,.18);
          padding-top: 22px;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 12px 25px;
          color: #91B2A9;
          font-size: 11.5px;
          line-height: 1.6;
        }
        .uxn-footer__bottom a {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          margin-left: auto;
          color: #B6EDD2;
          text-decoration: none;
          font-weight: 750;
          white-space: nowrap;
        }
        @media (max-width: 1000px) {
          .uxn-footer__layout {
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 29px 22px;
          }
          .uxn-footer__brand { grid-column: 1 / -1; }
          .uxn-footer__description { max-width: 520px; }
          .uxn-footer__container { padding-top: 42px; }
        }
        @media (max-width: 620px) {
          .uxn-footer { margin-top: 48px; }
          .uxn-footer__layout {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 31px 17px;
          }
          .uxn-footer__container { padding: 39px 22px 23px; }
          .uxn-footer__brand { grid-column: 1 / -1; }
          .uxn-footer__column h2 { font-size: 13px; margin-bottom: 14px; }
          .uxn-footer__column ul { gap: 11px; }
          .uxn-footer__bottom { margin-top: 30px; gap: 8px; }
          .uxn-footer__bottom a { margin-left: 0; flex-basis: 100%; margin-top: 4px; }
        }
        /* Primary UX action: URL first, uploads second. */
        .audit-launch-header { text-align: left; margin: 0 0 17px; }
        .audit-launch-header__kicker { display: inline-flex; align-items: center; gap: 7px; padding: 6px 10px; border-radius: 999px; background: #DDF8E7; color: #077B55; font: 800 10px "IBM Plex Mono", monospace; letter-spacing: 1.3px; }
        .audit-launch-header h1 { margin: 11px 0 7px; font-family: "Plus Jakarta Sans", sans-serif; font-weight: 850; font-size: clamp(25px, 5vw, 32px); line-height: 1.13; letter-spacing: -0.9px; color: #143D30; }
        .audit-launch-header p { margin: 0; color: #54756A; font-size: 13.5px; line-height: 1.55; }
        .audit-source-card { padding: 18px; border: 2px solid #7BD7A9; border-radius: 20px; background: linear-gradient(150deg, #E8FAEE 0%, #F3FCF7 54%, #FFFFFF 100%); box-shadow: 0 10px 28px rgba(21,125,91,0.09); }
        .audit-source-card__heading { display: flex; flex-direction: column; gap: 5px; margin-bottom: 14px; }
        .audit-source-card__heading span { font: 750 10px "IBM Plex Mono", monospace; letter-spacing: 1.5px; color: #178365; }
        .audit-source-card__heading strong { font: 800 17px "Plus Jakarta Sans",sans-serif; color: #133F30; }
        .audit-source-options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; margin-bottom: 13px; }
        .audit-source-option { display: flex; align-items: center; text-align: left; min-width: 0; gap: 9px; min-height: 76px; border: 1.5px solid #C5DFD0; border-radius: 14px; padding: 11px 12px; background: rgba(255,255,255,.94); color: #496A5E; cursor: pointer; transition: border 160ms ease, background 160ms ease, box-shadow 160ms ease; }
        .audit-source-option.is-active { border-color: #159E6F; background: #D8F6E6; color: #0B593F; box-shadow: 0 0 0 2px rgba(28,166,117,.12); }
        .audit-source-option:focus-visible { outline: 3px solid #32A47A; outline-offset: 2px; }
        .audit-source-option__icon { width: 35px; height: 35px; flex: 0 0 35px; display: grid; place-items: center; border-radius: 11px; background: #EDF7F1; color: #35856D; }
        .audit-source-option.is-active .audit-source-option__icon { background: #0F9165; color: #FFFFFF; }
        .audit-source-option__copy { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
        .audit-source-option__title { display: block; color: inherit; font-weight: 800; font-size: 13.5px; line-height: 1.22; }
        .audit-source-option__description { display: block; font-size: 11px; line-height: 1.3; color: #648278; }
        .audit-source-option.is-active .audit-source-option__description { color: #2C755B; }
        .audit-url-hero { background: #FFFFFF; border: 1px solid #C7E8D4; border-radius: 15px; padding: 19px; box-shadow: 0 4px 14px rgba(20,100,65,.035); }
        .audit-url-input { width: 100%; min-width: 0; min-height: 57px; border: 2px solid #19A477; border-radius: 12px; padding: 12px 14px; font: 600 16px "Inter",sans-serif; color: #153F30; background: #FFFFFF; box-shadow: 0 0 0 3px rgba(30,166,114,.085); transition: border 150ms ease, box-shadow 150ms ease; }
        .audit-url-input::placeholder { color: #9DB5A9; font-weight: 450; }
        .audit-url-input:focus { outline: none; border-color: #0A8058; box-shadow: 0 0 0 4px rgba(21,160,107,.2); }
        .audit-primary-action { display: flex; align-items: center; justify-content: center; gap: 9px; width: 100%; min-height: 54px; margin-top: 15px; padding: 11px 16px; border: none; border-radius: 12px; background: linear-gradient(110deg, #118B62, #0EBB80); color: #FFFFFF; font: 800 15px "Inter",sans-serif; cursor: pointer; box-shadow: 0 5px 15px rgba(12,126,88,.18); }
        .audit-primary-action:hover:not(:disabled) { filter: brightness(1.04); }
        .audit-primary-action:focus-visible { outline: 3px solid #006848; outline-offset: 3px; }
        .audit-primary-action:disabled { background: #E0EDE5; color: #66847A; cursor: not-allowed; box-shadow: none; }
        .audit-extra-options { margin-top: 12px; padding: 11px 14px; border: 1px solid #D8E8E0; background: #FFFFFF; border-radius: 12px; }
        .audit-extra-options > summary { list-style: none; display: flex; align-items: center; gap: 8px; cursor: pointer; color: #2C6953; font-size: 12.5px; font-weight: 750; }
        .audit-extra-options > summary::-webkit-details-marker { display: none; }
        .audit-extra-options[open] > summary svg { transform: rotate(180deg); }
        .audit-advanced { margin-top: 13px; padding: 13px 16px; background: #FFFFFF; border: 1px solid #DEEAE3; border-radius: 13px; }
        .audit-advanced > summary { display: flex; justify-content: space-between; align-items: center; list-style: none; cursor: pointer; gap: 12px; color: #365B4F; font-size: 13px; font-weight: 750; }
        .audit-advanced > summary::-webkit-details-marker { display: none; }
        .audit-advanced > summary span { display: flex; align-items: center; gap: 8px; }
        .audit-advanced > summary span:last-child { font-weight: 550; font-size: 12px; color: #728D82; }
        .audit-advanced[open] > summary span:last-child svg { transform: rotate(180deg); }
        .audit-advanced__content { padding-top: 14px; }
        .audit-advanced__content label { display: block; color: #3B6454; font-size: 12px; font-weight: 750; margin-bottom: 7px; }
        /* Credit purchase lives below the input and starts collapsed. */
        .audit-credit-widget { width: 100%; margin: 13px 0 18px; padding: 0; background: linear-gradient(135deg,#F4FAF6,#FBFEFC); border: 1px solid #CDE3D7; border-radius: 14px; box-shadow: none; text-align: left; color: #173E31; }
        .audit-credit-widget__top { display: flex; align-items: center; justify-content: space-between; gap: 9px; cursor: pointer; padding: 13px 16px; list-style: none; }
        .audit-credit-widget__top::-webkit-details-marker { display: none; }
        .audit-credit-widget__body { padding: 0 16px 16px; }
        .audit-credit-widget__identity { display: flex; align-items: center; gap: 11px; min-width: 0; }
        .audit-credit-widget__icon { width: 35px; height: 35px; flex: 0 0 35px; display: grid; place-items: center; border-radius: 11px; background: #E2F2EA; color: #147855; }
        .audit-credit-widget__eyebrow { display: block; font: 700 9px "IBM Plex Mono", monospace; letter-spacing: 1.3px; color: #598A76; margin-bottom: 4px; }
        .audit-credit-widget__balance { display: block; font-size: 12.5px; line-height: 1.38; font-weight: 750; color: #285443; overflow-wrap: anywhere; }
        .audit-credit-widget__toggle { display: inline-flex; align-items: center; gap: 6px; color: #107556; font-size: 12px; font-weight: 750; flex-shrink: 0; }
        .audit-credit-widget[open] .audit-credit-widget__toggle svg { transform: rotate(180deg); }
        .audit-credit-widget__badge { font-size: 10px; font-weight: 650; color: #2F7869; border: 1px solid #B8E0D6; background: rgba(255,255,255,.65); padding: 6px 9px; border-radius: 999px; white-space: nowrap; }
        .audit-credit-widget__buy { margin-top: 16px; padding-top: 15px; border-top: 1px solid #CBE9E1; display: grid; grid-template-columns: 92px minmax(110px, 1fr); align-items: center; gap: 12px; }
        .audit-credit-widget__quantity { display: flex; flex-direction: column; gap: 5px; }
        .audit-credit-widget__quantity label { font-size: 11px; color: #4C7169; font-weight: 650; }
        .audit-credit-widget__quantity select { width: 100%; min-height: 42px; border: 1px solid #B5D8CF; background: #fff; color: ${C.text}; border-radius: 10px; padding: 8px 10px; font-size: 14px; cursor: pointer; }
        .audit-credit-widget__price { display: flex; flex-direction: column; gap: 3px; min-width: 0; color: #386D62; font-size: 13px; line-height: 1.3; }
        .audit-credit-widget__price > span { font-weight: 600; }
        .audit-credit-widget__price strong { color: #145F50; font-size: 19px; line-height: 1.2; }
        .audit-credit-widget__price small { font-size: 11px; font-weight: 500; }
        .audit-credit-widget__button { grid-column: 1 / -1; min-height: 48px; width: 100%; border: none; border-radius: 12px; padding: 12px 16px; display: flex; align-items: center; justify-content: center; gap: 9px; background: ${C.now}; color: ${C.dark}; font-size: 14px; font-weight: 750; cursor: pointer; box-shadow: 0 4px 12px rgba(15,110,84,.15); }
        .audit-credit-widget__button:disabled { opacity: .65; cursor: wait; }
        .audit-credit-widget__note { grid-column: 1 / -1; text-align: center; color: #63877F; font-size: 11px; margin-top: -3px; }
        .audit-credit-widget__spinner { animation: spin 1s linear infinite; }
        @media (min-width: 520px) {
          .audit-credit-widget__top { padding: 15px 22px; }
          .audit-credit-widget__body { padding: 0 22px 20px; }
          .audit-credit-widget__buy { grid-template-columns: 100px minmax(120px, 1fr) auto; }
          .audit-credit-widget__button { grid-column: auto; width: auto; min-width: 170px; }
          .audit-credit-widget__note { grid-column: 1 / -1; }
        }
        @media (max-width: 370px) {
          .audit-source-card { padding: 12px; border-radius: 16px; }
          .audit-source-option { min-height: 71px; padding: 9px 7px; gap: 6px; }
          .audit-source-option__icon { width: 28px; height: 28px; flex: 0 0 28px; }
          .audit-source-option__title { font-size: 12px; }
          .audit-source-option__description { display: none; }
          .audit-url-hero { padding: 14px; }
          .audit-credit-widget__top { padding: 12px; }
          .audit-credit-widget__body { padding: 0 12px 14px; }
          .audit-credit-widget__toggle { font-size: 11px; }
          .audit-credit-widget__badge { display: none; }
          .audit-credit-widget__buy { grid-template-columns: 76px minmax(0,1fr); gap: 9px; }
          .audit-credit-widget__price strong { font-size: 17px; }
          .audit-credit-widget__button { font-size: 13px; }
        }
        @media (max-width: 480px) {
          .audit-source-card { padding: 13px; }
          .audit-source-option { min-height: 72px; padding: 10px 8px; gap: 7px; }
          .audit-source-option__icon { width: 30px; height: 30px; flex: 0 0 30px; }
          .audit-source-option__title { font-size: 12.5px; }
          .audit-source-option__description { display: none; }
          .audit-url-hero { padding: 15px; }
        }
        .nav-desktop { display: none !important; }
        .nav-mobile { display: flex !important; }
        @media (min-width: 640px) {
          .nav-desktop { display: flex !important; }
          .nav-mobile { display: none !important; }
        }
        ::-webkit-scrollbar { display: none; }
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes scanSweep { 0% { left: -60%; } 100% { left: 130%; } }
        .scan-sweep { animation: scanSweep 1.6s ease-in-out infinite; }
        @keyframes msgFadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
        .msg-fade { animation: msgFadeIn 350ms ease-out; }
        @keyframes pulseRing { 0% { transform: scale(0.85); opacity: 0.9; } 100% { transform: scale(1.5); opacity: 0; } }
        @keyframes dotPulse { 0%, 100% { transform: scale(0.7); opacity: 0.4; } 50% { transform: scale(1.1); opacity: 1; } }
        @keyframes tickPop { 0% { transform: scale(0); } 60% { transform: scale(1.35); } 100% { transform: scale(1); } }
        .tick-pop { animation: tickPop 380ms cubic-bezier(.2,.8,.3,1.4) both; }
        @keyframes stepEnter { from { opacity: 0; transform: translateX(-8px); } to { opacity: 1; transform: translateX(0); } }
        .step-enter { animation: stepEnter 420ms ease-out both; }
        @keyframes iconBob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-2px); } }
        @keyframes stripeSlide { from { background-position: 0 0; } to { background-position: 24px 0; } }
        @keyframes shimmerText { 0% { background-position: -120px 0; } 100% { background-position: 120px 0; } }
        .shimmer-text {
          background: linear-gradient(90deg, ${C.text} 40%, ${C.gold} 50%, ${C.text} 60%);
          background-size: 240px 100%;
          -webkit-background-clip: text; background-clip: text;
          -webkit-text-fill-color: transparent;
          animation: shimmerText 1.8s linear infinite;
        }
        .print-only { display: none; }
        .deck-screen > div > div { margin-bottom: 14px; box-shadow: 0 4px 16px rgba(0,0,0,0.35); }
        @media print {
          @page { size: 296mm 166mm; margin: 0; }
          body * { visibility: hidden; }
          .print-only, .print-only * { visibility: visible; }
          .print-only { display: block; position: absolute; top: 0; left: 0; width: 296mm; }
          .print-only * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        }
      `}</style>

      <header style={{ position: "sticky", top: 0, zIndex: 40, background: C.surface, boxShadow: "0 1px 0 rgba(18,48,43,0.08)", margin: "-20px -14px 18px", padding: "12px 14px" }}>
        <div style={{ maxWidth: 720, margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div onClick={() => { setPage("landing"); setLegalPage(null); setMenuOpen(false); }} style={{ display: "flex", alignItems: "center", cursor: "pointer", flex: "0 1 152px", minWidth: 0, width: "clamp(105px, 36vw, 160px)" }} aria-label="UXNest home">
            <BrandLogo size={38} />
          </div>

          {/* Desktop nav — hidden on mobile via CSS class */}
          <nav className="nav-desktop" style={{ display: "flex", gap: 4, alignItems: "center" }}>
            {[...(report ? [["audit", "Report", FileText]] : []), ["myaudits", "My Audits", ClipboardList], ["dashboard", "Toolkit", Gauge]].map(([key, label, Icon]) => (
              <button key={key} onClick={() => { setPage(key); setLegalPage(null); }} style={{ display: "flex", alignItems: "center", gap: 5, background: page === key && !legalPage ? C.goldSoft : "transparent", border: "none", color: page === key && !legalPage ? C.gold : C.muted, fontSize: 12.5, fontWeight: 600, borderRadius: 99, padding: "6px 11px", cursor: "pointer" }}>
                <Icon size={13} /> {label}
              </button>
            ))}
            {user ? (
              <>
                <button onClick={onLogout} style={iconBtnStyle} title="Log out"><LogOut size={15} color={C.muted} /></button>
              </>
            ) : (
              <button onClick={() => { setAuthReason(""); pendingAuthActionRef.current = null; setShowAuth(true); }} style={{ display: "flex", alignItems: "center", gap: 6, background: "transparent", border: `1px solid ${C.border}`, color: C.text, fontSize: 12.5, fontWeight: 600, borderRadius: 99, padding: "7px 12px", cursor: "pointer" }}>
                <LogIn size={13} /> Log in
              </button>
            )}
          </nav>

          {/* Mobile: New Audit pill + hamburger */}
          <div className="nav-mobile" style={{ display: "none", alignItems: "center", gap: 8 }}>
            <button onClick={() => { onReset(); setPage("audit"); setLegalPage(null); setMenuOpen(false); }} style={{ display: "flex", alignItems: "center", gap: 5, background: C.now, color: C.dark, border: "none", fontSize: 12.5, fontWeight: 700, borderRadius: 999, padding: "8px 14px", cursor: "pointer" }}>
              <Zap size={13} /> New Audit
            </button>
            {page !== "admin" && <button type="button" onClick={() => setMenuOpen((o) => !o)} aria-label="Menu" aria-controls="uxnest-account-menu" aria-expanded={menuOpen} style={{ ...iconBtnStyle, width: 36, height: 36 }}>
              {menuOpen ? <X size={18} color={C.text} /> : <Menu size={18} color={C.text} />}
            </button>}
          </div>

          {/* Desktop New Audit CTA */}
          <button className="nav-desktop" onClick={() => { onReset(); setPage("audit"); setLegalPage(null); setMenuOpen(false); }} style={{ display: "flex", alignItems: "center", gap: 5, background: C.now, color: C.dark, border: "none", fontSize: 12.5, fontWeight: 700, borderRadius: 999, padding: "8px 16px", cursor: "pointer" }}>
            <Zap size={13} /> New Audit
          </button>
          {page !== "admin" && (
            <button type="button" className="nav-desktop" aria-label="Account menu" aria-controls="uxnest-account-menu" aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
              style={{ ...iconBtnStyle, width: 36, height: 36 }}>
              {menuOpen ? <X size={18} color={C.text} /> : <Menu size={18} color={C.text} />}
            </button>
          )}
        </div>

        {/* Account menu is available via the hamburger on both desktop and mobile. */}
        {menuOpen && page !== "admin" && (
          <div style={{ maxWidth: 720, margin: "10px auto 0", display: "flex", justifyContent: "flex-end" }}>
          <nav id="uxnest-account-menu" aria-label="Account and help" className="nav-account-menu" style={{ width: "min(100%, 370px)", background: C.surface, border: `1px solid ${C.border}`, borderRadius: 14, overflow: "hidden", boxShadow: "0 10px 28px rgba(18,48,43,0.14)" }}>
            {[...(report ? [["audit", "Report", FileText]] : []), ["myaudits", "My Audits", ClipboardList], ["dashboard", "Toolkit", Gauge],
              ...(user ? [["billing", "Billing & Purchases", Receipt]] : []), ["help", "Help & Support", LifeBuoy]].map(([key, label, Icon]) => (
              <button key={key} onClick={() => { setPage(key); setLegalPage(null); setMenuOpen(false); }} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", background: page === key && !legalPage ? C.goldSoft : "transparent", border: "none", borderBottom: `1px solid ${C.borderSoft}`, color: page === key && !legalPage ? C.gold : C.text, fontSize: 14, fontWeight: 600, padding: "14px 16px", cursor: "pointer" }}>
                <Icon size={16} /> {label}
              </button>
            ))}
            {user ? (
              <>
                <button onClick={() => { onLogout(); setMenuOpen(false); }} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", background: "transparent", border: "none", color: C.critical, fontSize: 14, fontWeight: 600, padding: "14px 16px", cursor: "pointer" }}>
                  <LogOut size={16} /> Log out ({user.email})
                </button>
              </>
            ) : (
              <button onClick={() => { setAuthReason(""); pendingAuthActionRef.current = null; setShowAuth(true); setMenuOpen(false); }} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", background: "transparent", border: "none", color: C.text, fontSize: 14, fontWeight: 600, padding: "14px 16px", cursor: "pointer" }}>
                <LogIn size={16} /> Log in / Sign up
              </button>
            )}
          </nav>
          </div>
        )}
      </header>
      {user && user.ephemeral && (
        <div style={{ maxWidth: 720, margin: "0 auto 14px", fontSize: 11.5, color: C.high, background: C.highSoft, border: `1px solid ${C.high}44`, borderRadius: 8, padding: "8px 12px" }}>
          Persistent storage isn't available right now — your account and history will only last for this session.
        </div>
      )}

      <main style={{ maxWidth: 720, margin: "0 auto" }}>
        {legalPage ? (
          <LegalPage pageKey={legalPage} onBack={() => setLegalPage(null)} onOpenLegal={setLegalPage} />
        ) : page === "billing" ? (
          user
            ? <BillingPanel getToken={getToken} onClose={() => setPage("landing")} />
            : <section style={{ background: C.surface, borderRadius: 16, border: `1px solid ${C.border}`, padding: 24, textAlign: "center" }}>
                <h1 style={{ fontSize: 21, color: C.text }}>Billing & Purchases</h1>
                <p style={{ fontSize: 14, color: C.muted }}>Log in to view your account's payment history.</p>
                <button onClick={() => requireLogin("billing")} style={{ background: C.now, border: "none", borderRadius: 9, padding: "11px 20px", fontWeight: 750, cursor: "pointer" }}>Log in</button>
              </section>
        ) : page === "help" ? (
          <HelpPage getToken={getToken} user={user} onLogin={() => requireLogin("billing")} onClose={() => setPage("landing")} />
        ) : page === "landing" && !analyzing ? (
          <LandingPage onStart={() => setPage("audit")} onOpenLegal={setLegalPage} isLoggedIn={!!user} />
        ) : page === "admin" ? (
          <AdminPage C={C} onExit={() => setPage("landing")} />
        ) : page === "dashboard" && !analyzing ? (
          <DashboardPage onStartAudit={() => setPage("audit")} />
        ) : page === "myaudits" && !analyzing ? (
          <MyAuditsPage user={user} onOpenEntry={(e) => { openHistoryEntry(e); setPage("audit"); }} onNewAudit={() => setPage("audit")} onRequireLogin={requireLogin} />
        ) : (
          <>
            {!analyzing && !report && (
              <div style={{ maxWidth: 640, margin: "0 auto" }}>
                <header className="audit-launch-header">
                  <div className="audit-launch-header__kicker"><Sparkles size={14} /> NEW AUDIT</div>
                  <h1>Start your UX audit</h1>
                  <p>Enter a website URL to analyze its experience, or upload screenshots and PDFs for a visual review.</p>
                </header>

                <section className="audit-source-card" aria-label="Start a new UX audit">
                  <div className="audit-source-card__heading">
                    <span>YOUR STARTING POINT</span>
                    <strong>What would you like to review?</strong>
                  </div>
                  <ModeTabs mode={mode} setMode={(next) => { setMode(next); setError(null); }} />
                  <div id="audit-source-panel" role="tabpanel" aria-labelledby={`audit-tab-${mode}`}>
                    {mode === "url" ? (
                      <UrlScreen url={urlInput} setUrl={setUrlInput} targetKeywords={targetKeywords} setTargetKeywords={setTargetKeywords} onRun={onRunUrl} error={error} navLimit={navLimit} />
                    ) : (
                      <UploadScreen images={images} onAddFiles={onAddFiles} onRemove={onRemove} onRun={onRunFiles} dragOver={dragOver} setDragOver={setDragOver} error={error} screenLimit={screenLimit} />
                    )}
                  </div>
                </section>

                <details className="audit-advanced">
                  <summary>
                    <span><FileText size={16} /> Add an audit title</span>
                    <span>Optional <ChevronDown size={16} /></span>
                  </summary>
                  <div className="audit-advanced__content">
                    <label htmlFor="uxnest-audit-title">Audit title</label>
                    <input
                      id="uxnest-audit-title"
                      value={auditTitle}
                      onChange={(e) => setAuditTitle(e.target.value)}
                      placeholder="e.g. Homepage redesign or checkout flow"
                      maxLength={80}
                      style={inputStyle}
                    />
                  </div>
                </details>

                {user && (
                  <details className="audit-credit-widget" aria-label="Audit credits and purchases">
                    <summary className="audit-credit-widget__top">
                      <span className="audit-credit-widget__identity">
                        <span className="audit-credit-widget__icon"><FileText size={18} /></span>
                        <span>
                          <span className="audit-credit-widget__eyebrow">AUDIT CREDITS</span>
                          <span className="audit-credit-widget__balance">
                            {auditsUsed < AUDIT_QUOTA
                              ? "Your free audit is available"
                              : paidAudits > 0
                                ? `${paidAudits} paid audit credit${paidAudits === 1 ? "" : "s"} available`
                                : "No paid credits available"}
                          </span>
                        </span>
                      </span>
                      <span className="audit-credit-widget__toggle">
                        {auditsUsed < AUDIT_QUOTA ? "View details" : "Buy credits"}
                        <ChevronDown size={16} />
                      </span>
                    </summary>
                    <div className="audit-credit-widget__body">
                      {auditsUsed < AUDIT_QUOTA ? (
                        <p style={{ fontSize: 12.5, color: "#4D7668", lineHeight: 1.6, margin: 0 }}>
                          Your first completed audit is on us. After using it, you can buy additional audit credits for $5 each.
                        </p>
                      ) : (
                        <div className="audit-credit-widget__buy">
                        <div className="audit-credit-widget__quantity">
                          <label htmlFor="audit-credit-quantity">Quantity</label>
                          <select
                            id="audit-credit-quantity"
                            value={purchaseQuantity}
                            onChange={(e) => setPurchaseQuantity(Number(e.target.value))}
                            disabled={paymentLoading}
                            aria-label="Number of audits to purchase"
                          >
                            {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => (
                              <option key={n} value={n}>{n}</option>
                            ))}
                          </select>
                        </div>
                        <div className="audit-credit-widget__price">
                          <span>$5.00 <small>/ credit</small></span>
                          <strong>${(purchaseQuantity * BETA_AUDIT_PRICE_USD).toFixed(2)} <small>total</small></strong>
                        </div>
                        <button className="audit-credit-widget__button" onClick={() => buyAudit(purchaseQuantity)} disabled={paymentLoading}>
                          {paymentLoading ? <><Loader2 size={16} className="audit-credit-widget__spinner" /> Opening checkout…</> : <>Buy {purchaseQuantity} audit credit{purchaseQuantity === 1 ? "" : "s"} <ArrowRight size={16} /></>}
                        </button>
                        <div className="audit-credit-widget__note">Beta pricing · Pay once, use anytime</div>
                        <div className="audit-credit-widget__note" style={{ lineHeight: 1.6 }}>
                          Unused purchased credits are generally eligible for a full refund request within 14 days. Creem handles checkout, taxes and payment receipts as merchant of record.
                          <button type="button" onClick={() => setLegalPage("refunds")} style={{ background: "none", border: "none", font: "inherit", fontWeight: 750, textDecoration: "underline", color: "#155F4C", cursor: "pointer", marginLeft: 4 }}>Refund Policy</button>
                          <span> · </span>
                          <button type="button" onClick={() => setLegalPage("terms")} style={{ background: "none", border: "none", font: "inherit", fontWeight: 750, textDecoration: "underline", color: "#155F4C", cursor: "pointer" }}>Terms</button>
                        </div>
                      </div>
                      )}
                    </div>
                  </details>
                )}

                <div style={{ display: "flex", justifyContent: "center", gap: 18, marginTop: 22, flexWrap: "wrap" }}>
                  {["Nielsen Heuristics", "WCAG", "Conversion", "Cognitive Load"].map((t) => (
                    <span key={t} style={{ fontSize: 11.5, color: C.muted, fontFamily: "'IBM Plex Mono', monospace", letterSpacing: 0.3 }}>{t}</span>
                  ))}
                </div>
              </div>
            )}

            {analyzing && <LoadingScreen thumbs={images} progress={runProgress} onCancel={cancelRun} />}

            {!analyzing && report && (
              <ReportScreen
                report={report}
                images={images}
                source={source}
                auditedPages={auditedPages}
                auditScreenshot={auditScreenshot}
                visualEvidence={visualEvidence}
                onReset={onReset}
                isLoggedIn={!!user}
                onRequireLogin={requireLogin}
                onDownload={doDownloadPdf}
                mailtoHref={mailtoHref}
              />
            )}
          </>
        )}

        <Footer
          onOpenLegal={(key) => {
            setLandingScrollTarget(null);
            setMenuOpen(false);
            setLegalPage(key);
            window.scrollTo(0, 0);
          }}
          onNavigatePage={(next) => {
            setLandingScrollTarget(null);
            setLegalPage(null);
            setMenuOpen(false);
            setPage(next);
            window.scrollTo(0, 0);
          }}
          onNavigateSection={(sectionId) => {
            if (!LANDING_SECTION_IDS.includes(sectionId)) return;
            setMenuOpen(false);
            setLegalPage(null);
            setPage("landing");
            setLandingScrollTarget(sectionId);
            if (window.location.hash !== "#" + sectionId) {
              window.location.hash = sectionId;
            }
          }}
          isLoggedIn={!!user}
        />
      </main>

      {showDisclaimer && <DisclaimerModal onAccept={onAcceptDisclaimer} onCancel={() => { setShowDisclaimer(false); pendingRunRef.current = null; }} />}
      {showAuth && <AuthModal onClose={() => setShowAuth(false)} onAuth={onAuthSuccess} reason={authReason} initialMode={authMode} />}
      {showHistory && <HistoryPanel entries={historyEntries} onOpen={openHistoryEntry} onClose={() => setShowHistory(false)} loading={historyLoading} />}

      {showDeck && report && (
        <DeckViewer report={report} source={source} auditedPages={auditedPages} auditScreenshot={auditScreenshot} auditScreenshots={auditScreenshots} visualEvidence={visualEvidence} theme={reportTheme} onClose={() => setShowDeck(false)} onTryPrint={tryExportDeck} exporting={exporting} />
      )}
      <SupportChat C={C} user={user} report={report} source={source} />
      <PrintableReport report={report} source={source} auditedPages={auditedPages} auditScreenshot={auditScreenshot} auditScreenshots={auditScreenshots} visualEvidence={visualEvidence} theme={reportTheme} />
    </div>
  );
}

const iconBtnStyle = {
  display: "flex", alignItems: "center", justifyContent: "center", width: 30, height: 30, borderRadius: 8,
  background: C.surface, border: `1px solid ${C.border}`, cursor: "pointer",
};
