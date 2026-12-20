import { Navigate, useLocation } from "react-router-dom";
import { ADMIN_PATH, WALLET_PATH } from "@/config/routes";

export function LegacyAdminRedirect() {
  const location = useLocation();
  const rest = location.pathname.replace(/^\/admin\/?/, "").replace(/^\/console\/?/, "");
  const target = (rest ? `${ADMIN_PATH}/${rest}` : ADMIN_PATH) + location.search + location.hash;
  return <Navigate to={target} replace />;
}

export function LegacyWalletRedirect() {
  const location = useLocation();
  return <Navigate to={WALLET_PATH + location.search + location.hash} replace />;
}

export function LegacyConsoleRedirect() {
  const location = useLocation();
  const rest = location.pathname.replace(/^\/console\/?/, "");
  const target = (rest ? `${ADMIN_PATH}/${rest}` : ADMIN_PATH) + location.search + location.hash;
  return <Navigate to={target} replace />;
}
