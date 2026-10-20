---
name: frontend-design
description: "Use when building, styling or reviewing UI (components, pages, layouts, design systems, Tailwind/CSS, 'make it look good'): pick a visual style for the product's domain, tune it on three dials, and gate delivery on a QA checklist. Not for backend-only work."
---

# Frontend Design

Turn "make it look good" into decisions you can defend. Three steps: **match the style to the domain → tune it on three dials → gate delivery on the checklist.** This is a methodology, not a component library — it tells you *what* to build and *why*, in whatever stack the project uses.

Skip this skill entirely on backend-only tasks (endpoints, DTOs, migrations, infra) — there's no UI surface to design.

## 1. Match style to domain

The wrong aesthetic reads as untrustworthy no matter how clean the code. Pick the visual language the product's domain expects, then note what to actively avoid. Use the structure below (one row per domain); extend it for the project's actual domain.

| Domain | Style priority | Color / type mood | Must-have | Anti-patterns |
|--------|----------------|-------------------|-----------|---------------|
| **Finance / banking** | Minimal, precise, trust-first | Restrained, high-contrast; readable | data legibility, clear hierarchy | playful design, hidden credentials, neon, purple/pink gradients |
| **Healthcare** | Accessible & ethical, calm | Calm blue + health green; large type (16px+) | WCAG AAA, red only for medication/alerts | bright neon, motion-heavy animation, purple/pink gradients |
| **SaaS / tech** | Modern, efficient, confident | Brand-led; clean sans | fast perceived performance | excessive animation, dark-mode-by-default without a toggle |
| **E-commerce (luxury)** | Editorial, spacious, restrained | Muted, premium | product imagery first | vibrant block-based layouts, playful colors |
| **Government / public** | Plain, high-contrast, universal | Neutral, maximal contrast | accessibility, plain language | ornate design, low contrast, motion effects |

The recurring cross-domain anti-pattern is the **"AI purple/pink gradient"** default — it signals template output and erodes trust in almost every serious domain. Avoid it unless the brand explicitly calls for it.

## 2. Tune on three dials (1–10)

Set each dial from the brief, don't default them silently:

| Dial | Low (1) → High (10) | Drives |
|------|---------------------|--------|
| **variance** | centered/minimal → bold/asymmetric | how far layout departs from a safe grid |
| **motion** | static → rich animation | amount and intensity of transitions/animation |
| **density** | spacious → dense dashboard | spacing scale and information per screen |

Banking dashboard ≈ variance 2 / motion 2 / density 7. Creative landing page ≈ variance 8 / motion 6 / density 3. State the dial settings when you propose a design so they're reviewable.

## 3. Pre-delivery checklist (the gate)

No UI ships until every item passes. This is the single most reusable part of the skill — run it on your own output and in `/review` of a frontend diff:

```
[ ] No emojis as icons — use SVG (Heroicons / Lucide)
[ ] cursor-pointer on all clickable elements
[ ] Hover states with smooth transitions (150–300ms)
[ ] Text contrast ≥ 4.5:1 (WCAG AA) in light AND dark mode
[ ] Focus states visible for keyboard navigation
[ ] prefers-reduced-motion respected
[ ] Responsive at 375 / 768 / 1024 / 1440px
```

Map any failing item to a concrete fix before handing off. A green build with three failing checklist items is not done.

The items above are phrased web-first; on non-web stacks translate them to the platform equivalent (e.g. SwiftUI has no `cursor-pointer` — check tap-target size instead; `prefers-reduced-motion` → the platform's reduce-motion setting).

## Stack-aware

Recommendations must be implementable in the project's actual stack — don't propose a GSAP timeline for a static Astro page or Tailwind classes for SwiftUI. Detect the stack (`package.json`, framework config, `vloop.json > toolchain`) and phrase every suggestion in that stack's idioms. Upstream supports 23 stacks incl. html-tailwind, react, nextjs, vue, svelte, shadcn, flutter, swiftui, react-native, angular, jetpack-compose, threejs.

## Guardrails

- **Accessibility is a must-have, not a dial.** Contrast, focus states, keyboard nav, and reduced-motion are non-negotiable at every variance/motion setting.
- **Style serves the domain, not the trend.** Justify aesthetic choices by the product's users, not by what looks impressive in isolation.
- **Propose dial settings + checklist status**, not just a screenshot — a design review needs the reasoning, per the plugin's "surface tradeoffs" guideline.
- Don't invent brand tokens — pull colors/type/spacing from the project's existing design system or `vloop.json` if one exists.

## Source

Distilled from **nextlevelbuilder/ui-ux-pro-max-skill** (MIT) — a searchable canon of 67+ UI styles, 161 palettes, 57 font pairings, and 99 UX rules with a BM25 search engine. This skill carries the *method* (domain matching, dials, QA gate) in markdown; for the full ranked-search dataset install the upstream skill and query `search.py "<query>" --domain <domain> --stack <stack>`.
