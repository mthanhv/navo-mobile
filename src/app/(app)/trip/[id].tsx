import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import * as Crypto from "expo-crypto";
import { api } from "../../../lib/api";
import { useApi } from "../../../lib/useApi";
import { useSession } from "../../../lib/session";
import { useT } from "../../../lib/i18n";
import { errorMessage } from "../../../lib/errors";
import { formatDate, formatMoney } from "../../../lib/format";
import { listPending, removePending, sendPending, type PendingExpense } from "../../../lib/tripExpenses";
import type { Trip } from "../../../lib/types";
import { AppHeader, Banner, Button, Card, DataFreshness, EmptyState, ErrorBox, InfoRow, ListGroup, ListSkeleton, Meta, Pill, Screen, SectionHeader, colors, font, space } from "../../../components/ui";
import { TripPill } from "../../../components/Trips";

/**
 * One trip on the phone: where and why, the expenses (and those still waiting for a signal),
 * the advance and what is left; the traveller adds expenses, asks for the advance and submits
 * the settlement. Deciding and paying happen on the web.
 */
export default function TripScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang } = useT();
  const { me } = useSession();
  const r = useApi<Trip>(`/trips/${id}`);
  const [pending, setPending] = useState<PendingExpense[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keys] = useState(() => ({ advance: Crypto.randomUUID(), submit: Crypto.randomUUID() }));
  const refresh = useCallback(() => { void listPending(id).then(setPending); r.reload(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(refresh);
  const trip = r.data;
  const header = <AppHeader title={trip ? trip.number : t("trips.title")} subtitle={trip?.purpose} backLabel={t("common.close")} onBack={() => router.back()} />;
  if (!trip) return <Screen header={header}>{r.error != null ? <ErrorBox error={r.error} onRetry={r.reload} /> : <ListSkeleton rows={2} />}</Screen>;
  const mine = trip.traveller_id === me?.user.id;
  const open = trip.status === "draft" || trip.status === "in_progress" || trip.status === "advance_pending";
  const money = (v: string) => formatMoney(v, trip.currency, lang);
  const act = async (path: string, key: string) => {
    setBusy(true); setError(null);
    try { await api(`/trips/${trip.id}/${path}`, { method: "POST", idempotencyKey: key, body: { version: trip.version } }); r.reload(); }
    catch (e) { setError(errorMessage(t, e)); }
    finally { setBusy(false); }
  };
  const resend = async () => {
    setBusy(true); setError(null);
    const results = await Promise.allSettled(pending.map(sendPending));
    const failed = results.find((x) => x.status === "rejected");
    if (failed && failed.status === "rejected") setError(errorMessage(t, failed.reason));
    setBusy(false); refresh();
  };
  // Lines already saved whose receipt photo was refused: keep the expense, drop the photo.
  const keepSavedWithoutReceipt = async () => {
    for (const p of pending.filter((x) => x.lineId)) await removePending(p.id);
    setError(null); refresh();
  };
  const balance = Number(trip.balance);
  const lines = (trip.expenses ?? []).filter((l) => !l.voided_at);
  const canAdd = mine && open;
  const canAdvance = mine && trip.status === "draft" && !!trip.advance_requested;
  const canSubmit = mine && (trip.status === "draft" || trip.status === "in_progress") && lines.length > 0 && pending.length === 0;
  return (
    <Screen header={header} refreshing={r.refreshing} onRefresh={refresh}
      footer={canAdd ? <Button testID="trip-add-expense" icon="receipt-outline" label={t("trips.addExpense")} onPress={() => router.push({ pathname: "/(app)/expense-new", params: { trip: trip.id } })} /> : undefined}>
      <DataFreshness data={r.data} error={r.error} fetchedAt={r.fetchedAt} offline={r.offline} onRetry={r.reload} />
      {error && <Banner tone="red">{error}</Banner>}
      <Card>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: space.sm }}>
          <Text style={{ flex: 1, fontSize: font.title, fontWeight: "700", color: colors.text }}>{trip.purpose}</Text>
          <TripPill trip={trip} />
        </View>
        <Meta>{formatDate(trip.start_on)} – {formatDate(trip.end_on)}{trip.destination ? ` · ${trip.destination}` : ""}</Meta>
        {(trip.contract_number || trip.organization_name) && <Meta>{[trip.contract_number, trip.organization_name].filter(Boolean).join(" · ")}</Meta>}
        {trip.decision_note && <Banner tone="blue" icon="chatbubble-ellipses-outline">{t("trips.decisionNote")}: {trip.decision_note}</Banner>}
      </Card>
      <Card>
        <InfoRow label={t("trips.colExpenses")} value={money(trip.expenses_total)} strong />
        <InfoRow label={t("trips.advance")} value={trip.advance_requested ? money(trip.advance_requested) : t("trips.noAdvance")} />
        {trip.advance_approved && <InfoRow label=" " value={t("trips.approvedAmount", { amount: money(trip.advance_approved) })} tone="success" />}
        {Number(trip.advanced) > 0 && <InfoRow label={t("trips.colAdvanced")} value={money(trip.advanced)} />}
        {balance !== 0 && (
          <View style={{ borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: space.sm, marginTop: 2 }}>
            <InfoRow label={t(balance < 0 ? "trips.owed" : "trips.holds")} value={money(String(Math.abs(balance)))} strong tone={balance < 0 ? "success" : "danger"} />
          </View>
        )}
      </Card>
      {pending.length > 0 && (
        <Banner tone="amber" icon="cloud-upload-outline" title={t("trips.waiting", { count: pending.length })}
          action={{ label: t("trips.sendAgain"), onPress: () => void resend(), busy, testID: "trip-resend" }}
          secondaryAction={pending.some((p) => p.lineId) ? { label: t("trips.keepWithoutReceipt"), onPress: () => void keepSavedWithoutReceipt(), testID: "trip-keep-without-receipt" } : undefined}>
          {pending.map((p) => `${t(`trips.category.${p.body.category}`)} · ${money(p.body.amount)}${p.lineId ? ` · ${t("trips.savedWaitingReceipt")}` : ""}`).join("\n")}
        </Banner>
      )}
      <SectionHeader title={t("trips.expenses")} count={lines.length} />
      {lines.length === 0 ? <EmptyState compact icon="receipt-outline" title={t("trips.noExpenses")} /> : (
        <ListGroup>
          {lines.map((l) => (
            <View key={l.id} style={{ flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: font.body, fontWeight: "600", color: colors.text }}>{t(`trips.category.${l.category}`)}</Text>
                <Meta numberOfLines={2}>{[formatDate(l.spent_on), l.seller, l.review_note].filter(Boolean).join(" · ")}</Meta>
              </View>
              <View style={{ alignItems: "flex-end", gap: 4 }}>
                <Text style={{ fontSize: font.body, fontWeight: "600", color: colors.text, fontVariant: ["tabular-nums"] }}>{money(l.amount)}</Text>
                {l.review_status !== "submitted" && <Pill tone={l.review_status === "accepted" ? "green" : "red"} icon={l.review_status === "accepted" ? "checkmark-circle" : "close-circle"}>{t(`trips.review.${l.review_status}`)}</Pill>}
              </View>
            </View>
          ))}
        </ListGroup>
      )}
      {(canAdvance || canSubmit) && (
        <View style={{ gap: space.sm, marginTop: space.sm }}>
          {canAdvance && <Button testID="trip-request-advance" icon="cash-outline" label={t("trips.requestAdvance")} tone="outline" busy={busy} onPress={() => void act("request-advance", keys.advance)} />}
          {canSubmit && <Button testID="trip-submit" icon="send-outline" label={t("trips.submit")} tone="outline" busy={busy} onPress={() => void act("submit", keys.submit)} />}
        </View>
      )}
    </Screen>
  );
}
