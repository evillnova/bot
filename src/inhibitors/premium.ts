import { FireMessage } from "@fire/lib/extensions/message";
import { Command } from "@fire/lib/util/command";
import { Inhibitor } from "@fire/lib/util/inhibitor";
import { Collection } from "discord.js";

export default class Premium extends Inhibitor {
  constructor() {
    super("premium", {
      reason: "premium",
      type: "post",
      priority: 5,
    });
  }

  async exec(message: FireMessage, command: Command) {
    if (command?.premium) return message.guild ? !message.premium : true;
    return false;
  }

  async init() {
    // everything is unlocked on a self-hosted instance (set PREMIUM=false in .env to turn that off)
    this.client.util.premium = new Collection();
    this.client.util.loadedData.premium = true;
  }
}
