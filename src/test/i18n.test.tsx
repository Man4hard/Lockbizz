import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { I18nProvider, useI18n } from "@/lib/i18n";

function LanguageProbe() {
  const { lang, setLang } = useI18n();
  return <button onClick={() => setLang(lang === "ur" ? "en" : "ur")}>{lang}</button>;
}

describe("dashboard language", () => {
  beforeEach(() => localStorage.clear());

  it("opens in Urdu and right-to-left when no language was chosen", async () => {
    render(<I18nProvider><LanguageProbe /></I18nProvider>);
    expect(screen.getByRole("button", { name: "ur" })).toBeInTheDocument();
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("ur");
      expect(document.documentElement.dir).toBe("rtl");
    });
  });

  it("keeps a previously chosen English language", async () => {
    localStorage.setItem("lb-lang", "en");
    render(<I18nProvider><LanguageProbe /></I18nProvider>);
    await waitFor(() => expect(screen.getByRole("button", { name: "en" })).toBeInTheDocument());
    expect(document.documentElement.dir).toBe("ltr");
  });

  it("remembers switching to English and back to Urdu", () => {
    render(<I18nProvider><LanguageProbe /></I18nProvider>);
    fireEvent.click(screen.getByRole("button", { name: "ur" }));
    expect(localStorage.getItem("lb-lang")).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
    fireEvent.click(screen.getByRole("button", { name: "en" }));
    expect(localStorage.getItem("lb-lang")).toBe("ur");
    expect(document.documentElement.dir).toBe("rtl");
  });
});