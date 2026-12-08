import "server-only"

import { createClient } from "@supabase/supabase-js"

import { ConfigurationError, getSecretKey, getSupabaseConfig } from "@/server/env"
import type { Database } from "@/types/database"

/**
 * The only use of the secret key in the app. It is wrapped so that callers can
 * invoke an explicit allow-list of database functions and nothing else: no
 * table access, no other functions. Each listed function validates its own
 * input and is executable by the service role only.
 */
type Functions = Database["public"]["Functions"]

const ALLOWED = ["record_auth_event"] as const satisfies readonly (keyof Functions)[]

export type PublicRpcName = (typeof ALLOWED)[number]

export function isSecretKeyConfigured(): boolean {
  return getSupabaseConfig() !== null && getSecretKey() !== null
}

export async function callPublicRpc<N extends PublicRpcName>(
  name: N,
  args: Functions[N]["Args"],
): Promise<Functions[N]["Returns"]> {
  if (!(ALLOWED as readonly string[]).includes(name)) {
    throw new Error(`Function ${name} is not on the allow-list.`)
  }
  const config = getSupabaseConfig()
  const secretKey = getSecretKey()
  if (!config || !secretKey) {
    throw new ConfigurationError("Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY.")
  }

  const client = createClient<Database>(config.url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  // supabase-js can't infer argument types for a generic function name, so the
  // call goes through a plain signature; callPublicRpc's own signature keeps
  // callers type-checked against the generated Database types.
  const rpc = client.rpc.bind(client) as unknown as RpcCall
  const { data, error } = await rpc(name, args)
  if (error) throw new Error(`${name} failed: ${error.message}`)
  return data as Functions[N]["Returns"]
}

type RpcCall = (
  name: string,
  args: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { message: string } | null }>
