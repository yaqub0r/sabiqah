import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import {
  formatVersion,
  identifier,
  legacyFormat,
  parseManifest,
  sha256,
} from "../../packages/release-model/src/bookView.ts";
import {
  projectRecord,
  sectionTitle,
} from "../../packages/release-model/src/bukhariView.ts";

const read = async (path) => JSON.parse(await readFile(path, "utf8"));
const paragraph = (id, title, paragraphs, items = [], links = []) => ({
  id,
  title,
  paragraphs,
  items,
  links,
});
const link = (label, url) => ({ label, url });

export async function prepareBukhari(edition) {
  identifier.parse(edition);
  // Always verify the exact ZIP against its reviewed pin, schema, and closure.
  execFileSync(
    process.env.PYTHON || "python",
    [
      "scripts/ingest_bukhari_distribution.py",
      "--release",
      edition,
      "--edition-output",
    ],
    { stdio: "inherit" },
  );
  const input = await read(`.runtime/book-view-inputs/${edition}.json`);
  const pin = await read(`evidence/releases/${edition}.pin.json`);
  const { manifest: m, records, releaseUrl } = input;
  const { rights, sourceAuthority: authority, scope } = m.proposal;
  const groups = Map.groupBy(records, (record) => record.bookSection);
  const graph = m.contractId === legacyFormat;
  const shards = new Map(),
    sections = [];
  for (const [id, rows] of groups) {
    const body = JSON.stringify(
      graph ? { id, records: rows } : { id, entries: rows.map(projectRecord) },
    );
    sections.push({
      id,
      title: sectionTitle(rows[0]),
      count: rows.length,
      sha256: await sha256(body),
    });
    shards.set(id, body);
  }
  const book = "sahih-al-bukhari";
  const scopeText = `${scope.completeWork ? "Complete" : "Partial"} collection · ${scope.numberedReportCount} numbered reports across ${sections.length} sections.`;
  const review = `Public working edition · Human scholarly review: ${m.reviewCounts["human-reviewed"]} of ${records.length.toLocaleString("en-US")} records.`;
  const sourceNote = "Text-only source; page references are not scan-verified.";
  const repo = `https://github.com/${pin.repository}`;
  const manifest = parseManifest({
    book,
    edition,
    view: "hadith",
    formatVersion: graph ? legacyFormat : formatVersion,
    title: m.proposal.title,
    arabicTitle: "صحيح البخاري",
    category: "Hadith collection",
    source: {
      repository: pin.repository,
      commit: pin.commit,
      manifestSha256: pin.manifestSha256,
      release: releaseUrl,
      releaseId: edition,
    },
    origin: "consumer-projection",
    introduction:
      "Muhammad ibn Ismail al-Bukhari’s collection, presented in Arabic and working English from the book repository’s pinned public release.",
    scope: scopeText,
    review,
    sourceNote,
    attribution: rights.attribution,
    about: [
      paragraph("working-edition", "A public working edition", [
        scopeText,
        review,
        sourceNote,
        "Each record keeps its source identity, review state, and released uncertainty disclosures.",
      ]),
      paragraph(
        "sources-and-rights",
        "Sources and reuse",
        [
          rights.attribution,
          "Original English and project-authored structure and notes are available under CC BY 4.0. Commercial copying and adaptation are permitted with attribution, a license link, and identification of changes.",
          "The OpenITI corpus notice is CC BY-NC-SA 4.0. It records source provenance; it does not impose a blanket noncommercial restriction on the original English or create copyright in medieval wording. The project’s grant does not license third-party editorial or database rights where they apply.",
          rights.arabicBasis,
          rights.residualRisk,
          "Source edition: " + authority.edition,
        ],
        authority.limitations,
        [
          link("CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"),
          link(
            "OpenITI · CC BY-NC-SA 4.0",
            "https://creativecommons.org/licenses/by-nc-sa/4.0/",
          ),
          link(
            "Reuse and attribution guidance",
            repo +
              "/blob/229821fb0b58f55b215a744f5f900e6aa69799e6/docs/reuse.md",
          ),
        ],
      ),
      paragraph(
        "excluded-material",
        "Excluded material",
        [],
        rights.excludedMaterial,
      ),
      paragraph(
        "review-and-release",
        "Review and release",
        [
          review,
          "Sabiqah presents the released text in bilingual reading sections with expandable source details.",
          ...(graph
            ? [
                "Transmission paths describe the structure of the printed text. Chain authentication is outside the scope of the release.",
              ]
            : []),
        ],
        [],
        [
          link(edition, releaseUrl),
          link("View the pinned book repository", repo + "/tree/" + pin.commit),
        ],
      ),
      paragraph(
        "repository-records",
        "Repository records and corrections",
        [
          "Include the release and stable source unit when reporting a concern.",
        ],
        [],
        [
          link(
            "Attribution and material rights",
            "https://github.com/yaqub0r/sabiqah/blob/main/docs/attribution/sahih-al-bukhari.md",
          ),
          link(
            "Reviewed release pin",
            `https://github.com/yaqub0r/sabiqah/blob/main/evidence/releases/${edition}.pin.json`,
          ),
          link("Discuss corrections in the book repository", repo + "/issues"),
        ],
      ),
    ],
    sections,
  });
  return {
    manifest,
    body: JSON.stringify(manifest),
    readSection: (id) => shards.get(id),
  };
}
