import { isDeepStrictEqual } from "node:util";
import { sha256 } from "../../packages/release-model/src/bookView.ts";
import {
  parseReviewCorpusIndex,
  parseReviewCorpusSection,
  parseReviewCorpusSummary,
} from "../../packages/release-model/src/reviewCorpus.ts";

export function biographyFiles(m) {
  return [
    ...Object.entries(m.resources).map(([name, digest]) => [
      name + ".json",
      digest,
    ]),
    ...m.itemGroups.map(({ id, sha256 }) => [
      "item-groups/" + id + ".json",
      sha256,
    ]),
  ];
}

export async function validateBiography(m, readSection, readResource) {
  async function verified(path, expected) {
    const value = await readResource(path, expected);
    if (typeof value !== "string" || (await sha256(value)) !== expected)
      throw Error("Biography resource checksum mismatch: " + path);
    return JSON.parse(value);
  }
  const summary = parseReviewCorpusSummary(
    await verified("summary.json", m.resources.summary),
  );
  const index = parseReviewCorpusIndex(
    await verified("index.json", m.resources.index),
  );
  const exclusions = await verified("exclusions.json", m.resources.exclusions);
  if (
    summary.schemaVersion !== "5.0.0" ||
    index.schemaVersion !== "5.0.0" ||
    exclusions.corpusId !== m.corpusId ||
    index.corpusId !== m.corpusId ||
    summary.corpus.id !== m.corpusId ||
    summary.work.slug !== m.book ||
    summary.work.titleEn !== m.title ||
    summary.work.titleAr !== m.arabicTitle
  )
    throw Error("Biography corpus binding mismatch");
  const cohorts = new Map(summary.corpus.cohorts.map((c) => [c.id, c]));
  if (cohorts.size !== summary.corpus.cohorts.length)
    throw Error("Duplicate rights cohort ID");
  const membership = new Map();
  for (const cohort of cohorts.values()) {
    for (const url of [
      cohort.source.repository,
      cohort.rights.arabicSource.license.url,
      cohort.rights.englishTranslation.license.url,
    ])
      if (new URL(url).protocol !== "https:")
        throw Error("Biography source and rights links require HTTPS");
    for (const id of cohort.membership.itemIds) {
      if (membership.has(id))
        throw Error("Duplicate biography rights cohort membership");
      membership.set(id, cohort.id);
    }
  }
  const listed = new Map(index.items.map((item) => [item.id, item]));
  if (
    listed.size !== index.items.length ||
    listed.size !== membership.size ||
    listed.size !== summary.counts.entries + summary.counts.passages
  )
    throw Error("Incomplete biography inventory");
  const sectionItems = new Map();
  for (const ref of m.sections) {
    const raw = await readSection(ref.id, ref.sha256);
    if ((await sha256(raw)) !== ref.sha256)
      throw Error("Biography section checksum mismatch");
    const data = JSON.parse(raw);
    const section = parseReviewCorpusSection(data);
    if (
      section.schemaVersion !== "5.0.0" ||
      section.corpusId !== m.corpusId ||
      section.id !== ref.id ||
      section.items.length !== ref.count
    )
      throw Error("Biography section binding mismatch");
    for (const original of data.items) {
      const item = listed.get(original.id),
        cohort = cohorts.get(original.cohortId);
      if (
        !item ||
        !cohort ||
        original.corpusId !== m.corpusId ||
        original.schemaVersion !== "5.0.0" ||
        original.publicEligibility !== "eligible" ||
        original.volume !== section.volume ||
        membership.get(item.id) !== original.cohortId ||
        item.cohortId !== original.cohortId ||
        item.sectionId !== ref.id ||
        item.kind !== original.kind ||
        item.titleEn !== original.title.en ||
        item.titleAr !== original.title.ar ||
        item.humanReview !== original.humanReview ||
        sectionItems.has(item.id) ||
        !isDeepStrictEqual(
          original.source?.rightsMatrix,
          cohort.rights.matrix,
        ) ||
        !isDeepStrictEqual(
          original.source?.englishRights,
          cohort.rights.englishTranslation,
        ) ||
        !isDeepStrictEqual(
          original.source?.license,
          cohort.rights.arabicSource.license,
        ) ||
        original.source.attribution !==
          cohort.rights.arabicSource.attribution ||
        original.source.authorityId !== cohort.source.authorityId ||
        original.source.sourceCommit !== cohort.source.commit ||
        original.source.sourceArtifactSha256 !== cohort.source.artifactSha256
      )
        throw Error(
          "Biography item source, rights, review or section binding mismatch: " +
            original.id,
        );
      sectionItems.set(item.id, await sha256(JSON.stringify(original)));
    }
  }
  if (sectionItems.size !== listed.size)
    throw Error("Missing biography section items");
  for (const group of m.itemGroups) {
    const contents = await verified(
      "item-groups/" + group.id + ".json",
      group.sha256,
    );
    for (const [id, bytes] of Object.entries(contents)) {
      const item = JSON.parse(bytes);
      if (
        typeof bytes !== "string" ||
        item.id !== id ||
        (await sha256(id)).slice(0, 2) !== group.id ||
        (await sha256(JSON.stringify(item))) !== sectionItems.get(id)
      )
        throw Error("Biography item lookup differs from its section");
      sectionItems.delete(id);
    }
  }
  if (sectionItems.size) throw Error("Incomplete biography item lookup");
}
