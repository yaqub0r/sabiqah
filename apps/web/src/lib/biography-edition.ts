export function biographyEdition(): string | undefined {
  return typeof document === "undefined"
    ? undefined
    : document.body.dataset.biographyEdition;
}

export function biographyApi(path: string) {
  const edition = biographyEdition();
  return edition ? path + "?edition=" + encodeURIComponent(edition) : path;
}

export function biographyRoot() {
  const edition = biographyEdition();
  return (
    "/works/al-isabah/" +
    (edition ? "editions/" + encodeURIComponent(edition) + "/" : "")
  );
}

export function biographyReturnTo(fallback: string) {
  if (!biographyEdition()) return fallback;
  const page = window.location.pathname.includes("/review/") ? "review/" : "";
  return biographyRoot() + page + window.location.search + window.location.hash;
}
