// Versioned, derived search data. The canonical strings are kept in the edition.
export const searchFile = "phrase-search-v1.json";
const bytes = 8192;
const words = /[\p{L}\p{N}][\p{L}\p{N}\p{M}\u0640]*/gu;

function tokens(text: string) {
  return Array.from(text.matchAll(words), (match) => ({
    word: match[0]
      .normalize("NFKD")
      .replace(/[\p{M}\u0640]/gu, "")
      .toLowerCase(),
    start: match.index,
    end: match.index + match[0].length,
  }));
}

function keys(terms: string[]) {
  return terms.length === 1
    ? terms
    : terms.slice(1).map((term, i) => terms[i] + " " + term);
}

function positions(key: string) {
  let a = 2166136261,
    b = 5381;
  for (const character of key) {
    const code = character.codePointAt(0)!;
    a = Math.imul(a ^ code, 16777619);
    b = Math.imul(b, 33) ^ code;
  }
  return [a, b, a + b, a + 3 * b].map((hash) => hash & (bytes * 8 - 1));
}

export function sectionSearchFilter(texts: Iterable<string>) {
  const filter = new Uint8Array(bytes);
  function add(key: string) {
    for (const bit of positions(key)) filter[bit >> 3]! |= 1 << (bit & 7);
  }
  for (const text of texts) {
    const terms = tokens(text).map((token) => token.word);
    for (const term of terms) add(term);
    for (const pair of keys(terms)) add(pair);
  }
  return btoa(String.fromCharCode(...filter));
}

export function searchTerms(query: string) {
  return tokens(query).map((token) => token.word);
}

const base64 =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function sectionSearchMatcher(terms: string[]) {
  const bits = keys(terms)
    .flatMap(positions)
    .map((bit) => {
      // Base64 streams each byte most-significant bit first.
      const offset = (bit & ~7) + (7 - (bit & 7));
      return {
        character: Math.floor(offset / 6),
        mask: 1 << (5 - (offset % 6)),
      };
    });
  return (encoded: string) => {
    if (encoded.length !== Math.ceil(bytes / 3) * 4)
      throw Error("Invalid phrase search filter");
    return bits.every(({ character, mask }) => {
      const value = base64.indexOf(encoded.charAt(character));
      return value >= 0 && (value & mask) !== 0;
    });
  };
}

export function phraseExcerpt(text: string, terms: string[]) {
  if (!terms.length) return null;
  const indexed = tokens(text);
  const start = indexed.findIndex(
    (token, i) =>
      token.word === terms[0] &&
      terms.every((term, offset) => indexed[i + offset]?.word === term),
  );
  if (start < 0) return null;
  const end = start + terms.length - 1;
  const first = start <= 9 ? 0 : indexed[start - 9]!.start;
  const last =
    end + 11 >= indexed.length - 1 ? text.length : indexed[end + 11]!.end;
  return {
    before: (first ? "…" : "") + text.slice(first, indexed[start]!.start),
    match: text.slice(indexed[start]!.start, indexed[end]!.end),
    after:
      text.slice(indexed[end]!.end, last) + (last < text.length ? "…" : ""),
  };
}
