import { useCallback, useEffect, useRef, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import NetInfo from "@react-native-community/netinfo";
import { useApi } from "../../lib/useApi";
import { useT } from "../../lib/i18n";
import { errorMessage, fieldErrors } from "../../lib/errors";
import { formatDate, parseDayInput, parseDecimalInput, todayISO } from "../../lib/format";
import { ApiError, type LocalFile } from "../../lib/api";
import { emptyExpenseForm, fillFromReceipt, queueExpense, readReceipt, ReceiptUploadError, receiptHasValues, removePending, replaceReceipt, sendPending, type ExpenseForm, type PendingExpense, type Receipt } from "../../lib/tripExpenses";
import { TRIP_CATEGORIES, type Trip, type TripCategory } from "../../lib/types";
import { AppHeader, Banner, Button, Card, ChoiceList, DateField, Field, FormScreen, NumberField } from "../../components/ui";
import { ScanDocument } from "../../components/ScanDocument";

/**
 * Add an expense to a trip: photograph the receipt (Navo reads it and fills the empty fields),
 * check the values, save. Without a signal the line waits on the phone and goes out later, once.
 */
export default function NewExpenseScreen() {
  const { trip: tripId } = useLocalSearchParams<{ trip: string }>();
  const { t, lang } = useT();
  const trip = useApi<Trip>(`/trips/${tripId}`);
  const ai = useApi<{ enabled: boolean }>("/ai/status");
  const [form, setForm] = useState<ExpenseForm>(() => emptyExpenseForm(formatDate(todayISO())));
  const [photo, setPhoto] = useState<LocalFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [queued, setQueued] = useState(false);
  // The expense is saved but its receipt photo was refused: only the photo can be sent again.
  const [savedLine, setSavedLine] = useState<string | null>(null);
  const formRef = useRef(form);
  const touched = useRef(false);
  // Fields the receipt filled, marked for checking until edited.
  const [fromReceipt, setFromReceipt] = useState<Set<keyof ExpenseForm>>(() => new Set());
  useEffect(() => { formRef.current = form; }, [form]);
  const set = (patch: Partial<ExpenseForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setFromReceipt((was) => (Object.keys(patch).some((k) => was.has(k as keyof ExpenseForm)) ? new Set([...was].filter((k) => !(k in patch))) : was));
  };
  const onReading = useCallback((r: Receipt) => {
    const { form: next, filled } = fillFromReceipt(formRef.current, r, touched.current);
    formRef.current = next;
    setForm(next);
    setFromReceipt((was) => new Set([...was, ...filled]));
    return filled.length;
  }, []);
  const save = async () => {
    const day = parseDayInput(form.spent_on);
    const amount = parseDecimalInput(form.amount, lang);
    const vat = form.vat_amount.trim() ? parseDecimalInput(form.vat_amount, lang) : "0";
    const errs: Record<string, string> = {};
    if (!day) errs.spent_on = t("validation.date");
    if (amount === null) errs.amount = t("validation.decimal");
    if (vat === null) errs.vat_amount = t("validation.decimal");
    setErrors(errs);
    if (Object.keys(errs).length || !trip.data) return;
    setBusy(true); setError(null);
    const opt = (s: string) => s.trim() || null;
    let p: PendingExpense | null = null;
    try {
      p = await queueExpense(trip.data.id, trip.data.number, { category: form.category, spent_on: day!, amount: amount!, vat_amount: vat!,
        invoice_number: opt(form.invoice_number), seller: opt(form.seller), seller_tax_code: opt(form.seller_tax_code), note: opt(form.note) }, photo);
      if ((await NetInfo.fetch()).isConnected === false) { setQueued(true); setBusy(false); return; }
      await sendPending(p);
      router.back();
    } catch (e) {
      if (e instanceof ReceiptUploadError) { receiptRefused(e); return; }
      // A lost signal: the line waits on the phone. Refused by the API: back to the form to correct.
      const offline = !(e instanceof ApiError) || e.status === 0;
      if (!offline && p) await removePending(p.id);
      setError(errorMessage(t, e)); setErrors(fieldErrors(t, e)); setQueued(offline); setBusy(false);
    }
  };
  const receiptRefused = (e: ReceiptUploadError) => {
    setSavedLine(e.pendingId); setErrors({}); setBusy(false);
    setError(t("trips.receiptRefused", { reason: errorMessage(t, e.cause) }));
  };
  // Sends the (possibly new) photo for the saved expense; never creates the expense again.
  const sendReceipt = async () => {
    if (!savedLine || !photo) return;
    setBusy(true); setError(null);
    try {
      const p = await replaceReceipt(savedLine, photo);
      if (p) await sendPending(p);
      router.back();
    } catch (e) {
      if (e instanceof ReceiptUploadError) { receiptRefused(e); return; }
      setError(errorMessage(t, e)); setBusy(false);
    }
  };
  const keepWithoutReceipt = async () => { if (savedLine) await removePending(savedLine); router.back(); };
  const categories = TRIP_CATEGORIES.map((c) => ({ value: c, label: t(`trips.category.${c}`) }));
  return (
    <FormScreen header={<AppHeader title={t("trips.addExpense")} subtitle={trip.data ? `${trip.data.number} · ${trip.data.purpose}` : undefined} backLabel={t("common.close")} onBack={() => router.back()} />}
      footer={savedLine ? <>
          <Button label={t("trips.keepWithoutReceipt")} tone="outline" onPress={() => void keepWithoutReceipt()} disabled={busy} testID="expense-receipt-skip" />
          <Button label={t("trips.sendReceipt")} icon="cloud-upload-outline" onPress={() => void sendReceipt()} busy={busy} disabled={!photo} testID="expense-receipt-retry" />
        </>
        : !queued ? <Button label={t("common.save")} icon="checkmark" onPress={() => void save()} busy={busy} testID="expense-save" /> : <Button label={t("common.close")} tone="outline" onPress={() => router.back()} />}>
      {queued && <Banner tone="amber" icon="cloud-offline-outline">{t("trips.savedOffline")}</Banner>}
      {error && <Banner tone="red">{error}</Banner>}
      {!queued && (
        <ScanDocument texts="scanReceipt" fileName="hoa-don.jpg" testPrefix="receipt" photo={photo} onPhoto={setPhoto} read={readReceipt} hasValues={receiptHasValues} onReading={onReading} canRead={!!ai.data?.enabled} />
      )}
      {!savedLine && <><Card>
        <ChoiceList id="expense-category" label={t("trips.categoryLabel")} value={form.category} options={categories} onChange={(c) => { touched.current = true; set({ category: c as TripCategory }); }} />
        <DateField id="expense-date" filled={fromReceipt.has("spent_on")} label={t("trips.spentOn")} required value={form.spent_on} onChangeText={(x) => set({ spent_on: x })} error={errors.spent_on} />
        <NumberField id="expense-amount" filled={fromReceipt.has("amount")} label={t("trips.amount")} required value={form.amount} onChangeText={(x) => set({ amount: x })} error={errors.amount} />
        <NumberField id="expense-vat" filled={fromReceipt.has("vat_amount")} label={t("trips.vat")} value={form.vat_amount} onChangeText={(x) => set({ vat_amount: x })} error={errors.vat_amount} />
      </Card>
      <Card>
        <Field id="expense-seller" filled={fromReceipt.has("seller")} label={t("trips.seller")} value={form.seller} onChangeText={(x) => set({ seller: x })} error={errors.seller} />
        <Field id="expense-invoice" filled={fromReceipt.has("invoice_number")} label={t("trips.invoiceNumber")} value={form.invoice_number} onChangeText={(x) => set({ invoice_number: x })} error={errors.invoice_number} />
        <Field id="expense-tax" filled={fromReceipt.has("seller_tax_code")} label={t("trips.sellerTaxCode")} keyboardType="numbers-and-punctuation" value={form.seller_tax_code} onChangeText={(x) => set({ seller_tax_code: x })} error={errors.seller_tax_code} />
        <Field id="expense-note" label={t("trips.note")} multiline value={form.note} onChangeText={(x) => set({ note: x })} error={errors.note} />
      </Card></>}
    </FormScreen>
  );
}
