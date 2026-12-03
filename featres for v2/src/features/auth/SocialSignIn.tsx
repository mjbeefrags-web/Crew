import { useEffect, useState } from "react";
import { API_MODE } from "../../config/runtime";
import { apiAuthService } from "../../services/apiAuthService";

const LABELS: Record<string, string> = {
  google: "Google",
  facebook: "Facebook",
  instagram: "Instagram",
};

/**
 * Social sign-in is provider-driven: the API only lists providers whose keys
 * are configured, so this renders nothing in demo mode or before setup.
 */
export function SocialSignIn() {
  const [providers, setProviders] = useState<string[]>([]);

  useEffect(() => {
    if (!API_MODE) return;
    let alive = true;
    void apiAuthService
      .socialProviders()
      .then((list) => {
        if (alive) setProviders(list.map((provider) => provider.name));
      })
      .catch(() => {
        if (alive) setProviders([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (!providers.length) return null;

  return (
    <div className="social-signin">
      <p className="social-signin-divider">or continue with</p>
      <div className="social-signin-buttons">
        {providers.map((provider) => (
          <a
            key={provider}
            className="social-signin-button"
            href={apiAuthService.oauthStartUrl(provider)}
          >
            CONTINUE WITH {LABELS[provider] ?? provider.toUpperCase()}
          </a>
        ))}
      </div>
      <p className="social-signin-note">
        The provider shares your name and email address with the store. You can
        still use a password instead.
      </p>
    </div>
  );
}
