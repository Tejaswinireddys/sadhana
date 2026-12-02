import { useEffect } from "react";
import { KEYS, readString } from "@/lib/localPrefs";
import { welcomeEntryShouldReload, welcomeEntryTarget } from "@/lib/welcomeGate";
import { createRoot } from "react-dom/client";
import { Router, useLocation } from "wouter";
import { ThemeProvider } from "@/components/ThemeProvider";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { LegalConsentBanner } from "@/components/LegalConsentBanner";
import Landing from "@/pages/Landing";
import "./index.css";

function WelcomeEntry() {
  const [path] = useLocation();
  const target = welcomeEntryTarget({ pathname: path, search: window.location.search, hash: window.location.hash }, {
    welcomeSeen: !!readString(KEYS.welcomeSeen),
    onboardingDone: !!readString(KEYS.onboardingDone),
  });
  let alreadyReloaded = false;
  try {
    alreadyReloaded = target !== null && sessionStorage.getItem("sadhana.welcome.reload") === target;
  } catch {
    alreadyReloaded = false;
  }
  const reload = welcomeEntryShouldReload(target, alreadyReloaded);
  useEffect(() => {
    if (target === null) {
      // The landing itself rendered, so the next Start may navigate again.
      try { sessionStorage.removeItem("sadhana.welcome.reload"); } catch { /* ignore */ }
      return;
    }
    if (!reload) return;
    try {
      sessionStorage.setItem("sadhana.welcome.reload", target);
    } catch {
      /* A private-mode store still gets the one navigation below. */
    }
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `sadhana_welcome_seen=1; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    window.location.replace(target);
  }, [reload, target]);
  if (target !== null && !reload) {
    return (
      <p role="status" className="mx-auto max-w-md px-6 py-16 text-center text-sm">
        This address opened the welcome page instead of the practice finder.{" "}
        <a className="font-medium underline" href={target}>Open the finder</a>
      </p>
    );
  }
  if (target !== null) return <p role="status">Opening your practice…</p>;
  return <ThemeProvider><LegalConsentBanner /><Landing /></ThemeProvider>;
}
createRoot(document.getElementById("root")!).render(
  <ErrorBoundary><Router><WelcomeEntry /></Router></ErrorBoundary>,
);
