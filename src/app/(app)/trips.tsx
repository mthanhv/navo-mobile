import { useCallback, useEffect, useState } from "react";
import { Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useT } from "../../lib/i18n";
import { useApi } from "../../lib/useApi";
import { formatDate, formatMoney } from "../../lib/format";
import { listPending, sendPending, type PendingExpense } from "../../lib/tripExpenses";
import type { Page } from "../../lib/api";
import type { Trip } from "../../lib/types";
import { AppHeader, Banner, DataFreshness, EmptyState, IconButton, InfoRow, ListSkeleton, Meta, PressableCard, Screen, colors, font, space } from "../../components/ui";
import { TripPill } from "../../components/Trips";

/** My business trips (công tác phí): open ones first, with what was spent and what is left. */
export default function TripsScreen() {
  const { t, lang } = useT();
  const list = useApi<Page<Trip>>("/trips?view=mine&page_size=50");
  const [pending, setPending] = useState<PendingExpense[]>([]);
  const refreshPending = useCallback(() => { void listPending().then(setPending); }, []);
  useFocusEffect(useCallback(() => { refreshPending(); list.reload(); }, [refreshPending])); // eslint-disable-line react-hooks/exhaustive-deps
  // Lines saved without a signal go out by themselves when the list is opened online.
  useEffect(() => {
    if (list.offline || pending.length === 0) return;
    void Promise.allSettled(pending.map(sendPending)).then(() => { refreshPending(); list.reload(); });
  }, [list.offline, pending.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const items = list.data?.items ?? [];
  const open = items.filter((x) => x.status !== "closed" && x.status !== "cancelled");
  const done = items.filter((x) => x.status === "closed" || x.status === "cancelled");
  return (
    <Screen header={<AppHeader title={t("nav.trips")} subtitle={t("mobile.tripsHint")} backLabel={t("common.close")} onBack={() => router.back()}
        right={<IconButton testID="trip-new" icon="add" label={t("trips.new")} onPress={() => router.push("/(app)/trip-new")} filled />} />}
      refreshing={list.refreshing} onRefresh={list.reload}>
      <DataFreshness data={list.data} error={list.error} fetchedAt={list.fetchedAt} offline={list.offline} onRetry={list.reload} />
      {pending.length > 0 && <Banner tone="amber" icon="cloud-upload-outline">{t("trips.pendingLines", { count: pending.length })}</Banner>}
      {list.loading && !list.data ? <ListSkeleton /> : items.length === 0 ? (
        <EmptyState icon="airplane-outline" title={t("trips.empty.mine")} action={{ label: t("trips.new"), onPress: () => router.push("/(app)/trip-new") }} />
      ) : (
        [...open, ...done].map((trip) => (
          <PressableCard key={trip.id} testID={`trip-${trip.number}`} onPress={() => router.push(`/(app)/trip/${trip.id}`)}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
              <Text style={{ flex: 1, fontSize: font.caption, fontWeight: "600", color: colors.muted }}>{trip.number}</Text>
              <TripPill trip={trip} />
            </View>
            <Text style={{ fontSize: font.lead, fontWeight: "700", color: colors.text }}>{trip.purpose}</Text>
            <Meta>{formatDate(trip.start_on)} – {formatDate(trip.end_on)}{trip.destination ? ` · ${trip.destination}` : ""}{trip.contract_number ? ` · ${trip.contract_number}` : ""}</Meta>
            <View style={{ borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: space.sm, marginTop: 2, gap: 2 }}>
              <InfoRow label={t("trips.colExpenses")} value={formatMoney(trip.expenses_total, trip.currency, lang)} />
              {Number(trip.advanced) > 0 && <InfoRow label={t("trips.colAdvanced")} value={formatMoney(trip.advanced, trip.currency, lang)} />}
            </View>
          </PressableCard>
        ))
      )}
    </Screen>
  );
}
