import { Alert, Text, View } from "react-native";
import { router } from "expo-router";
import Constants from "expo-constants";
import { useSession } from "../../../lib/session";
import { useT } from "../../../lib/i18n";
import { API_URL } from "../../../lib/api";
import { Avatar, Card, ListGroup, ListRow, PageHeader, Pill, Screen, SectionHeader, Segmented, colors, font, space } from "../../../components/ui";

export default function AccountScreen() {
  const { t, lang, setLang } = useT();
  const { me, logout, can } = useSession();
  const signOut = () => Alert.alert(t("mobile.signOutConfirm"), undefined, [
    { text: t("common.cancel"), style: "cancel" },
    { text: t("nav.signOut"), style: "destructive", onPress: () => void logout() },
  ]);
  return (
    <Screen header={<PageHeader title={t("mobile.tabs.account")} />}>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: space.lg }}>
        <Avatar name={me?.user.full_name ?? ""} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text accessibilityLabel={`${t("mobile.signedInAs")} ${me?.user.full_name ?? ""}`} style={{ fontSize: font.lead + 1, fontWeight: "700", color: colors.text }}>{me?.user.full_name}</Text>
          <Text numberOfLines={1} style={{ fontSize: font.small, color: colors.muted }}>{me?.user.email}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 }}>
            {me?.user.roles.map((r) => <Pill key={r} tone="gray">{t(`roles.${r}`)}</Pill>)}
          </View>
        </View>
      </Card>

      {can("trips.write") && <>
        <SectionHeader title={t("nav.work")} />
        <ListGroup>
          <ListRow testID="account-trips" icon="airplane-outline" title={t("nav.trips")} subtitle={t("mobile.tripsHint")} onPress={() => router.push("/(app)/trips")} />
        </ListGroup>
      </>}

      <SectionHeader title={t("mobile.settings")} />
      <Card>
        <Text style={{ fontSize: font.small, fontWeight: "600", color: colors.textSecondary }}>{t("common.language")}</Text>
        <Segmented label={t("common.language")} value={lang} onChange={setLang} items={[{ key: "vi", label: "Tiếng Việt", testID: "lang-vi" }, { key: "en", label: "English", testID: "lang-en" }]} />
      </Card>

      <ListGroup style={{ marginTop: space.sm }}>
        <ListRow testID="sign-out" icon="log-out-outline" danger title={t("nav.signOut")} onPress={signOut} chevron={false} />
      </ListGroup>

      <View style={{ alignItems: "center", gap: 2, marginTop: space.md }}>
        <Text style={{ fontSize: 12, color: colors.subtle }}>Navo · {t("mobile.version", { version: Constants.expoConfig?.version ?? "" })}</Text>
        <Text style={{ fontSize: 12, color: colors.subtle }}>{t("mobile.apiServer")}: {API_URL}</Text>
      </View>
    </Screen>
  );
}
