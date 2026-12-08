import authority from "../../../../evidence/source-authorities/al-isabah.v1.json";
import compatibility from "../../../../packages/release-model/src/al-isabah-governance.compatibility.json";

// Reuse the reviewed repository records; About pages must not invent a new
// source pin or imply that the governance pin is the active corpus release.
export const alIsabahSource = authority;
export const alIsabahGovernance = compatibility.upstream;
