import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

async function checkRealtime() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("Configure a URL e a chave publicável do Supabase no GitHub.");
  }

  const settings = await fetch(new URL("/auth/v1/settings", url), {
    headers: { apikey: key },
    signal: AbortSignal.timeout(10_000),
  });
  await settings.body?.cancel();
  if (settings.status === 540) {
    throw new Error("Projeto Supabase pausado (HTTP 540). Retome-o no painel do Supabase.");
  }
  if (!settings.ok) {
    throw new Error(`A API do Supabase retornou HTTP ${settings.status}.`);
  }

  const client = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    realtime: { timeout: 10_000 },
  });
  const channel = client.channel(`room:${randomUUID()}`, {
    config: { broadcast: { self: false }, presence: { key: "host" } },
  });

  try {
    await new Promise((resolve, reject) => {
      channel.subscribe((status, error) => {
        if (status === "SUBSCRIBED") {
          resolve();
        } else {
          reject(new Error(`Falha na entrada da sala (${status}).`, { cause: error }));
        }
      });
    });

    const presence = await channel.track({ role: "host" });
    if (presence !== "ok") {
      throw new Error(`Falha ao registrar presença na sala (${presence}).`);
    }
    console.log("Supabase Realtime disponível. Entrada na sala e presença confirmadas.");
  } finally {
    await client.removeChannel(channel);
    client.realtime.disconnect();
  }
}

checkRealtime().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
