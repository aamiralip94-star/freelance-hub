import { useEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

import { WALLET_PATH, ADMIN_PATH } from "@/config/routes";

const APP_NAME = "FreelanceHub";

const PAGE_TITLES = [
  { match: /^\/$/, title: "Home" },
  { match: /^\/login/, title: "Sign In" },
  { match: /^\/register/, title: "Create Account" },
  { match: /^\/dashboard/, title: "Dashboard" },
  { match: /^\/inbox/, title: "Inbox" },
  { match: new RegExp(`^${WALLET_PATH.replace(/\//g, "\\/")}`), title: "Wallet" },
  { match: /^\/orders/, title: "Orders" },
  { match: /^\/checkout/, title: "Checkout" },
  { match: /^\/search/, title: "Search" },
  { match: /^\/gig\//, title: "Gig Details" },
  { match: /^\/seller/, title: "Seller" },
  { match: new RegExp(`^${ADMIN_PATH.replace(/\//g, "\\/")}`), title: "Management" },
  { match: /^\/settings/, title: "Settings" },
  { match: /^\/favorites/, title: "Favorites" },
  { match: /^\/notifications/, title: "Notifications" },
];

const getPageTitle = (pathname) => {
  const entry = PAGE_TITLES.find(({ match }) => match.test(pathname));
  return entry?.title || APP_NAME;
};

const getHashId = (hash) => {
  const rawId = hash.slice(1);
  try {
    return decodeURIComponent(rawId);
  } catch {
    return rawId;
  }
};

export default function ScrollToTop() {
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();

  useEffect(() => {
    document.title = `${getPageTitle(pathname)} | ${APP_NAME}`;
  }, [pathname]);

  useEffect(() => {
    if (navigationType === "POP") return;

    if (hash) {
      const id = getHashId(hash);
      const timer = window.setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
      }, 50);
      return () => window.clearTimeout(timer);
    }

    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, hash, navigationType]);

  return null;
}
