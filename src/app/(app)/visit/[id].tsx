import { useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as Crypto from "expo-crypto";
import { api, upload } from "../../../lib/api";
import { useT } from "../../../lib/i18n";
import { useApi } from "../../../lib/useApi";
import { useSession } from "../../../lib/session";
import { errorMessage } from "../../../lib/errors";
import { formatDate, parseDayInput, todayISO } from "../../../lib/format";
import type { ServiceVisit } from "../../../lib/api-types";
import { AppHeader, Banner, Button, Card, DateField, ErrorBox, Field, FormScreen, ListSkeleton, Meta, PhotoButton, PhotoStrip, Pill, colors, font, radius, space, toneColors } from "../../../components/ui";
import { VisitPill } from "../../../components/Visits";

const parseDay = parseDayInput;

type Photo = { id: string; uri: string; name: string; type: string; kind: string; sent?: boolean };
type CheckItem = { kind: string; level: "required" | "optional"; present: boolean };
type VisitFiles = { checklist: CheckItem[]; kind_names: Record<string, string> };

/**
 * One visit on the phone: where to go and what to do; the technician records it (date, work
 * done, findings) and adds photos of the signed service report and the machine. The record and
 * each photo carry their own retry identity, so a weak signal never records or uploads twice.
 */
export default function VisitScreen() {
  const { t } = useT();
  const { can, me } = useSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const visit = useApi<ServiceVisit>(`/service-visits/${id}`);
  // What the visit needs (Settings → required documents on the web), with what it already has.
  const files = useApi<VisitFiles>(`/files?owner_type=service_visit&owner_id=${id}`);
  const [form, setForm] = useState({ done_on: formatDate(todayISO()), work_done: "", findings: "" });
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [key] = useState(() => Crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recorded, setRecorded] = useState(false);
  const v = visit.data;
  const mayRecord = !!v && v.status === "planned" && can("service.perform") && (can("service.plan") || v.assignee_id === me?.user.id);
  const [done, setDone] = useState(false);

  const addPhoto = async (camera: boolean, kind: Photo["kind"]) => {
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = camera ? await ImagePicker.launchCameraAsync({ quality: 0.6 }) : await ImagePicker.launchImageLibraryAsync({ quality: 0.6, mediaTypes: ["images"] });
    if (res.canceled) return;
    const a = res.assets[0];
    setPhotos((p) => [...p, { id: Crypto.randomUUID(), uri: a.uri, name: a.fileName ?? `${kind === "photo" ? "anh" : kind === "service_report" ? "bien-ban" : kind.replace(/^x_/, "")}-${p.length + 1}.jpg`, type: a.mimeType ?? "image/jpeg", kind }]);
  };

  const record = async () => {
    if (!v) return;
    const day = parseDay(form.done_on);
    if (!day || !form.work_done.trim()) { setError(t(!day ? "service.dateFormat" : "service.workRequired")); return; }
    setBusy(true); setError(null);
    try {
      if (!recorded) {
        await api(`/service-visits/${v.id}/done`, { method: "POST", idempotencyKey: key, body: { done_on: day, work_done: form.work_done.trim(), findings: form.findings.trim() || null } });
        setRecorded(true);
      }
      for (const p of photos) {
        if (p.sent) continue;
        await upload("/files", { owner_type: "service_visit", owner_id: v.id, doc_kind: p.kind, client_id: p.id }, p);
        setPhotos((list) => list.map((x) => (x.id === p.id ? { ...x, sent: true } : x)));
      }
      setDone(true);
      setTimeout(() => router.back(), 1200);
    } catch (e) {
      setError(errorMessage(t, e));
    } finally {
      setBusy(false);
    }
  };

  const names = files.data?.kind_names;
  return (
    <FormScreen
      header={<AppHeader backTestID="visit-back" title={v?.number ?? t("service.title")} subtitle={v?.customer_name} backLabel={t("common.back")} onBack={() => router.back()} />}
      footer={mayRecord && !done ? <Button testID="visit-record" icon="checkmark-done" label={recorded ? t("service.sendPhotos") : t("service.recordSave")} busy={busy} onPress={() => void record()} /> : undefined}>
      {visit.loading && !v && <ListSkeleton rows={2} />}
      {visit.error != null && !v && <ErrorBox error={visit.error} onRetry={visit.reload} />}
      {done && <Banner tone="green" title={t("service.recorded")} />}
      {v && <>
        <Card>
          <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap", alignItems: "center" }}>
            <VisitPill v={v} />
            <Pill tone="gray" icon="construct-outline">{t(`service.kinds.${v.kind}`)}</Pill>
            {v.urgency === "urgent" && <Pill tone="amber" icon="flash">{t("service.urgent")}</Pill>}
          </View>
          <Text style={{ fontSize: font.title, fontWeight: "700", color: colors.text }}>{v.customer_name}</Text>
          {v.location && <IconLine icon="location-outline">{v.location}</IconLine>}
          <IconLine icon="calendar-outline">{v.planned_on ? formatDate(v.planned_on) : t("service.noDate")} · {v.contract_number}</IconLine>
          {v.equipment && <IconLine icon="hardware-chip-outline">{[v.equipment.name, v.equipment.model, v.equipment.serial, v.equipment.location].filter(Boolean).join(" · ")}</IconLine>}
          {(v.lines.length > 0 || v.description) && (
            <View style={{ borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: space.sm, gap: 4 }}>
              {v.lines.map((l) => <Text key={l.contract_line_id} style={{ fontSize: font.body, color: colors.text }}>• {l.name_on_contract}</Text>)}
              {v.description && <Text style={{ fontSize: font.body, color: colors.textSecondary }}>{v.description}</Text>}
            </View>
          )}
        </Card>
        {v.status === "done" && (
          <Card>
            <Text style={{ fontSize: font.small, fontWeight: "600", color: colors.muted }}>{t("service.workDone")}</Text>
            <Text style={{ fontSize: font.body, color: colors.text }}>{v.work_done}</Text>
            {v.findings && <>
              <Text style={{ fontSize: font.small, fontWeight: "600", color: colors.muted, marginTop: space.xs }}>{t("service.findings")}</Text>
              <Text style={{ fontSize: font.body, color: colors.text }}>{v.findings}</Text>
            </>}
            <Meta>{formatDate(v.done_on)} · {v.done_by_name}</Meta>
          </Card>
        )}
        {mayRecord && (
          <>
            {error && <Banner tone="red">{error}</Banner>}
            <Card>
              <Text accessibilityRole="header" style={{ fontSize: font.lead, fontWeight: "700", color: colors.text }}>{t("service.record")}</Text>
              <DateField id="visit-done-on" label={t("service.doneOn")} required editable={!recorded} value={form.done_on} onChangeText={(x) => setForm({ ...form, done_on: x })} />
              <Field id="visit-work" label={t("service.workDone")} required editable={!recorded} multiline value={form.work_done} onChangeText={(x) => setForm({ ...form, work_done: x })} />
              <Field id="visit-findings" label={t("service.findings")} editable={!recorded} multiline value={form.findings} onChangeText={(x) => setForm({ ...form, findings: x })} />
            </Card>
            <Card>
              <RequiredDocs items={files.data?.checklist ?? []} names={names ?? {}} picked={photos.map((p) => p.kind)} onAdd={(kind) => void addPhoto(true, kind)} />
              <PhotoButton testID="visit-report-photo" tone="outline" icon="document-attach-outline" label={t("service.addReport")} onPick={(lib) => void addPhoto(!lib, "service_report")} />
              <PhotoStrip addTestID="visit-photo" addLabel={t("service.addPhoto")}
                photos={photos.map((p) => ({ key: p.id, uri: p.uri, label: kindName(t, p.kind, names), sent: p.sent }))}
                removeLabel={(p) => t("mobile.removePhotoNamed", { name: p.label })}
                onRemove={(key) => setPhotos((list) => list.filter((p) => p.id !== key))}
                onPick={(lib) => void addPhoto(!lib, "photo")} />
            </Card>
          </>
        )}
      </>}
    </FormScreen>
  );
}

function IconLine({ icon, children }: { icon: "location-outline" | "calendar-outline" | "hardware-chip-outline"; children: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-start" }}>
      <Ionicons name={icon} size={18} color={colors.muted} style={{ marginTop: 2 }} />
      <Text style={{ flex: 1, fontSize: font.small + 1, color: colors.textSecondary, lineHeight: 21 }}>{children}</Text>
    </View>
  );
}

function kindName(t: ReturnType<typeof useT>["t"], kind: string, names?: Record<string, string>) {
  if (kind === "service_report") return t("service.reportPhoto");
  if (kind === "photo") return t("service.photo");
  return names?.[kind] ?? t(`docKinds.${kind}`, { defaultValue: kind });
}

/** The documents this visit needs, as on the web: ✓ when there (or taken now), otherwise tap to photograph it. */
function RequiredDocs({ items, names, picked, onAdd }: { items: CheckItem[]; names: Record<string, string>; picked: string[]; onAdd: (kind: string) => void }) {
  const { t } = useT();
  if (items.length === 0) return null;
  const sorted = [...items].sort((a, b) => (a.level === b.level ? 0 : a.level === "required" ? -1 : 1));
  const has = (c: CheckItem) => c.present || picked.includes(c.kind);
  const missing = sorted.filter((c) => c.level === "required" && !has(c)).length;
  return (
    <View style={{ gap: space.sm }}>
      <Text style={{ fontSize: font.small, fontWeight: "600", color: colors.textSecondary }}>
        {t("docField.needed")} · <Text style={{ color: missing > 0 ? colors.danger : colors.success }}>{missing > 0 ? t("docField.missingPill", { count: missing }) : t("docField.complete")}</Text>
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        {sorted.map((c) => {
          const ok = has(c);
          const name = names[c.kind] ?? t(`docKinds.${c.kind}`, { defaultValue: c.kind });
          const level = t(c.level === "required" ? "docField.levelRequired" : "docField.levelOptional");
          const tone = toneColors(ok ? "green" : c.level === "required" ? "red" : "gray");
          return (
            <Pressable key={c.kind} testID={`visit-need-${c.kind}`} disabled={ok} onPress={() => onAdd(c.kind)} accessibilityRole="button"
              accessibilityLabel={ok ? `${name} ✓` : t("docField.addAs", { kind: name })}
              style={{ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.pill, paddingHorizontal: space.md, minHeight: 40, backgroundColor: tone[0] }}>
              <Ionicons name={ok ? "checkmark-circle" : "camera-outline"} size={16} color={tone[1]} />
              <Text style={{ color: tone[1], fontWeight: "600", fontSize: font.small }}>{name} <Text style={{ fontWeight: "400" }}>· {level}</Text></Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
