import "server-only";
import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  ParsedInstruction,
  PartiallyDecodedInstruction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import {
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
} from "@solana/spl-token";
import bs58 from "bs58";
import { RPC_URL, USDC_MINT, FEE_WALLET_ADDRESS } from "./publicConfig";
import { USDC_DECIMALS } from "./rules";

export const MEMO_PROGRAM = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
const MAX_TX_AGE_SEC = 15 * 60;

export const connection = () =>
  new Connection(process.env.RPC_URL || RPC_URL, "confirmed");
export const usdcMint = () => new PublicKey(USDC_MINT);

let _treasury: Keypair | null = null;
export function treasury(): Keypair {
  if (_treasury) return _treasury;
  const raw = process.env.TREASURY_SECRET_KEY;
  if (!raw) throw new Error("TREASURY_SECRET_KEY missing");
  const bytes = raw.trim().startsWith("[")
    ? Uint8Array.from(JSON.parse(raw))
    : bs58.decode(raw.trim());
  _treasury = Keypair.fromSecretKey(bytes);
  return _treasury;
}

export const ata = (owner: PublicKey) => getAssociatedTokenAddressSync(usdcMint(), owner, true);
export const treasuryAta = () => ata(treasury().publicKey);
export const feeAta = () => ata(new PublicKey(FEE_WALLET_ADDRESS));

export type Deposit = {
  sender: string; // wallet that signed the USDC transfers
  memo: string;
  toTreasury: number;
  toFee: number;
};

/**
 * Reads a confirmed transaction and returns the USDC moved to the treasury and the fee wallet.
 * Rejects failed, old, or memo-less transactions, and transfers from more than one sender.
 */
export async function readDeposit(signature: string): Promise<Deposit> {
  const tx = await connection().getParsedTransaction(signature, {
    commitment: "confirmed",
    maxSupportedTransactionVersion: 0,
  });
  if (!tx) throw new Error("Transaction not found yet. Wait a few seconds and retry.");
  if (tx.meta?.err) throw new Error("Transaction failed on chain");
  const now = Math.floor(Date.now() / 1000);
  if (!tx.blockTime || now - tx.blockTime > MAX_TX_AGE_SEC) throw new Error("Transaction too old");

  const tAta = treasuryAta().toBase58();
  const fAta = feeAta().toBase58();
  const mint = USDC_MINT;
  let toTreasury = 0;
  let toFee = 0;
  let memo = "";
  const senders = new Set<string>();

  for (const ix of tx.transaction.message.instructions as (ParsedInstruction | PartiallyDecodedInstruction)[]) {
    const programId = ix.programId.toBase58();
    if (programId === MEMO_PROGRAM && "parsed" in ix) {
      memo = typeof ix.parsed === "string" ? ix.parsed : String(ix.parsed);
      continue;
    }
    if (!("parsed" in ix) || ix.program !== "spl-token") continue;
    const { type, info } = ix.parsed as { type: string; info: Record<string, any> };
    if (type !== "transferChecked") continue; // we only build transferChecked, which includes the mint
    if (info.mint !== mint) continue;
    const amount = Number(info.tokenAmount?.amount ?? 0);
    if (info.destination === tAta) toTreasury += amount;
    else if (info.destination === fAta) toFee += amount;
    else continue;
    senders.add(info.authority ?? info.multisigAuthority);
  }

  if (!memo) throw new Error("Missing TekMarkets memo");
  if (senders.size !== 1) throw new Error("Deposit must come from exactly one wallet");
  return { sender: [...senders][0], memo, toTreasury, toFee };
}

/** Sends USDC from the treasury to one or more wallets in a single transaction (all or nothing). */
export async function sendUsdc(payments: { to: string; amount: number }[]): Promise<string> {
  const list = payments.filter((p) => p.amount > 0);
  if (list.length === 0) throw new Error("Nothing to send");
  const max = Number(process.env.MAX_PAYOUT_UNITS || 0);
  for (const p of list) {
    if (max > 0 && p.amount > max) throw new Error("Payout above safety limit; needs manual review");
  }
  const conn = connection();
  const t = treasury();
  const tx = new Transaction();
  for (const p of list) {
    const recipient = new PublicKey(p.to);
    const recipientAta = ata(recipient);
    tx.add(
      createAssociatedTokenAccountIdempotentInstruction(t.publicKey, recipientAta, recipient, usdcMint()),
      createTransferCheckedInstruction(treasuryAta(), usdcMint(), recipientAta, t.publicKey, p.amount, USDC_DECIMALS)
    );
  }
  return sendAndConfirmTransaction(conn, tx, [t], { commitment: "confirmed" });
}
