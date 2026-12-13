import { APIEmoji, Snowflake } from "discord-api-types/v9";
import { GuildOrUserConfig } from "../util/constants";

export interface ModVersionData {
  [key: string]: any;
}

export interface ManagerState {
  guildConfigs: Record<Snowflake, GuildOrUserConfig>;
  userConfigs: Record<Snowflake, GuildOrUserConfig>;
  modVersions: Record<string, ModVersionData>;
  appEmojis: APIEmoji[];
}
