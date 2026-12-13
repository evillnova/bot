// Replacements for things the hosted Fire backend used to provide.
import { Snowflake } from "discord-api-types/globals";

const list = (value?: string) => (value ?? "").split(/[\s,]+/).filter(Boolean);

/** IDs in OWNER (one, or several separated by commas). Owners are superusers. */
export const owners = () => list(process.env.OWNER) as Snowflake[];

export const isOwnerId = (id: string) => owners().includes(id as Snowflake);

/** Experiments are switched on for everything by naming them in EXPERIMENTS. */
export const experimentEnabled = (id: string) =>
  list(process.env.EXPERIMENTS).includes(id);

/** IMAGE_SCAN_THREADS="serverId:alertThreadId,serverId:alertThreadId" */
export const imageScanThreads = (): Record<string, Snowflake> =>
  Object.fromEntries(
    list(process.env.IMAGE_SCAN_THREADS)
      .map((pair) => pair.split(":"))
      .filter(([guild, thread]) => guild && thread)
  );
