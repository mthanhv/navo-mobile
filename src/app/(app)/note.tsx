import { useEffect, useMemo, useRef, useState } from "react";
import { AppState, Pressable, Text, View, type TextInput } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import NetInfo from "@react-native-community/netinfo";
import { api, allPages } from "../../lib/api";
import { useT } from "../../lib/i18n";
import { errorMessage } from "../../lib/errors";
import { formatDate } from "../../lib/format";
import { draftOwner, listDrafts, newDraftId, retainPhoto, saveDraft, sendDraft, type Draft } from "../../lib/drafts";
import type { Contract, Organization } from "../../lib/types";
import { AppHeader, Banner, Button, Card, Chip, DateField, Field, FormScreen, ListGroup, PhotoStrip, PickerSheet, colors, font, space } from "../../components/ui";
import { EarlierNotes } from "../../components/EarlierNotes";

/** dd/mm/yyyy (or yyyy-mm-dd) typed by a person → yyyy-mm-dd, or null. */
function parseDay(s: string): string | null {
  const t = s.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
}

/** Quick reminder times for the task's day: 17:00 the day before, 8:00 or 13:30 that day (tap again to clear). */
function RemindChips({ day, value, onChange }: { day: string; value?: string; onChange: (v: string | undefined) => void }) {
  const { t } = useT();
  const at = (shift: number, hh: number, mm: number) => { const d = new Date(`${day}T00:00:00`); d.setDate(d.getDate() + shift); d.setHours(hh, mm, 0, 0); return d.toISOString(); };
  const options = [{ id: "dayBefore", iso: at(-1, 17, 0) }, { id: "morning", iso: at(0, 8, 0) }, { id: "afternoon", iso: at(0, 13, 30) }].filter((o) => new Date(o.iso) > new Date());
  if (!options.length) return null;
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: font.small, fontWeight: "600", color: colors.textSecondary }}>{t("reminders.remindMe")}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        {options.map((o) => {
          const on = value === o.iso;
          return <Chip key={o.id} testID={`note-remind-${o.id}`} icon="alarm-outline" selected={on} label={t(`reminders.preset.${o.id}`)} onPress={() => onChange(on ? undefined : o.iso)} />;
        })}
      </View>
    </View>
  );
}

/** Ghi nhanh (mockup MQuickNote): who, what was said, photos, the next step — saved on the phone first. */
export default function QuickNoteScreen() {
  const { t } = useT();
  const params = useLocalSearchParams<{ customer?: string; contract?: string; draft?: string }>();
  const [draft, setDraft] = useState<Draft>(() => ({
    id: newDraftId(), ownerKey: draftOwner(), customerId: params.customer ?? "", customerName: "", contractId: params.contract ?? null, contractNumber: null,
    body: "", taskTitle: "", taskDue: "", photos: [], writtenAt: new Date().toISOString(),
  }));
  const [due, setDue] = useState("");
  const [customers, setCustomers] = useState<Organization[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [picking, setPicking] = useState<"customer" | "contract" | null>(null);
  const [banner, setBanner] = useState<"saved" | "offline" | "sent" | null>(null);
  const [busy, setBusy] = useState(false);
  const [aiOn, setAiOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bodyRef = useRef<TextInput>(null);
  const [restored, setRestored] = useState(!params.draft);
  const sent = useRef(false);
  const set = (patch: Partial<Draft>) => setDraft((d) => d.noteId ? d : ({ ...d, ...patch }));
  // Autosave unvalidated work too: validation belongs to Send, not persistence.
  useEffect(() => {
    if (!restored || sent.current || busy || (!draft.body && !draft.photos.length && !draft.taskTitle)) return;
    const timer = setTimeout(() => { void saveDraft({ ...draft, taskDue: parseDay(due) ?? due }).catch((e) => setError(errorMessage(t, e))); }, 400);
    return () => clearTimeout(timer);
  }, [draft, due, restored, busy, t]);
  const latestWork = useRef({ draft, due, restored });
  useEffect(() => { latestWork.current = { draft, due, restored }; }, [draft, due, restored]);
  useEffect(() => {
    const persist = () => {
      const work = latestWork.current;
      if (work.restored && !sent.current && (work.draft.body || work.draft.photos.length || work.draft.taskTitle)) {
        void saveDraft({ ...work.draft, taskDue: parseDay(work.due) ?? work.due }).catch(() => undefined);
      }
    };
    const subscription = AppState.addEventListener("change", (state) => { if (state !== "active") persist(); });
    return () => { subscription.remove(); persist(); };
  }, []);
  const close = async () => {
    if (!sent.current && (draft.body || draft.photos.length || draft.taskTitle)) {
      try { await saveDraft({ ...draft, taskDue: parseDay(due) ?? due }); } catch (e) { setError(errorMessage(t, e)); return; }
    }
    router.back();
  };

  useEffect(() => {
    void (async () => {
      if (params.draft) {
        const d = (await listDrafts()).find((x) => x.id === params.draft);
        if (d) { setDraft(d); setDue(d.taskDue ? formatDate(d.taskDue) : ""); setBanner("saved"); }
        setRestored(true);
      }
      try {
        const [cs, ks, ai] = await Promise.all([
          allPages<Organization>("/organizations?role=customer"),
          allPages<Contract>("/contracts?tab=all"),
          api<{ enabled: boolean }>("/ai/status"),
        ]);
        setCustomers(cs);
        setContracts(ks);
        setAiOn(ai.enabled);
        setDraft((d) => {
          const k = ks.find((x) => x.id === d.contractId);
          const custId = d.customerId || k?.customer_id || "";
          return { ...d, customerId: custId, customerName: cs.find((c) => c.id === custId)?.name ?? d.customerName, contractNumber: k?.number ?? d.contractNumber };
        });
      } catch {
        // Offline: the note can still be written and saved on the phone.
      }
    })();
  }, [params.draft]);

  const contractChoices = useMemo(() => contracts.filter((k) => !draft.customerId || k.customer_id === draft.customerId), [contracts, draft.customerId]);

  const addPhoto = async (camera: boolean) => {
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = camera ? await ImagePicker.launchCameraAsync({ quality: 0.6 }) : await ImagePicker.launchImageLibraryAsync({ quality: 0.6, mediaTypes: ["images"] });
    if (res.canceled) return;
    const a = res.assets[0];
    try {
      const photo = await retainPhoto(draft, { uri: a.uri, name: a.fileName ?? `anh-${draft.photos.length + 1}.jpg`, type: a.mimeType ?? "image/jpeg" });
      set({ photos: [...draft.photos, photo] });
    } catch (e) { setError(errorMessage(t, e)); }
  };

  const readWithAI = async () => {
    if (!draft.body.trim()) return;
    setBusy(true);
    try {
      const r = await api<{ body: string; task_title: string | null; due_on: string | null }>("/ai/note-parse", { method: "POST", body: { text: draft.body } });
      set({ body: r.body, taskTitle: r.task_title ?? draft.taskTitle });
      if (r.due_on) setDue(formatDate(r.due_on));
    } catch (e) {
      setError(errorMessage(t, e));
    } finally {
      setBusy(false);
    }
  };

  const complete = (): Draft | null => {
    setError(null);
    if (!draft.customerId) { setError(t("note.needCustomer")); return null; }
    if (!draft.body.trim()) { setError(t("note.needBody")); return null; }
    const d = due.trim() ? parseDay(due) : "";
    if (d === null) { setError(t("note.badDate")); return null; }
    if (d && !draft.taskTitle.trim()) { setError(t("note.needTask")); return null; }
    return { ...draft, taskDue: d ?? "" };
  };

  const saveLocal = async () => {
    const d = complete();
    if (!d) return;
    try { await saveDraft(d); setDraft(d); setBanner("saved"); }
    catch (e) { setError(errorMessage(t, e)); }
  };

  const send = async () => {
    const d = complete();
    if (!d) return;
    if (busy) return;
    setBusy(true);
    try {
      await saveDraft(d); // safe on the phone before anything else
      setDraft(d);
      const net = await NetInfo.fetch();
      if (net.isConnected === false) { setBanner("offline"); return; }
      await sendDraft(d);
      sent.current = true;
      setBanner("sent");
      setTimeout(() => router.back(), 900);
    } catch (e) {
      const code = (e as { code?: string }).code ?? "";
      if (code.startsWith("network.")) setBanner("offline");
      else setError(errorMessage(t, e));
      const current = (await listDrafts()).find((x) => x.id === d.id);
      if (current) setDraft(current);
    } finally {
      setBusy(false);
    }
  };

  const locked = !!draft.noteId;
  const pickRow = (key: "customer" | "contract", icon: "business-outline" | "document-text-outline", label: string, value: string, empty: boolean) => (
    <Pressable key={key} testID={`note-${key}`} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} disabled={locked} onPress={() => setPicking(key)}
      style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 56, paddingHorizontal: space.lg }, pressed && { backgroundColor: colors.divider }]}>
      <Ionicons name={icon} size={20} color={colors.muted} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 12, color: colors.muted }}>{label}</Text>
        <Text numberOfLines={1} style={{ fontSize: font.body, fontWeight: "600", color: empty ? colors.primary : colors.text }}>{value}</Text>
      </View>
      {!locked && <Ionicons name="chevron-forward" size={20} color={colors.subtle} />}
    </Pressable>
  );
  return (
    <FormScreen
      header={<AppHeader title={t("note.title")} subtitle={t("note.prefilled")} backLabel={t("common.close")} onBack={() => void close()} />}
      footer={<>
        <Button label={t("note.saveDraft")} tone="outline" icon="save-outline" onPress={() => void saveLocal()} testID="note-save" />
        <Button label={t("note.send")} icon="send" onPress={() => void send()} busy={busy} testID="note-send" />
      </>}>
      {banner && (
        <Banner tone={banner === "sent" ? "green" : "amber"} icon={banner === "offline" ? "cloud-offline-outline" : undefined} title={t(`note.banner.${banner}.title`)}
          action={banner !== "sent" ? { label: t("note.sendNow"), onPress: () => void send(), busy, testID: "note-send-now" } : undefined}>
          {t(`note.banner.${banner}.text`)}
        </Banner>
      )}
      {error && <Banner tone="red">{error}</Banner>}

      <ListGroup>
        {pickRow("customer", "business-outline", t("note.customer"), draft.customerName || t("note.choose"), !draft.customerName)}
        {pickRow("contract", "document-text-outline", t("note.contract"), draft.contractNumber ?? t("note.noContract"), false)}
      </ListGroup>
      <PickerSheet visible={picking === "customer"} title={t("note.customer")} testPrefix="note-customer-option" value={draft.customerId || null} onClose={() => setPicking(null)}
        options={customers.map((c) => ({ value: c.id, label: c.name, sub: c.code ?? undefined }))}
        onChange={(id) => set({ customerId: id, customerName: customers.find((c) => c.id === id)?.name ?? "", contractId: null, contractNumber: null })} />
      <PickerSheet visible={picking === "contract"} title={t("note.contract")} testPrefix="note-contract-option" value={draft.contractId ?? ""} onClose={() => setPicking(null)}
        options={[{ value: "", label: t("note.noContract") }, ...contractChoices.map((k) => ({ value: k.id, label: k.number ?? k.draft_number, sub: k.title }))]}
        onChange={(id) => set({ contractId: id || null, contractNumber: id ? (contractChoices.find((k) => k.id === id)?.number ?? null) : null })} />

      <Card>
        <Field inputRef={bodyRef} id="note-body" label={t("note.body")} editable={!locked} multiline value={draft.body} onChangeText={(v) => set({ body: v })} placeholder={t("note.bodyPlaceholder")} />
        {!locked && (
          <View style={{ gap: space.sm }}>
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <View style={{ flex: 1 }}><Button size="sm" icon="mic-outline" label={t("note.speak")} tone="outline" onPress={() => bodyRef.current?.focus()} testID="note-speak" /></View>
              {aiOn && <View style={{ flex: 1 }}><Button size="sm" icon="sparkles-outline" label={t("note.readWithAI")} tone="outline" onPress={() => void readWithAI()} busy={busy} disabled={!draft.body.trim()} testID="note-ai" /></View>}
            </View>
            <View style={{ flexDirection: "row", gap: 6 }}>
              <Ionicons name="information-circle-outline" size={16} color={colors.muted} style={{ marginTop: 1 }} />
              <Text style={{ flex: 1, fontSize: font.caption, color: colors.muted, lineHeight: 18 }}>{t("note.voiceHint")}</Text>
            </View>
          </View>
        )}
      </Card>

      <Card>
        <Text style={{ fontSize: font.small, fontWeight: "600", color: colors.textSecondary }}>{t("note.photos", { count: draft.photos.length })}</Text>
        <PhotoStrip addTestID="note-add-photo" addLabel={t("note.addPhoto")}
          photos={draft.photos.map((p, i) => ({ key: p.uri, uri: p.uri, label: t("note.photo", { n: i + 1 }) }))}
          removeLabel={(p) => t("mobile.removePhotoNamed", { name: p.label })}
          onRemove={locked ? undefined : (key) => set({ photos: draft.photos.filter((p) => p.uri !== key) })}
          onPick={locked ? undefined : (fromLibrary) => void addPhoto(!fromLibrary)} />
      </Card>

      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <Ionicons name="flag-outline" size={18} color={colors.primary} />
          <Text accessibilityRole="header" style={{ fontSize: font.body, fontWeight: "700", color: colors.text }}>{t("note.next")}</Text>
        </View>
        <Field id="note-task" label={t("note.taskTitle")} editable={!locked} value={draft.taskTitle} onChangeText={(v) => set({ taskTitle: v })} />
        <DateField id="note-due" label={t("note.remind")} editable={!locked} value={due} onChangeText={setDue} />
        {!!parseDay(due) && !locked && <RemindChips day={parseDay(due)!} value={draft.taskRemindAt} onChange={(v) => set({ taskRemindAt: v })} />}
      </Card>
      {!!draft.customerId && <EarlierNotes key={draft.customerId} customerId={draft.customerId} />}
    </FormScreen>
  );
}
