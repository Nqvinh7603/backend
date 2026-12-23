// Hình trung tâm của trang Khoá học: một cái ví hai người chạy thật trong trang. Mỗi lần chuyển ghi hai dòng sổ cái cộng lại
// bằng 0; gửi lại cùng một lệnh thì có khoá idempotency chỉ trừ một lần, không khoá thì trừ lần nữa. Phần thuần để test.
export const AMOUNT = 50_000;
export const ROWS = 4;

export type Account = "lan" | "minh";
export type Entry = { id: number; transfer: number; account: Account; amount: number };
// idle: chưa làm gì. posted: ghi một lệnh mới. deduped: gửi lại, nhận kết quả cũ. doubled: gửi lại, bị trừ thêm. empty: hết tiền.
export type Outcome = "idle" | "posted" | "deduped" | "doubled" | "empty";
// moves: số lần có gì đó chạy trên đường (để hoạt ảnh chạy lại). charged: lệnh gần nhất đã bị trừ bao nhiêu lần.
export type Wallet = { opening: Record<Account, number>; entries: Entry[]; transfers: number; charged: number; moves: number; outcome: Outcome };
export type Action = { type: "transfer" } | { type: "resend"; hasKey: boolean } | { type: "reset" };

export const OPENING: Wallet = { opening: { lan: 500_000, minh: 120_000 }, entries: [], transfers: 0, charged: 0, moves: 0, outcome: "idle" };

// Số dư không lưu riêng: bằng số đầu kỳ cộng mọi dòng của tài khoản, đúng cách sổ cái làm.
export const balanceOf = (wallet: Wallet, account: Account) => wallet.entries.reduce((sum, entry) => (entry.account === account ? sum + entry.amount : sum), wallet.opening[account]);
export const ledgerSum = (wallet: Wallet) => wallet.entries.reduce((sum, entry) => sum + entry.amount, 0);

function post(wallet: Wallet, charged: number, outcome: Outcome): Wallet {
  if (balanceOf(wallet, "lan") < AMOUNT) return { ...wallet, outcome: "empty" };
  const transfer = wallet.transfers + 1;
  const id = wallet.entries.length;
  return {
    ...wallet,
    entries: [...wallet.entries, { id, transfer, account: "lan", amount: -AMOUNT }, { id: id + 1, transfer, account: "minh", amount: AMOUNT }],
    transfers: transfer,
    charged,
    moves: wallet.moves + 1,
    outcome,
  };
}

export function walletReducer(wallet: Wallet, action: Action): Wallet {
  if (action.type === "reset") return { ...OPENING, moves: wallet.moves };
  if (action.type === "transfer") return post(wallet, 1, "posted");
  if (!wallet.transfers) return wallet;
  if (action.hasKey) return { ...wallet, moves: wallet.moves + 1, outcome: "deduped" };
  return post(wallet, wallet.charged + 1, "doubled");
}
