/** How many threads a bot may open in one turn: env, then config.json, then 50. */
export const DEFAULT_MAX_THREADS_OPENED_PER_TURN = 50;
export const MIN_MAX_THREADS_OPENED_PER_TURN = 1;
export const MAX_MAX_THREADS_OPENED_PER_TURN = 200;

export function envMaxThreadsOpenedPerTurn(env: NodeJS.ProcessEnv = process.env): number | undefined {
  const raw = env.OMB_MAX_THREADS_OPENED_PER_TURN?.trim();
  if (!raw) return undefined;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

export function configuredMaxThreadsOpenedPerTurn(raw: unknown): number {
  return typeof raw === "number" && Number.isInteger(raw)
    && raw >= MIN_MAX_THREADS_OPENED_PER_TURN && raw <= MAX_MAX_THREADS_OPENED_PER_TURN
    ? raw
    : DEFAULT_MAX_THREADS_OPENED_PER_TURN;
}

export function maxThreadsOpenedPerTurn(
  cfg: { threads?: { maxOpenedPerTurn?: number } },
  env: NodeJS.ProcessEnv = process.env,
): number {
  return envMaxThreadsOpenedPerTurn(env) ?? configuredMaxThreadsOpenedPerTurn(cfg.threads?.maxOpenedPerTurn);
}
