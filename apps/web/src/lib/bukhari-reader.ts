import {
  readReaderPreferences,
  saveReaderPreferences,
  type ReadingPreferences,
} from "./reader-preferences";

export async function revealRequestedRecord() {
  const hash = window.location.hash;
  if (!/^#[a-z0-9][a-z0-9-]{0,119}$/.test(hash)) return;
  await document.fonts.ready;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (window.location.hash === hash)
        document
          .getElementById(hash.slice(1))
          ?.scrollIntoView({ block: "start", behavior: "instant" });
    }),
  );
}

export function enhanceBukhariReader(reader: HTMLElement) {
  const sections =
    reader.querySelector<HTMLDetailsElement>(".bukhari-sections");
  const records = reader.querySelector<HTMLElement>(".bukhari-records");
  if (
    !sections ||
    !records ||
    typeof HTMLDialogElement === "undefined" ||
    typeof HTMLDialogElement.prototype.showModal !== "function"
  )
    return;
  const jump = reader.querySelector<HTMLDetailsElement>(".bukhari-jump");
  const note = reader.querySelector(".book-edition-note");
  const preferences = readReaderPreferences();
  const controls = document.createElement("div");
  controls.innerHTML = `
    <div class="reader-toolbar" aria-label="Reader controls">
      <button type="button" data-open="contents" class="reader-book-search" aria-haspopup="dialog">Contents</button>
      <div class="reader-layout-actions">
        <div class="reader-modes" role="group" aria-label="Reading layout">
          <button type="button" data-mode="bilingual">Bilingual</button>
          <button type="button" data-mode="reading">Reading</button>
        </div>
        <button type="button" data-open="settings" class="reader-book-search" aria-haspopup="dialog">Reading settings</button>
      </div>
    </div>
    <div class="reader-section-actions">
      ${jump ? '<button class="reader-text-button" type="button" data-open="reports" aria-haspopup="dialog">Go to hadith</button>' : ""}
      <button class="reader-text-button" type="button" data-open="chapter" aria-haspopup="dialog">Chapter info</button>
    </div>
    <dialog class="reader-dialog reader-drawer reader-drawer-left" aria-label="Contents" data-panel="contents">
      <header class="reader-dialog-header"><h2>Contents</h2><button class="reader-icon" type="button" data-close aria-label="Close contents">×</button></header>
    </dialog>
    <dialog class="reader-dialog" aria-label="Go to hadith" data-panel="reports">
      <header class="reader-dialog-header"><h2>Go to hadith</h2><button class="reader-icon" type="button" data-close aria-label="Close report list">×</button></header>
    </dialog>
    <dialog class="reader-dialog" aria-label="Chapter info" data-panel="chapter">
      <header class="reader-dialog-header"><h2>Chapter info</h2><button class="reader-icon" type="button" data-close aria-label="Close chapter info">×</button></header>
    </dialog>
    <dialog class="reader-dialog reader-drawer reader-drawer-right" aria-label="Reading settings" data-panel="settings">
      <header class="reader-dialog-header"><h2>Reading settings</h2><button class="reader-icon" type="button" data-close aria-label="Close settings">×</button></header>
      <fieldset class="reader-theme-options"><legend>Theme</legend><div>
        <label><input type="radio" name="bukhari-theme" value="paper">Paper</label>
        <label><input type="radio" name="bukhari-theme" value="low-glare">Low glare</label>
        <label><input type="radio" name="bukhari-theme" value="dark">Dark</label>
      </div></fieldset>
      <label>Reading language
        <select name="bukhari-language"><option value="en">English</option><option value="ar">Arabic</option></select>
      </label>
      <label>English text size <output></output><input type="range" name="bukhari-english" min="16" max="32" aria-label="English text size"></label>
      <label>Arabic text size <output></output><input type="range" name="bukhari-arabic" min="22" max="40" aria-label="Arabic text size"></label>
      <button type="button" data-close class="reader-done">Done</button>
    </dialog>
  `;

  const select = controls.querySelector<HTMLSelectElement>(
    "[name=bukhari-language]",
  )!;
  const english = controls.querySelector<HTMLInputElement>(
    "[name=bukhari-english]",
  )!;
  const arabic = controls.querySelector<HTMLInputElement>(
    "[name=bukhari-arabic]",
  )!;
  const themeChoices = controls.querySelectorAll<HTMLInputElement>(
    "[name=bukhari-theme]",
  );
  const modeButtons =
    controls.querySelectorAll<HTMLButtonElement>("[data-mode]");
  function render() {
    reader.dataset.readerTheme = preferences.theme;
    reader.dataset.readingMode = preferences.mode;
    reader.dataset.readingLanguage = preferences.language;
    for (const language of ["english", "arabic"] as const)
      reader.style.setProperty(
        "--bukhari-" + language,
        preferences[language] / 16 + "rem",
      );
    select.value = preferences.language;
    for (const [slider, value] of [
      [english, preferences.english],
      [arabic, preferences.arabic],
    ] as const) {
      slider.value = String(value);
      slider.parentElement!.querySelector("output")!.value = value + "px";
    }
    themeChoices.forEach((radio) => {
      radio.checked = radio.value === preferences.theme;
    });
    modeButtons.forEach((button) =>
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.mode === preferences.mode),
      ),
    );
  }
  function update(next: Partial<ReadingPreferences>) {
    Object.assign(preferences, next);
    render();
    saveReaderPreferences(preferences);
  }
  const contents = controls.querySelector<HTMLDialogElement>(
    '[data-panel="contents"]',
  )!;
  const reports = controls.querySelector<HTMLDialogElement>(
    '[data-panel="reports"]',
  )!;
  const chapter = controls.querySelector<HTMLDialogElement>(
    '[data-panel="chapter"]',
  )!;
  function addContents(
    panel: HTMLDialogElement,
    navigation: HTMLElement,
    label: string,
  ) {
    const field = document.createElement("label");
    field.textContent = label;
    const search = document.createElement("input");
    search.type = "search";
    field.append(search);
    const links = navigation.querySelectorAll("a");
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    search.addEventListener("input", () => {
      const query = search.value.trim().toLocaleLowerCase();
      let matches = 0;
      links.forEach((link) => {
        link.hidden = !link.textContent?.toLocaleLowerCase().includes(query);
        if (!link.hidden) matches += 1;
      });
      status.textContent = matches ? "" : "No matches.";
    });
    panel.append(field, status, navigation);
  }
  addContents(
    contents,
    sections.querySelector("nav")!,
    "Find a reading section",
  );
  if (jump)
    addContents(reports, jump.querySelector("nav")!, "Find a hadith number");
  const title = document.createElement("p");
  title.textContent = reader.querySelector("h1")?.textContent?.trim() ?? "";
  chapter.append(title);
  if (note) chapter.append(note);
  sections.remove();
  jump?.remove();
  records.before(controls);

  modeButtons.forEach((button) =>
    button.addEventListener("click", () =>
      update({
        mode: button.dataset.mode === "reading" ? "reading" : "bilingual",
      }),
    ),
  );
  select.addEventListener("change", () =>
    update({ language: select.value === "ar" ? "ar" : "en" }),
  );
  english.addEventListener("input", () =>
    update({ english: english.valueAsNumber }),
  );
  arabic.addEventListener("input", () =>
    update({ arabic: arabic.valueAsNumber }),
  );
  themeChoices.forEach((radio) =>
    radio.addEventListener("change", () =>
      update({
        theme:
          radio.value === "dark"
            ? "dark"
            : radio.value === "low-glare"
              ? "low-glare"
              : "paper",
      }),
    ),
  );
  controls
    .querySelectorAll<HTMLButtonElement>("[data-open]")
    .forEach((button) => {
      const panel = controls.querySelector<HTMLDialogElement>(
        `[data-panel="${button.dataset.open}"]`,
      )!;
      button.addEventListener("click", () => {
        const overflow = document.body.style.overflow;
        panel.showModal();
        document.body.style.overflow = "hidden";
        panel.addEventListener(
          "close",
          () => {
            document.body.style.overflow = overflow;
            button.focus({ preventScroll: true });
          },
          { once: true },
        );
      });
      panel.addEventListener("keydown", (event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        panel.close();
      });
      panel
        .querySelectorAll("[data-close]")
        .forEach((close) =>
          close.addEventListener("click", () => panel.close()),
        );
    });
  reports.addEventListener("click", (event) => {
    if ((event.target as Element).closest('a[href^="#"]')) reports.close();
  });
  const toolbar = controls.querySelector(".reader-toolbar")!;
  reader.classList.add("reader-experience", "bukhari-enhanced");
  // The wrapper is display:contents so the toolbar can remain sticky across records.
  controls.classList.add("bukhari-toolbar-contents");
  const observer =
    typeof ResizeObserver === "function"
      ? new ResizeObserver(() =>
          reader.style.setProperty(
            "--bukhari-toolbar-height",
            toolbar.getBoundingClientRect().height + "px",
          ),
        )
      : undefined;
  observer?.observe(toolbar);
  render();
}
