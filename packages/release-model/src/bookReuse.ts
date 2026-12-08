import materialPins from "../../../evidence/releases/al-isabah-material-rights.json";
import type { ReviewCorpusSummary } from "./reviewCorpus";

type Pin = { archiveSha256: string; materialRightsSha256: string };
const pins: Record<string, Pin> = materialPins;
const ccBy = "https://creativecommons.org/licenses/by/4.0/";
const ccByNcSa = "https://creativecommons.org/licenses/by-nc-sa/4.0/";
const alIsabahSource =
  "https://github.com/OpenITI/0875AH/blob/5835c183b8bbf4ea454d5c1be2b168b669403771/data/0852IbnHajarCasqalani/0852IbnHajarCasqalani.IsabaFiTamyiz/0852IbnHajarCasqalani.IsabaFiTamyiz.JK000533-ara1.mARkdown";
const bukhariSource =
  "https://github.com/OpenITI/0275AH/blob/44e1c36738a2bf5c14dafa232a6ae1891e6171cd/data/0256Bukhari/0256Bukhari.Sahih/0256Bukhari.Sahih.JK000110-ara1.completed";
export const bukhariReuseGuide =
  "https://github.com/yaqub0r/sahih-al-bukhari/blob/8d0bbc3fcce87d13aa001381ed43b0a9508af20c/docs/reuse.md";
export const historicalIsabahGuide =
  "https://github.com/yaqub0r/al-isabah/blob/7f4f8564eef5a9f30ee6dd93133549bc64d14156/SCHOLARLY_CONTENT_RIGHTS.md";

export function reuseSection(
  book: "al-isabah" | "sahih-al-bukhari",
  guide?: string,
  mixed = false,
) {
  const biography = book === "al-isabah";
  const current = !biography || Boolean(guide);
  const english =
    (biography ? "Al-Isabah" : "The Sahih al-Bukhari project") +
    "’s English translation" +
    (mixed ? " in the successor release" : "") +
    " is licensed under " +
    (current ? "CC BY 4.0." : "CC BY-NC-SA 4.0.") +
    (mixed
      ? " Earlier translations in this edition retain CC BY-NC-SA 4.0."
      : "");
  return {
    id: "reuse-and-credit",
    title: "Reuse and credit",
    paragraphs: [],
    items: [
      (biography
        ? "Ibn Hajar al-Asqalani’s"
        : "Muhammad ibn Ismail al-Bukhari’s") +
        " medieval Arabic text is in the public domain.",
      "The digital Arabic text comes from OpenITI.",
      english,
    ],
    links: [
      { label: "OpenITI", url: biography ? alIsabahSource : bukhariSource },
      {
        label: current ? "CC BY 4.0" : "CC BY-NC-SA 4.0",
        url: current ? ccBy : ccByNcSa,
      },
      {
        label: biography
          ? "Al-Isabah source notice"
          : "Sahih al-Bukhari source notice",
        url: guide ?? (biography ? historicalIsabahGuide : bukhariReuseGuide),
      },
    ],
  };
}

export function biographyReuse(summary: ReviewCorpusSummary) {
  if (!("cohorts" in summary.corpus)) return reuseSection("al-isabah");
  const populated = summary.corpus.cohorts.filter(
    (c) => c.membership.itemCount > 0,
  );
  const successor = populated.find((c) => {
    if (!("releaseTag" in c.upstream)) return false;
    const commit = c.upstream.releaseTag.replace(/^public-working-/, "");
    const pin = pins[commit];
    return (
      pin &&
      c.id === "distribution:" + commit.slice(0, 12) &&
      c.upstream.assetSha256 === pin.archiveSha256 &&
      c.rights.englishTranslation.license.spdx === "CC-BY-4.0" &&
      c.rights.englishTranslation.license.url === ccBy &&
      c.rights.englishTranslation.attribution === "Al-Isabah project"
    );
  });
  if (!successor || !("releaseTag" in successor.upstream))
    return reuseSection("al-isabah");
  const guide =
    "https://github.com/yaqub0r/al-isabah/blob/" +
    successor.upstream.releaseTag.slice("public-working-".length) +
    "/docs/issue-103-successor-notice.md";
  const includesEarlierTerms = populated.some(
    (cohort) =>
      cohort.rights.englishTranslation.license.spdx === "CC-BY-NC-SA-4.0",
  );
  return reuseSection("al-isabah", guide, includesEarlierTerms);
}
