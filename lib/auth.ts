import "server-only";
import nacl from "tweetnacl";
import bs58 from "bs58";
import { PublicKey } from "@solana/web3.js";

const MAX_AGE_MS = 5 * 60 * 1000;

/** Checks that `wallet` signed exactly `message`, and that the timestamp is recent. */
export function verifyWalletSignature(wallet: string, message: string, signatureB58: string, ts: number) {
  if (!ts || Math.abs(Date.now() - ts) > MAX_AGE_MS) throw new Error("Signature expired, try again");
  const ok = nacl.sign.detached.verify(
    new TextEncoder().encode(message),
    bs58.decode(signatureB58),
    new PublicKey(wallet).toBytes()
  );
  if (!ok) throw new Error("Invalid wallet signature");
}
