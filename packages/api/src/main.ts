import { createApp } from "./app";
import { createPool } from "./db";
import { readEnv } from "./env";
import { PresenceTracker, startPresence } from "./gatePresence";
import { loadSigningKeys } from "./keys";
import {
  createPlugApp,
  pgPlugStore,
  readPlugConfig,
  remoteJwks,
} from "./lighthousePlug";
import { migrate } from "./migrate";
import { pgStore } from "./store";

const env = readEnv();
const pool = createPool(env);
// An idle client dropping must not crash the process.
pool.on("error", (err) => console.error("pg pool error", err));

if (env.migrateOnBoot) {
  const applied = await migrate(pool);
  console.log(`migrations applied: ${applied.length}`);
}

const keys = await loadSigningKeys(env.jwtPrivateKeyFile).catch((err) => {
  console.error(err.message);
  process.exit(1);
});

const store = pgStore(pool);
const presence = new PresenceTracker();
const stopPresence = startPresence(env, store, presence);

const server = createApp(pool, { env, keys, store, presence }).listen(
  env.apiPort,
  env.apiHost,
  () => {
    console.log(`api listening on ${env.apiHost}:${env.apiPort}`);
  },
);

// The Lighthouse plug: its own port, off unless LIGHTHOUSE_PLUG=on, never public.
const plugCfg = readPlugConfig();
const plugServer = plugCfg
  ? createPlugApp({
      env,
      pool,
      store,
      plug: pgPlugStore(pool),
      presence,
      keys: remoteJwks(plugCfg.jwksUrl),
    }).listen(plugCfg.port, "0.0.0.0", () =>
      console.log(`lighthouse plug listening on :${plugCfg.port}`),
    )
  : null;

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => {
    stopPresence();
    server.close();
    plugServer?.close();
    void pool.end().finally(() => process.exit(0));
  });
}
