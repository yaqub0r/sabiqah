import type { ViewEntry } from "./bookView";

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

export function sectionTitle(record: BukhariRecord) {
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
const kinds: Record<string, string> = {
  heading: "Heading",
  chain: "Chain",
  report: "Report",
  comment: "Comment",
  poetry: "Poetry",
  entry: "Entry",
};
const categories: Record<string, string> = {
  source: "Source",
  translation: "Translation",
  structure: "Structure",
};
const en = (text: string) => ({ language: "en" as const, text });
const ar = (text: string) => ({ language: "ar" as const, text });

export function projectRecord(record: BukhariRecord): ViewEntry {
  const graph = record.isnad;
  const evidence: ViewEntry["evidence"] = [];
  if (graph) {
    const lines: ViewEntry["evidence"][number]["lines"] = [ar(graph.note)];
    if (!graph.paths.length)
      lines.push(
        en("No transmission path is recorded for this heading or comment."),
      );
    evidence.push({ title: "Source structure and transmission paths", lines });
    for (const path of graph.paths) {
      const lines: ViewEntry["evidence"][number]["lines"] = [ar(path.note)];
      for (const [index, id] of path.nodeIds.entries()) {
        const node = graph.nodes.find((node) => node.id === id)!;
        if (node.arabic) lines.push(ar(node.arabic));
        else
          lines.push(
            en(
              node.kind === "compiler"
                ? "Implicit compiler"
                : "Unspecified link",
            ),
          );
        lines.push(en(`${node.kind} · ${node.status}`), ar(node.note));
        const edge = graph.edges.find(
          (edge) => edge.id === path.edgeIds[index],
        );
        if (edge) {
          if (edge.arabicWording) lines.push(ar(edge.arabicWording));
          lines.push(en(edge.mode), ar(edge.note));
        }
      }
      evidence.push({
        title: `Path ${path.id} · ${path.kind} · ${path.status}`,
        lines,
      });
    }
    for (const report of graph.reports) {
      evidence.push({
        title: `Report ${report.id} · ${report.status}`,
        lines: [
          en(
            `Source offsets ${report.start}–${report.end} · paths ${report.pathIds.join(", ") || "none"}`,
          ),
          ar(report.note),
        ],
      });
    }
    for (const segment of record.segments ?? []) {
      evidence.push({
        title: `${segment.kind} · source offsets ${segment.start}–${segment.end}`,
        lines: [ar(segment.arabic)],
      });
    }
    if (graph.status === "uncertain") evidence[0].title += " · uncertain";
  }
  return {
    id: record.sourceUnitId,
    ordinal: record.sourceOrdinal,
    number: record.printedHadithNumber,
    label:
      record.printedHadithNumber === null
        ? kinds[record.kind]
        : `Hadith ${record.printedHadithNumber}`,
    arabic: record.arabic,
    english: record.english,
    review: record.humanReview,
    disclosures: record.uncertainties.map((note) => ({
      label:
        categories[note.category] +
        (note.reportId ? " · " + note.reportId : ""),
      text: note.summary,
    })),
    evidence,
  };
}
