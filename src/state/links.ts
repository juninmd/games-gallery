import { errorText } from "../domain/guards";
import { openExternal } from "../platform/runtime";
import { useUi } from "./ui";

/** Opens an allow-listed page and tells the user, with a toast, when it was refused or failed. */
export async function openLink(url: string): Promise<boolean> {
  const { toast } = useUi.getState();
  try {
    if (await openExternal(url)) return true;
    toast("Link bloqueado: endereço fora da lista permitida");
  } catch (e) {
    toast(`Não foi possível abrir: ${errorText(e)}`);
  }
  return false;
}
