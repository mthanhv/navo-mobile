/// <reference types="jest" />
import { api, ApiError, upload } from "./api";
import { listPending, queueExpense, ReceiptUploadError, removePending, replaceReceipt, sendPending } from "./tripExpenses";
// Review 3 Dec 2026: the expense was saved, then its receipt upload was refused; saving again made
// a second expense. The saved line is kept and only its photo is sent again.
const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItem: jest.fn(async (k: string, v: string) => { mockStore.set(k, v); }),
}));
jest.mock("expo-file-system/legacy", () => ({ documentDirectory: null }));
let mockN = 0;
jest.mock("expo-crypto", () => ({ randomUUID: () => `id-${++mockN}` }));
jest.mock("./drafts", () => ({ draftOwner: () => "owner" }));
jest.mock("./api", () => {
  class ApiError extends Error { status: number; constructor(...args: [number, string, string]) { super(args[2]); this.status = args[0]; } }
  return { ApiError, API_URL: "x", api: jest.fn(), upload: jest.fn() };
});


const body = { category: "hotel" as const, spent_on: "2026-12-01", amount: "500000", vat_amount: "0", invoice_number: null, seller: null, seller_tax_code: null, note: null };
const photo = { uri: "file:///camera/1.jpg", name: "hoa-don.jpg", type: "image/jpeg" };

beforeEach(() => { mockStore.clear(); jest.mocked(api).mockReset(); jest.mocked(upload).mockReset(); });

test("a refused receipt keeps the saved expense; retrying sends only the photo", async () => {
  jest.mocked(api).mockImplementation(async (_path, opts) => ({ expenses: [{ id: "line-1", client_id: (opts?.body as { client_id: string }).client_id }] }) as never);
  jest.mocked(upload).mockRejectedValueOnce(new ApiError(400, "validation.invalid_request", "refused"));
  const p = await queueExpense("trip-1", "CT-1", body, photo);

  const err = await sendPending(p).catch((e) => e);
  expect(err).toBeInstanceOf(ReceiptUploadError);
  expect(err.lineId).toBe("line-1");
  expect(await listPending()).toEqual([expect.objectContaining({ id: p.id, lineId: "line-1" })]);

  jest.mocked(upload).mockResolvedValueOnce({} as never);
  const again = await replaceReceipt(p.id, { ...photo, uri: "file:///camera/2.jpg" });
  await sendPending(again!);
  expect(api).toHaveBeenCalledTimes(1); // the expense was created once
  expect(upload).toHaveBeenLastCalledWith("/files", expect.objectContaining({ owner_id: "line-1" }), expect.objectContaining({ uri: "file:///camera/2.jpg" }));
  expect(await listPending()).toEqual([]);
});

test("offline during the upload: the line waits as it was, not as a refusal", async () => {
  jest.mocked(api).mockImplementation(async (_path, opts) => ({ expenses: [{ id: "line-2", client_id: (opts?.body as { client_id: string }).client_id }] }) as never);
  jest.mocked(upload).mockRejectedValueOnce(new ApiError(0, "network.offline", "offline"));
  const p = await queueExpense("trip-1", "CT-1", body, photo);
  const err = await sendPending(p).catch((e) => e);
  expect(err).not.toBeInstanceOf(ReceiptUploadError);
  expect(await listPending()).toHaveLength(1);
  await removePending(p.id);
});
