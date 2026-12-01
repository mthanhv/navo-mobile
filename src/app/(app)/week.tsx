import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Crypto from "expo-crypto";
import { api, type Page } from "../../lib/api";
import { useT } from "../../lib/i18n";
import { useApi } from "../../lib/useApi";
import { errorMessage } from "../../lib/errors";
import { formatDate } from "../../lib/format";
import { fold } from "../../lib/search";
import type { Organization } from "../../lib/types";
import { AppHeader, Banner, Button, Card, Chip, DataFreshness, EmptyState, Field, ListGroup, ListRow, ListSkeleton, Meta, Pill, Screen, SectionHeader, colors, font, radius, space, type Tone } from "../../components/ui";

type Line = {
  id: string; section: "done" | "plan"; day: string; organization_name: string | null; contact_name: string | null; mobile: string | null; work: string;
  time_slot: "morning" | "afternoon" | "all_day" | null; location: string | null; online: boolean; note: string | null; outcome?: string; moved_to?: string; manager_comment: string | null;
};
type Report = {
  id: string; label: string; week_start: string; week_end: string; next_start: string; status: "draft" | "submitted" | "reviewed"; late: boolean; due_at: string;
  review_note: string | null; reviewed_by_name: string | null; done: Line[]; plan: Line[]; last_plan: Line[]; can_edit: boolean;
};

const SLOTS = ["morning", "afternoon", "all_day"] as const;
const outcomeTone: Record<string, Tone> = { done: "green", moved: "amber", not_done: "red", removed: "gray" };
const outcomeIcon = { done: "checkmark-circle", moved: "arrow-forward-circle-outline", not_done: "close-circle-outline", removed: "remove-circle-outline" } as const;
const days = (start: string) => Array.from({ length: 6 }, (_, i) => { const d = new Date(`${start}T00:00:00`); d.setDate(d.getDate() + i);
  const p = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; });

/**
 * Tuần này: the weekly report on the phone — what was planned and what came of it, what was done
 * (filled from visits and calls logged on the phone), next week's plan, and adding to it in a few
 * taps. Typing by voice uses the keyboard's microphone. The full sheet is edited on the web.
 */
export default function WeekScreen() {
  const { t } = useT();
  const r = useApi<Report>("/weekly-reports/mine");
  const reload = r.reload;
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const d = r.data;
  const submit = async () => {
    if (!d) return;
    setBusy(true); setError(null);
    try { await api(`/weekly-reports/${d.id}/submit`, { method: "POST" }); reload(); } catch (e) { setError(errorMessage(t, e)); } finally { setBusy(false); }
  };
  const dayLabel = (iso: string) => `${t(`weekly.weekday.${new Date(`${iso}T00:00:00`).getDay()}`)} ${formatDate(iso).slice(0, 5)}`;
  const row = (l: Line) => (
    <Card key={l.id}>
      <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
        <View style={{ paddingHorizontal: space.sm, paddingVertical: 4, borderRadius: radius.sm, backgroundColor: colors.primaryLight }}>
          <Text style={{ fontSize: font.caption, fontWeight: "700", color: colors.primary }}>{dayLabel(l.day)}</Text>
        </View>
        {!!l.time_slot && <Meta>{t(`weekly.slot.${l.time_slot}`)}</Meta>}
        <View style={{ flex: 1 }} />
        {l.outcome && <Pill tone={outcomeTone[l.outcome]} icon={outcomeIcon[l.outcome as keyof typeof outcomeIcon]}>{t(`weekly.outcome.${l.outcome}`, { date: formatDate(l.moved_to) })}</Pill>}
      </View>
      <Text style={{ fontSize: font.body, fontWeight: "700", color: colors.text }}>{l.organization_name ?? t("weekly.noCustomer")}</Text>
      {!!l.work && <Text style={{ fontSize: font.body, color: colors.textSecondary }}>{l.work}</Text>}
      {!!l.note && <Meta>{t("weekly.note")}: {l.note}</Meta>}
      {!!l.manager_comment && <Comment>{l.manager_comment}</Comment>}
    </Card>
  );
  return (
    <Screen header={<AppHeader title={t("weekly.title")} subtitle={d ? `${formatDate(d.week_start)} – ${formatDate(d.week_end)}` : undefined} backLabel={t("common.close")} onBack={() => router.back()} />}
      refreshing={r.refreshing} onRefresh={reload}
      footer={d?.can_edit && d.status === "draft" && !adding ? <Button testID="week-submit" icon="send" label={t("weekly.submit")} busy={busy} onPress={() => void submit()} /> : undefined}>
      <DataFreshness data={r.data} error={r.error} fetchedAt={r.fetchedAt} offline={r.offline} onRetry={reload} />
      {r.loading && !d && <ListSkeleton />}
      {d && <>
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ flex: 1 }}><Text style={{ fontSize: font.lead, fontWeight: "700", color: colors.text }}>{d.label}</Text><Meta>{formatDate(d.week_start)} – {formatDate(d.week_end)}</Meta></View>
            <Pill tone={d.late ? "red" : d.status === "reviewed" ? "green" : d.status === "submitted" ? "blue" : "gray"} icon={d.late ? "alert-circle" : d.status === "reviewed" ? "checkmark-circle" : d.status === "submitted" ? "send" : "create-outline"}>{d.late ? t("weekly.lateStatus") : t(`weekly.status.${d.status}`)}</Pill>
          </View>
          {!!d.review_note && <Comment>{d.reviewed_by_name}: {d.review_note}</Comment>}
        </Card>
        {error && <Banner tone="red">{error}</Banner>}
        {d.last_plan.length > 0 && <><SectionHeader title={t("weekly.lastPlan")} count={d.last_plan.length} />{d.last_plan.map(row)}</>}
        <SectionHeader title={t("weekly.doneTitle")} count={d.done.length} tone="green" />
        {d.done.length === 0 ? <EmptyState compact icon="walk-outline" title={t("weekly.doneEmptyPhone")} /> : d.done.map(row)}
        <SectionHeader title={t("weekly.planTitle")} count={d.plan.length} tone="blue" />
        {d.plan.map(row)}
        {d.can_edit && (adding
          ? <AddPlan report={d} onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload(); }} />
          : <Button testID="week-add-plan" icon="add" label={t("weekly.addPlan")} tone="outline" onPress={() => setAdding(true)} />)}
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", marginTop: space.sm }}>
          <Ionicons name="desktop-outline" size={14} color={colors.subtle} />
          <Text style={{ fontSize: font.caption, color: colors.subtle, flexShrink: 1 }}>{t("weekly.phoneHint")}</Text>
        </View>
      </>}
    </Screen>
  );
}

function AddPlan({ report, onClose, onDone }: { report: Report; onClose: () => void; onDone: () => void }) {
  const { t } = useT();
  const choices = useMemo(() => days(report.next_start), [report.next_start]);
  const [day, setDay] = useState(choices[0]);
  const [work, setWork] = useState("");
  const [slot, setSlot] = useState<(typeof SLOTS)[number] | null>(null);
  const [note, setNote] = useState("");
  const [query, setQuery] = useState("");
  const [org, setOrg] = useState<Organization | null>(null);
  const orgs = useApi<Page<Organization>>(`/organizations?role=prospect&page_size=100${query.trim().length > 1 ? `&q=${encodeURIComponent(query.trim())}` : ""}`);
  const matches = query.trim() ? (orgs.data?.items ?? []).filter((o) => fold(`${o.name} ${o.code ?? ""}`).includes(fold(query.trim()))).slice(0, 5) : [];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [key] = useState(() => Crypto.randomUUID()); // a retried save on a weak network adds one line
  const save = async () => {
    if (!work.trim() && !org) { setError(t("weekly.needWork")); return; }
    setBusy(true); setError(null);
    try {
      await api(`/weekly-reports/${report.id}/lines`, { method: "POST", idempotencyKey: key, body: { section: "plan", day, organization_id: org?.id ?? null, work: work.trim(), time_slot: slot,
        note: note.trim() || null } });
      onDone();
    } catch (e) { setError(errorMessage(t, e)); setBusy(false); }
  };
  const chip = (key: string, label: string, on: boolean, press: () => void) => <Chip key={key} testID={key} label={label} selected={on} onPress={press} />;
  return (
    <Card>
      <Text accessibilityRole="header" style={{ fontSize: font.lead, fontWeight: "700", color: colors.text }}>{t("weekly.addPlan")}</Text>
      {error && <Banner tone="red">{error}</Banner>}
      <Text style={{ fontSize: font.small, fontWeight: "600", color: colors.textSecondary }}>{t("weekly.day")}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {choices.map((x) => chip(`week-day-${x}`, `${t(`weekly.weekday.${new Date(`${x}T00:00:00`).getDay()}`)} ${formatDate(x).slice(0, 5)}`, day === x, () => setDay(x)))}
      </View>
      {org ? (
        <View style={{ gap: 6 }}>
          <Text style={{ fontSize: font.small, fontWeight: "600", color: colors.textSecondary }}>{t("weekly.customer")}</Text>
          <Pressable testID="week-org-clear" accessibilityRole="button" onPress={() => setOrg(null)}
            style={{ flexDirection: "row", gap: space.sm, alignItems: "center", minHeight: 50, paddingHorizontal: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.primaryLight }}>
            <Ionicons name="business-outline" size={18} color={colors.primary} />
            <Text style={{ flex: 1, fontSize: font.body, fontWeight: "600", color: colors.text }}>{org.name}</Text>
            <Text style={{ color: colors.primary, fontWeight: "600", fontSize: font.small }}>{t("weekly.change")}</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <Field id="week-org" label={t("weekly.customer")} value={query} onChangeText={setQuery} placeholder={t("weekly.customerHint")} />
          {matches.length > 0 && (
            <ListGroup style={{ marginTop: -4 }}>
              {matches.map((o) => <ListRow key={o.id} testID={`week-org-${o.code ?? o.id}`} icon="business-outline" title={o.name} subtitle={o.code ?? undefined} onPress={() => { setOrg(o); setQuery(""); }} chevron={false} />)}
            </ListGroup>
          )}
        </>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {SLOTS.map((x) => chip(`week-slot-${x}`, t(`weekly.slot.${x}`), slot === x, () => setSlot(slot === x ? null : x)))}
      </View>
      <Field id="week-work" label={t("weekly.work")} value={work} onChangeText={setWork} multiline placeholder={t("weekly.workHint")} hint={t("weekly.voiceHint")} />
      <Field id="week-note" label={t("weekly.note")} value={note} onChangeText={setNote} multiline placeholder={t("weekly.noteHint")} />
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <View style={{ flex: 1 }}><Button label={t("common.cancel")} tone="outline" onPress={onClose} /></View>
        <View style={{ flex: 1 }}><Button testID="week-plan-save" label={t("common.save")} busy={busy} onPress={() => void save()} /></View>
      </View>
    </Card>
  );
}

/** A manager's comment on the report or a line. */
function Comment({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", gap: space.sm, padding: space.sm + 2, borderRadius: radius.md, backgroundColor: colors.warningLight }}>
      <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.warning} style={{ marginTop: 1 }} />
      <Text style={{ flex: 1, fontSize: font.small + 1, color: colors.text, lineHeight: 21 }}>{children}</Text>
    </View>
  );
}
