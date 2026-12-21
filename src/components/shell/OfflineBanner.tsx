import { StatusBanner } from "@juninmd/sonido";
import { WifiOff } from "lucide-react";
import { useSyncExternalStore } from "react";
import { offlineNow, subscribeNetStatus } from "../../platform/netStatus";

/** Shows after two network failures in a row; what is already on screen stays as it is. */
export function OfflineBanner() {
  const offline = useSyncExternalStore(subscribeNetStatus, offlineNow, () => false);
  return (
    <StatusBanner show={offline} className="app-offline" icon={<WifiOff size={15} />}>
      Sem conexão. Mostrando os dados salvos; o app tenta de novo na próxima atualização.
    </StatusBanner>
  );
}
