import { Button, TextField } from "@juninmd/sonido";
import { Save } from "lucide-react";
import { isValidRaKey, isValidRaUser } from "../platform/retroAchievements";
import { useSecrets } from "../state/secrets";
import { useTrophies } from "../state/trophies";
import { useUi } from "../state/ui";
import { useDraft } from "./useDraft";

/** RetroAchievements username + Web API key; the key goes to the OS vault like the Steam one. */
export function RetroAchievementsSettings() {
  const { raUser, raKey, setRetroAchievements } = useSecrets();
  const toast = useUi((s) => s.toast);
  const [user, setUser, resetUser] = useDraft(raUser);
  const [key, setKey, resetKey] = useDraft(raKey);
  const userOk = !user.trim() || isValidRaUser(user);
  const keyOk = !key.trim() || isValidRaKey(key);
  const ready = (isValidRaUser(user) && isValidRaKey(key)) || (!user.trim() && !key.trim());

  const save = async () => {
    await setRetroAchievements({ raUser: user, raKey: key });
    resetUser();
    resetKey();
    useTrophies.setState({ status: "idle" });
    toast(user.trim() ? "RetroAchievements conectado" : "RetroAchievements desconectado");
  };

  return (
    <section className="panel narrow">
      <h3 aria-level={2}>RetroAchievements (opcional)</h3>
      <p className="muted small">Mostra as conquistas dos jogos emulados na tela Troféus. Use seu usuário e a chave da Web API da sua conta; a chave fica no cofre do sistema e nunca vai para logs nem para o backup. A chave está no site retroachievements.org, em Configurações → Keys.</p>
      <div className="fields">
        <TextField label="Usuário" value={user} maxLength={32} autoComplete="off" error={userOk ? undefined : "2 a 32 letras, números ou _"} onChange={(e) => setUser(e.target.value)} />
        <TextField label="Chave da Web API" type="password" value={key} maxLength={64} autoComplete="off" error={keyOk ? undefined : "Chave inválida"} onChange={(e) => setKey(e.target.value)} />
      </div>
      <div className="actions">
        <Button disabled={!ready} onClick={() => void save()}><Save size={15} aria-hidden /> Salvar</Button>
      </div>
    </section>
  );
}
