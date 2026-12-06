import { AboutPage, ContactPage } from "./ContentPages";
import { V2CustomerShell } from "./V2CustomerPages";

/** v2 about page; reused content, v2 shell, not v1. */
export function V2AboutPage() {
  return (
    <V2CustomerShell
      title="About us"
      eyebrow="CREWWW v2 / about"
      atmosphere="studio"
    >
      <AboutPage />
    </V2CustomerShell>
  );
}

/** v2 contact page; reused content, v2 shell, not v1. */
export function V2ContactPage() {
  return (
    <V2CustomerShell
      title="Contact us"
      eyebrow="CREWWW v2 / contact"
      atmosphere="studio"
    >
      <ContactPage />
    </V2CustomerShell>
  );
}
