import { NextResponse } from "next/server";
export const ok = (data: unknown) => NextResponse.json(data);
export const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
export const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
