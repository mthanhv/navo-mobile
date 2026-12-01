import { useState } from "react";
import { Redirect, Stack } from "expo-router";
import { api } from "../../lib/api";
import { useSession } from "../../lib/session";
import { useT } from "../../lib/i18n";
import { errorMessage } from "../../lib/errors";
import { Banner, Button, Card, EmptyState, FormScreen, Loading, PageHeader, PasswordField, Screen } from "../../components/ui";

/** A password an admin set is temporary: the person chooses their own before anything else. */
function PasswordChangeRequired() {
  const { t } = useT();
  const { logout, refresh } = useSession();
  const [v, setV] = useState({ current: "", next: "", repeat: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    if (v.next !== v.repeat) { setError(t("account.mismatch")); return; }
    setBusy(true); setError(null);
    try {
      await api("/me/password", { method: "POST", body: { current_password: v.current, new_password: v.next } });
      await refresh();
    } catch (e) {
      setError(errorMessage(t, e)); setBusy(false);
    }
  };
  return (
    <FormScreen header={<PageHeader title={t("invite.mustChangeTitle")} subtitle={t("mobile.mustChange")} />}
      footer={<Button testID="pw-save" label={t("invite.save")} busy={busy} onPress={() => void save()} />}>
      {error && <Banner tone="red">{error}</Banner>}
      <Card>
        <PasswordField id="pw-current" label={t("invite.temporary")} value={v.current} onChangeText={(x) => setV({ ...v, current: x })} />
        <PasswordField id="pw-next" label={t("account.new")} hint={t("account.hint")} value={v.next} onChangeText={(x) => setV({ ...v, next: x })} />
        <PasswordField id="pw-repeat" label={t("account.repeat")} value={v.repeat} onChangeText={(x) => setV({ ...v, repeat: x })} />
      </Card>
      <Button testID="sign-out" label={t("nav.signOut")} tone="ghost" icon="log-out-outline" onPress={() => void logout()} />
    </FormScreen>
  );
}

/** Production requires admins to turn on two-step sign-in, which is set up on the web. */
function TwoStepRequired() {
  const { t } = useT();
  const { logout } = useSession();
  return (
    <Screen header={<PageHeader title={t("login.code")} />}>
      <EmptyState icon="shield-checkmark-outline" title={t("mobile.twoStepRequired")} />
      <Button testID="sign-out" label={t("nav.signOut")} tone="outline" icon="log-out-outline" onPress={() => void logout()} />
    </Screen>
  );
}

/** Every signed-in screen; deep links without a session go to login. */
export default function AppLayout() {
  const { me, ready } = useSession();
  // Screens mount only once the saved session is loaded, so their first requests carry the token.
  if (!ready) return <Loading />;
  if (!me) return <Redirect href="/login" />;
  if (me.user.password_change_required) return <PasswordChangeRequired />;
  if (me.user.mfa_enrollment_required) return <TwoStepRequired />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
