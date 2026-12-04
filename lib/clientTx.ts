"use client";
import { Buffer } from "buffer";
import { Connection, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import {
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
} from "@solana/spl-token";
import bs58 from "bs58";
import { USDC_MINT } from "./publicConfig";
import { USDC_DECIMALS, fmtUsdc } from "./rules";

const MEMO_PROGRAM = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

type Wallet = {
  publicKey: PublicKey | null;
  sendTransaction: (tx: Transaction, conn: Connection) => Promise<string>;
  signMessage?: (msg: Uint8Array) => Promise<Uint8Array>;
};

export async function usdcBalance(conn: Connection, owner: PublicKey): Promise<number> {
  const mint = new PublicKey(USDC_MINT);
  const acct = getAssociatedTokenAddressSync(mint, owner);
  try {
    const b = await conn.getTokenAccountBalance(acct);
    return Number(b.value.amount);
  } catch {
    return 0;
  }
}

/** Builds, signs (in the user's wallet) and confirms a USDC payment with a TekMarkets memo. */
export async function payUsdc(
  conn: Connection,
  wallet: Wallet,
  transfers: { to: string; amount: number }[],
  memo: string
): Promise<string> {
  const owner = wallet.publicKey;
  if (!owner) throw new Error("Connect your wallet first");
  const mint = new PublicKey(USDC_MINT);
  const total = transfers.reduce((s, t) => s + t.amount, 0);
  const bal = await usdcBalance(conn, owner);
  if (bal < total) throw new Error(`You need ${fmtUsdc(total)} USDC but have ${fmtUsdc(bal)}`);

  const from = getAssociatedTokenAddressSync(mint, owner);
  const tx = new Transaction();
  for (const t of transfers) {
    if (t.amount <= 0) continue;
    const toOwner = new PublicKey(t.to);
    const toAta = getAssociatedTokenAddressSync(mint, toOwner, true);
    tx.add(createAssociatedTokenAccountIdempotentInstruction(owner, toAta, toOwner, mint));
    tx.add(createTransferCheckedInstruction(from, mint, toAta, owner, t.amount, USDC_DECIMALS));
  }
  tx.add(new TransactionInstruction({ programId: MEMO_PROGRAM, keys: [], data: Buffer.from(memo, "utf8") }));

  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash("confirmed");
  tx.recentBlockhash = blockhash;
  tx.feePayer = owner;
  const sig = await wallet.sendTransaction(tx, conn);
  await conn.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
  return sig;
}

/** Asks the wallet to sign a plain message (free, no transaction) to prove ownership. */
export async function signText(wallet: Wallet, message: string): Promise<string> {
  if (!wallet.signMessage) throw new Error("This wallet can't sign messages");
  const sig = await wallet.signMessage(new TextEncoder().encode(message));
  return bs58.encode(sig);
}

/** POSTs JSON and retries briefly while the RPC catches up with a fresh transaction. */
export async function postJson<T>(url: string, body: unknown, retries = 4): Promise<T> {
  for (let i = 0; ; i++) {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json();
    if (res.ok) return data as T;
    if (i < retries && /not found yet/i.test(data.error || "")) {
      await new Promise((r) => setTimeout(r, 2000));
      continue;
    }
    throw new Error(data.error || "Request failed");
  }
}

export const shortAddr = (a: string) => `${a.slice(0, 4)}...${a.slice(-4)}`;
export const explorerTx = (sig: string, cluster: string) =>
  `https://solscan.io/tx/${sig}${cluster === "mainnet-beta" ? "" : `?cluster=${cluster}`}`;

/** Shrinks a photo from the gallery (any format the browser can open, incl. iPhone HEIC) to a JPEG under ~1600px. */
export async function compressImage(file: File, maxSize = 1600, quality = 0.85): Promise<File> {
  if (file.type === "image/gif") return file; // keep animations
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Couldn't open that image. Try a JPG or PNG."));
      i.src = url;
    });
    const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
    if (!blob) throw new Error("Couldn't process that image");
    return new File([blob], "image.jpg", { type: "image/jpeg" });
  } finally {
    URL.revokeObjectURL(url);
  }
}
