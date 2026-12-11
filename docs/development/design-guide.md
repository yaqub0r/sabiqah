# Sabiqah design guide

This is the visual standard for Sabiqah pages and for agents building them.
Use it with the [presentation quality contract](../contracts/presentation-quality.md).
It defines project choices, not scholarly policy or new rights to source material.
Introduced in [#186](https://github.com/yaqub0r/sabiqah/issues/186).

## Direction

Sabiqah is a place to read and examine sources. Aim for a calm, scholarly
presentation with clear structure, comfortable reading, and visible provenance.
Keep the existing paper, ink, green, and restrained gold palette. Use Georgia
for English display headings, the existing system sans-serif stack for prose
and controls, and Noto Naskh Arabic for Arabic. Do not add a font or decorative
treatment without a concrete reading or navigation benefit.

Give a page one clear entry point. Book titles identify the work; section
headings organize its explanation; source links support verification. Keep
status and rights disclosures readable even when they are secondary. Do not
hide required qualifications in tooltips or collapsed decoration.

## Typography and spacing

Reuse the editorial custom properties in
[`global.css`](../../apps/web/src/styles/global.css). These are starting values
for book information pages; a landing-page display title has a different role.
Scope a refinement to its page family before changing global selectors.

| Role                  | Shared value                                                                | Use                                                         |
| --------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Book title            | `--type-book-title`: `clamp(2rem, 4vw, 3rem)`, line height `1.15`           | About-page h1; allow natural wrapping                       |
| Section title         | `--type-section-title`: `clamp(1.5rem, 2.4vw, 1.75rem)`, line height `1.25` | h2 with a clear, quieter step down                          |
| Prose                 | `--type-prose`: `1.0625rem`, line height `1.7`                              | English explanatory content                                 |
| Introduction          | `1.125rem`, line height `1.65`                                              | One short paragraph explaining the book                     |
| Arabic title          | `clamp(1.75rem, 3vw, 2rem)`, line height `1.65`                             | Optically balanced with the English title                   |
| Supporting navigation | `0.875rem`, line height `1.5`                                               | Breadcrumbs and contents; keep contrast and usable targets  |
| Reading measure       | `--measure-prose`: `65ch` maximum                                           | Starting width for English prose, checked with real content |

The spacing scale is `--space-1/2/3/4/6/8/12/16`, corresponding to
`0.25/0.5/0.75/1/1.5/2/3/4rem`. Choose from this scale rather than introducing
near-duplicate margins. Typical relationships:

- Title-group items: `--space-3`; introduction to actions: `--space-2` extra.
- Heading to its paragraph: `--space-4`; paragraphs: `--space-4`.
- Separate subject sections: `--space-12`.
- Mobile page inset: at least `1rem`; top padding: `--space-8`, growing to
  `--space-12` on wide screens.

Judge the rendered rhythm, not only the numbers. Related elements should be
closer together than unrelated sections. Prevent doubled margins, narrow
stacks of title words, isolated final words, and large blank areas that push
useful information away. Use relative units and let height grow with content.
Never shrink body text to compensate for an oversized heading or cramped layout.

## Bilingual heading and prose pattern

Keep the English title, Arabic title, and introduction together in one header
with the same reading measure. The Arabic title may occupy its natural width
within that group, rather than the far edge of a wider page container. Preserve
`lang="ar"` and `dir="rtl"`; alignment and text direction are separate choices.
Use sentence case for interface labels, with normal casing for proper titles.

Arabic needs its own font metrics and line height. Inspect actual diacritics,
ascenders, descenders, punctuation, numbers, and mixed-script terms. Do not apply
Latin letter spacing or force justified Arabic with inserted spaces or tatweel.
Do not change source wording or normalize scholarly text to improve a line break.
Honorifics continue to follow the [existing presentation rules](../architecture/honorific-presentation.md).

Use semantic heading levels in reading order. Prefer a ragged end edge for
prose. Short titles and long headings must both remain legible; balanced heading
wrapping is a progressive enhancement, not a substitute for a sensible size.

## Book About layout

Both books use
[`BookAboutLayout.astro`](../../apps/web/src/layouts/BookAboutLayout.astro):

1. Breadcrumbs, then a compact title group and a clear Read action.
2. A short contents list that links to the actual section headings.
3. Source, rights, limitations, and review sections in a continuous reading column.
4. Return-to-reading navigation at the end.

Below `64rem`, contents precedes the prose in normal document flow. At wider
viewports it sits to the right of the prose in a `12rem` column with a `3rem`
gap. The compact Al-Isabah edition contents stays in view on tall desktop
viewports. Preserve document scrolling and keep the contents reachable at
enlarged text sizes.
Keep the content column aligned with its header. Use a rule to separate major
regions; headings and spacing are sufficient between ordinary prose sections.

Use native links for navigation and underline links in prose and contents.
Preserve visible keyboard focus and clear hover contrast; color alone must not
communicate state. Contents links and primary actions need at least a `44px`
target at the default text size. Preserve browser zoom and reduced-motion
preferences. Check normal-text contrast against WCAG AA (at least 4.5:1).

## Build and critique workflow

Before coding, state the page's purpose, primary action, reading order, and
intended type/spacing choices. Sketch the arrangement if the structure changes.
Use the real public content, including the longest titles and source links.

After building, inspect the running HTTP application and screenshots at
`390x844`, `1024x768`, and `1440x900`. For a new layout, also check a narrow
`320px` viewport and `200%` text enlargement. Wait for fonts and any relevant
client-rendered content before recording a settled state. Never label a static
shell or cropped screenshot as proof that the full page works.

Take a separate critique pass against these questions:

- Is the book identity immediately clear, with a proportionate title and a
  grouped Arabic title, introduction, and Read action?
- Does whitespace explain relationships? Are any empty areas accidental?
- Are body lines comfortable to follow, with distinct but restrained headings?
- Are both scripts legible and unclipped, including diacritics and mixed text?
- Can readers find sources, rights, limitations, and a route back to the book?
- Review controls by role. Is Read the sole primary action on each book card?
  Check for duplicate destinations in the same card. Confirm links navigate,
  buttons open panels or change settings, and prose and citation links remain
  visibly underlined. Tab through the rendered controls to check focus.
- Stress-test catalog descriptions with different lengths. Read and About
  should align across side-by-side cards, while stacked cards size to content.
- Do long links, narrow widths, enlarged text, keyboard focus, and hover still work?

Correct observed defects and recapture affected states. Record concrete findings
and changes in the PR alongside the tested commit, URL, viewport, and evidence.
Keep automated correctness results separate from visual judgment. State who
inspected the page; an agent's critique is not independent human approval.
The presentation contract also requires live development inspection after merge.

## Reference examples

Use the two About routes as the initial shared pattern:
[Al-Isabah](https://dev.sabiqah.org/works/al-isabah/about/) and
[Sahih al-Bukhari](https://dev.sabiqah.org/works/sahih-al-bukhari/about/).
The live pages can change. These curated screenshots preserve the #186 design
reference; they are documentation, not pixel-perfect regression assertions:

- [Al-Isabah, mobile](design-reference/al-isabah-mobile.png): compact bilingual
  heading and contents in the reading flow.
- [Sahih al-Bukhari, desktop](design-reference/bukhari-desktop.png): prose measure,
  quieter section hierarchy, and contents alongside the text.

Update examples intentionally when the shared design changes. Keep full test
captures and before/after evidence in the PR artifact, not in the source tree.

## Sources and adaptation

Consulted 7 December 2026. The rules and numerical choices above are Sabiqah's
own synthesis; no external guide replaces repository contracts.

- [GOV.UK type scale](https://design-system.service.gov.uk/styles/type-scale/) and
  [spacing](https://design-system.service.gov.uk/styles/spacing/): coordinated
  sizes, line heights, reusable spacing, and responsive rhythm. We retain our
  own typography and palette rather than importing GOV.UK components.
- [W3C Arabic & Persian Layout Requirements](https://www.w3.org/TR/alreq/):
  direction, script shaping, spacing, and Arabic/Latin vertical alignment.
  This is a Group Draft Note, not an endorsed W3C Recommendation.
- [Vercel Web Interface Guidelines](https://vercel.com/design/guidelines):
  intentional alignment, resilient content, focus, native navigation, and
  usable targets. Vercel-specific branding conventions are not project rules.
- [Anthropic frontend-design guidance](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md):
  plan, build, inspect screenshots, critique, and refine. Apply restraint and
  subject-specific judgment within Sabiqah's established identity. This is a
  reference, not an installed skill or authority to add dependencies.
