import { Fire } from "@fire/lib/Fire";
import { FireGuild } from "@fire/lib/extensions/guild";
import { FireUser } from "@fire/lib/extensions/user";
import { Snowflake } from "discord-api-types/globals";
import { FireMember } from "../extensions/guildmember";
import { GuildOrUserConfig, SettingsValueTypes } from "./constants";

class MissingUpdatedByError extends Error {}

type Table = "guildconfig" | "userconfig";

const save = (
  client: Fire,
  table: Table,
  column: "gid" | "uid",
  id: Snowflake,
  data: GuildOrUserConfig
) =>
  client.db.query(
    `INSERT INTO ${table} (${column}, data) VALUES ($1::text::bigint, $2::text::jsonb) ON CONFLICT (${column}) DO UPDATE SET data = EXCLUDED.data;`,
    [id, JSON.stringify(data)]
  );

/** Reads every saved setting into memory. Runs once, before login. */
export async function loadSettings(client: Fire) {
  for (const [table, column, target] of [
    ["guildconfig", "gid", client.manager.state.guildConfigs],
    ["userconfig", "uid", client.manager.state.userConfigs],
  ] as const) {
    const rows = await client.db.query<{ id: Snowflake; data: any }>(
      `SELECT ${column}::text AS id, data FROM ${table};`
    );
    for await (const row of rows) target[row.id] = row.data;
  }
}

export class GuildSettings {
  guild: Snowflake | FireGuild;
  client: Fire;

  constructor(client: Fire, guild: Snowflake | FireGuild) {
    this.client = client;
    this.guild = guild;
    if (this.unmigrated)
      (async () => {
        await client.waitUntilReady();
        const migrated = await this.runMigration();
        if (!migrated)
          return this.console.error(
            `Migration "${this.migrationId}" failed`,
            this.guild instanceof FireGuild && this.guild.name
              ? ` for ${this.guild.name}`
              : ""
          );
        const updatedConfig = await this.set(
          `settings.migration.${this.migrationId}`,
          true,
          client.user
        );
        this.console.log(
          `Migration "${this.migrationId}" complete`,
          this.guild instanceof FireGuild && this.guild.name
            ? `for ${this.guild.name}`
            : this.guild,
          updatedConfig
            ? ""
            : "however adding the migration key to its config failed"
        );
      })();
  }

  get console() {
    return this.client.getLogger(
      `GuildSettings:${
        this.guild instanceof FireGuild ? this.guild.id : this.guild
      }`
    );
  }

  get id() {
    return this.guild instanceof FireGuild ? this.guild.id : this.guild;
  }

  private get data() {
    return (
      this.client.manager.state.guildConfigs[this.id] ??
      (this.client.manager.state.guildConfigs[this.id] = {})
    );
  }

  // will check if migration is needed for the current migration script
  // must be synchronous so it can be used in the constructor and the getter below
  shouldMigrate() {
    return false;
  }

  // boolean to determine whether the migration has been run (based on the migrationId)
  // if a migration is needed (based on the return value of shouldMigrate)
  get unmigrated() {
    return (
      this.shouldMigrate() &&
      !this.has(`settings.migration.${this.migrationId}`)
    );
  }

  // unique identifier for the migration script
  get migrationId() {
    return "";
  }

  // will be empty unless there's a migration to run
  async runMigration(): Promise<boolean> {
    return true;
  }

  has(key: string) {
    return key in this.data;
  }

  get<T extends SettingsValueTypes>(option: string, defaultValue: T = null): T {
    return (this.data[option] ?? defaultValue) as T;
  }

  async set<T extends SettingsValueTypes>(
    key: string,
    value: T = null,
    updatedBy: FireUser | FireMember
  ) {
    if (!updatedBy) throw new MissingUpdatedByError();
    this.data[key] = value;
    await save(this.client, "guildconfig", "gid", this.id, this.data);
    return true;
  }

  async delete(key: string, updatedBy: FireUser | FireMember) {
    if (!this.has(key)) return true;
    if (!updatedBy) throw new MissingUpdatedByError();
    delete this.data[key];
    await save(this.client, "guildconfig", "gid", this.id, this.data);
    return true;
  }

  static async retrieve(
    guild: Snowflake | FireGuild,
    client: Fire
  ): Promise<GuildSettings | false> {
    return new GuildSettings(client, guild);
  }
}

export class UserSettings {
  user: Snowflake | FireUser;
  client: Fire;

  constructor(client: Fire, user: Snowflake | FireUser) {
    this.client = client;
    this.user = user;
    if (this.unmigrated)
      (async () => {
        const migrated = await this.runMigration();
        if (!migrated)
          return this.console.error(
            `Migration "${this.migrationId}" failed${
              this.user instanceof FireUser ? ` for ${this.user}` : ""
            }`
          );
        const updatedConfig = await this.set(
          `settings.migration.${this.migrationId}`,
          true
        );
        this.console.log(
          `Migration "${this.migrationId}" complete`,
          this.user instanceof FireUser ? `for ${this.user}` : "",
          updatedConfig
            ? ""
            : " however adding the migration key to their config failed"
        );
      })();
  }

  get console() {
    return this.client.getLogger(
      `UserSettings:${this.user instanceof FireUser ? this.user.id : this.user}`
    );
  }

  get id() {
    return this.user instanceof FireUser ? this.user.id : this.user;
  }

  private get data() {
    return (
      this.client.manager.state.userConfigs[this.id] ??
      (this.client.manager.state.userConfigs[this.id] = {})
    );
  }

  // will check if migration is needed for the current migration script
  // must be synchronous so it can be used in the constructor and the getter below
  shouldMigrate() {
    return this.has("reminders.timezone.iana");
  }

  // boolean to determine whether the migration has been run (based on the migrationId)
  // if a migration is needed (based on the return value of shouldMigrate)
  get unmigrated() {
    return (
      this.shouldMigrate() &&
      !this.get(`settings.migration.${this.migrationId}`, false)
    );
  }

  // unique identifier for the current migration script
  get migrationId() {
    return "February25-Reminders-Timezone-To-Generic";
  }

  // will be empty unless there's a migration to run
  async runMigration(): Promise<boolean> {
    const replaced = await this.set<string>(
      "timezone.iana",
      this.get("reminders.timezone.iana")
    );
    const deleted = await this.delete("reminders.timezone.iana");
    return replaced && deleted;
  }

  has(key: string) {
    return key in this.data;
  }

  get<T extends SettingsValueTypes>(option: string, defaultValue: T = null): T {
    return (this.data[option] ?? defaultValue) as T;
  }

  async set<T extends SettingsValueTypes>(key: string, value: T = null) {
    this.data[key] = value;
    await save(this.client, "userconfig", "uid", this.id, this.data);
    return true;
  }

  async delete(key: string) {
    if (!this.has(key)) return true;
    delete this.data[key];
    await save(this.client, "userconfig", "uid", this.id, this.data);
    return true;
  }

  static async retrieve(
    user: Snowflake | FireUser | FireMember,
    client: Fire
  ): Promise<boolean> {
    return true;
  }
}
