import verifiedRelease from "../../../../.runtime/bukhari-reader.json";

export interface BukhariRecord {
  sourceUnitId: string;
  sourceOrdinal: number;
  bookSection: string;
  printedHadithNumber: number | null;
  kind: string;
  arabic: string;
  english: string;
  humanReview: "unreviewed";
  segments?: { start: number; end: number; kind: string; arabic: string }[];
  uncertainties: {
    category: string;
    reportId?: string | null;
    summary: string;
  }[];
  isnad?: {
    status: string;
    note: string;
    nodes: {
      id: string;
      arabic: string | null;
      kind: string;
      status: string;
      note: string;
    }[];
    edges: {
      id: string;
      from: string;
      to: string;
      mode: string;
      note: string;
      arabicWording: string | null;
    }[];
    paths: {
      id: string;
      kind: string;
      status: string;
      nodeIds: string[];
      edgeIds: string[];
      note: string;
    }[];
    reports: {
      id: string;
      start: number;
      end: number;
      status: string;
      pathIds: string[];
      note: string;
    }[];
  };
}

// Generated only by the fail-closed verifier before Astro starts. Never served
// directly or sourced from a mutable upstream working tree.
export const bukhari = verifiedRelease as {
  records: BukhariRecord[];
  releaseUrl: string;
  manifest: {
    releaseId: string;
    repositoryCommit: string;
    reviewCounts: { "human-reviewed": number; unreviewed: number };
    proposal: {
      scope: { completeWork: boolean; numberedReportCount: number };
      rights: {
        attribution: string;
        arabicBasis: string;
        residualRisk: string;
        excludedMaterial: string[];
      };
      sourceAuthority: { edition: string; limitations: string[] };
    };
  };
};

type BukhariSection = {
  id: string;
  title: string;
  records: BukhariRecord[];
};

function sectionTitle(record: BukhariRecord) {
  if (record.bookSection === "opening") return "Beginning of Revelation";
  if (record.bookSection === "faith") return "Book of Faith";
  if (record.kind === "heading") {
    const heading = record.english.trim();
    const text = heading.replace(/^\(?\s*\d+(?:\.\s*|\s+)/, "");
    const unwrapped = heading.startsWith("(")
      ? text.replace(/\)\.?$/, "")
      : text;
    const title = unwrapped.replace(/\.$/, "").trim();
    if (title) return title;
  }
  return record.bookSection.replace("source-division-", "Source division ");
}

const sections = new Map<string, BukhariSection>();
for (const record of bukhari.records) {
  let section = sections.get(record.bookSection);
  if (!section) {
    section = {
      id: record.bookSection,
      title: sectionTitle(record),
      records: [],
    };
    sections.set(record.bookSection, section);
  }
  section.records.push(record);
}

export const bukhariSections = [...sections.values()];
