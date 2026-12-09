import "server-only";
import { NextResponse } from "next/server";
import { getCtx, type Ctx } from "./supabase/server";

export const ok = (data: unknown, init?: ResponseInit) => NextResponse.json(data, init);
export const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

/** Wrap a route handler: requires a signed-in user and turns thrown errors into JSON. */
export function withUser<A extends unknown[]>(fn: (ctx: Ctx, ...args: A) => Promise<Response>) {
  return async (...args: A) => {
    const ctx = await getCtx();
    if (!ctx) return fail("You are signed out. Please sign in again.", 401);
    try {
      return await fn(ctx, ...args);
    } catch (e) {
      console.error(e);
      return fail((e as Error).message || "Something went wrong", 500);
    }
  };
}

export const publicRoute = <A extends unknown[]>(fn: (...args: A) => Promise<Response>) =>
  async (...args: A) => {
    try {
      return await fn(...args);
    } catch (e) {
      console.error(e);
      return fail((e as Error).message || "Something went wrong", 502);
    }
  };
