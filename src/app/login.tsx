import { useState } from "react";
import { Image, KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { Redirect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSession } from "../lib/session";
import { useT } from "../lib/i18n";
import { errorMessage } from "../lib/errors";
import { ApiError } from "../lib/api";
import { Banner, Button, Field, PasswordField, colors, font, radius, space } from "../components/ui";

export default function Login() {
  const { t } = useT();
  const { me, login } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  // Asked for after the password is accepted on an account with two-step sign-in.
  const [needsCode, setNeedsCode] = useState(false);
  const [code, setCode] = useState("");
  if (me) return <Redirect href="/(app)/(tabs)" />;

  const submit = async () => {
    setTouched(true);
    if (!email.trim() || !password || (needsCode && !code.trim())) return;
    setBusy(true);
    setError(null);
    try {
      await login(email.trim(), password, needsCode ? code.trim() : undefined);
    } catch (e) {
      if (e instanceof ApiError && e.reason === "mfa_required") {
        setNeedsCode(true);
        setTouched(false);
      } else {
        setError(errorMessage(t, e));
      }
      setBusy(false);
    }
  };

  const required = t("validation.required");
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: space.xl - 4, gap: space.xl }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: "center", gap: space.md }}>
            <Image source={require("../../assets/brand/logo.png")} accessibilityLabel="Navo" resizeMode="contain" style={{ width: 180, height: 64 }} />
            <Text accessibilityRole="header" style={{ fontSize: font.headline, fontWeight: "800", color: colors.text, textAlign: "center" }}>{t("login.title")}</Text>
            <Text style={{ fontSize: font.small + 1, color: colors.muted, textAlign: "center" }}>{t("login.subtitle")}</Text>
          </View>
          <View style={{ backgroundColor: colors.card, borderRadius: radius.xl, padding: space.xl - 4, gap: space.lg, shadowColor: colors.shadow, shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 }}>
            {error && <Banner tone="red">{error}</Banner>}
            <Field id="login-email" label={t("login.email")} value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email"
              textContentType="username" returnKeyType="next" error={touched && !email.trim() ? required : undefined} />
            <PasswordField id="login-password" label={t("login.password")} value={password} onChangeText={setPassword} autoComplete="password" textContentType="password"
              returnKeyType={needsCode ? "next" : "go"} onSubmitEditing={() => void submit()} error={touched && !password ? required : undefined} />
            {needsCode && (
              <Field id="login-code" label={t("login.code")} value={code} onChangeText={setCode} autoFocus autoCapitalize="none" autoComplete="one-time-code" textContentType="oneTimeCode"
                keyboardType="number-pad" onSubmitEditing={() => void submit()} hint={t("login.codeHint")} error={touched && !code.trim() ? required : undefined} />
            )}
            <Button testID="login-submit" label={t("login.submit")} onPress={() => void submit()} busy={busy} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
