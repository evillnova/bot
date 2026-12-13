import Sentry from "@sentry/node";
import { Collection, version as djsver } from "discord.js";
import { Fire } from "./Fire";
import { ManagerState } from "./interfaces/state";
import { Command } from "./util/command";
import { FireConsole } from "./util/console";
import { constants } from "./util/constants";
import { getCommitHash } from "./util/gitUtils";
import { Module } from "./util/module";

export class Manager {
  private loggers: Collection<string, FireConsole> = new Collection();
  console: FireConsole = new FireConsole();

  // settings are loaded from the database into these at startup
  state: ManagerState = {
    guildConfigs: {},
    userConfigs: {},
    modVersions: {},
    appEmojis: [],
  };
  killing: boolean = false;
  sentry: typeof Sentry;
  version: string;
  commit: string;
  client: Fire;

  // this build runs as a single process with a single shard
  id: number = 0;

  constructor(version: string, sentry?: typeof Sentry) {
    this.version = version;
    this.sentry = sentry;
    this.commit = getCommitHash();
    this.client = new Fire(this, sentry);
  }

  get ua() {
    return `Fire Discord Bot (self-hosted)/${this.version} Node.JS/${process.version}`;
  }

  get djsua() {
    return `DiscordBot (https://discord.js.org, ${djsver}) Fire/${this.version} Node.JS/${process.version}`;
  }

  get isDist() {
    return __dirname.includes("/dist/") || __dirname.includes("\\dist\\");
  }

  getLogger(tag: string) {
    if (!this.loggers.has(tag)) this.loggers.set(tag, new FireConsole(tag));
    return this.loggers.get(tag);
  }

  init() {
    this.client.options.shardCount = 1;
    this.client.options.presence.shardId = this.client.options.shards = [
      this.id,
    ];
    return this.client.login();
  }

  async kill(event: string) {
    if (this.killing) return;
    this.killing = true;
    this.getLogger("Manager").warn(`Destroying client (${event})`);
    this.client?.user?.setStatus(
      "invisible",
      this.client.options.shards as number[]
    );
    await Promise.all([
      ...this.client.commandHandler.modules.map((command: Command) =>
        command.unload()
      ),
      ...this.client.modules.modules.map((module: Module) => module.unload()),
    ]);
    this.client?.destroy();
    process.exit();
  }
}
