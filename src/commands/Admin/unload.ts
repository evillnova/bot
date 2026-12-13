import { ApplicationCommandMessage } from "@fire/lib/extensions/appcommandmessage";
import { FireMessage } from "@fire/lib/extensions/message";
import { Command } from "@fire/lib/util/command";
import { Language } from "@fire/lib/util/language";
import { Listener } from "@fire/lib/util/listener";
import { Module } from "@fire/lib/util/module";
import { Argument } from "discord-akairo";
import { PermissionFlagsBits } from "discord-api-types/v9";
import {
  ApplicationCommandOptionChoiceData,
  CacheType,
  CommandInteractionOption,
} from "discord.js";

export default class AdminUnload extends Command {
  constructor() {
    super("admin-unload", {
      description: (language: Language) =>
        language.get("ADMIN_UNLOAD_COMMAND_DESCRIPTION"),
      clientPermissions: [PermissionFlagsBits.AddReactions],
      args: [
        {
          id: "module",
          type: Argument.union("command", "language", "listener", "module"),
          description: (language: Language) =>
            language.get("ADMIN_UNLOAD_ARGUMENT_MODULE_DESCRIPTION"),
          readableType: "command|language|listener|module",
          autocomplete: true,
          required: true,
          default: null,
        },
      ],
      restrictTo: "all",
      ownerOnly: true,
      slashOnly: true,
      parent: "admin",
    });
  }

  async autocomplete(
    interaction: ApplicationCommandMessage,
    focused: CommandInteractionOption<CacheType>
  ): Promise<string[] | ApplicationCommandOptionChoiceData[]> {
    if (!interaction.author.isSuperuser())
      return [
        {
          name: "you can't use this command, go away",
          value: "fuck off",
        },
      ];
    if (!focused.value)
      return [
        {
          name: "RELOAD ALL (avoid unless absolutely necessary)",
          value: "*",
        },
      ];
    const modules = [
      this.client.commandHandler.modules,
      this.client.languages.modules,
      this.client.listenerHandler.modules,
      this.client.modules.modules,
    ].flatMap((m) => m.map((o) => o));
    return modules
      .filter((module) =>
        module.id.toLowerCase().includes(focused.value.toString().toLowerCase())
      )
      .map((module) => ({
        name: `${module.handler.constructor.name.replace("Handler", "")} - ${
          module.id
        }`,
        value: module.id,
      }));
  }

  async exec(
    message: FireMessage,
    args: {
      module?: Command | Language | Listener | Module;
    }
  ) {
    if (!args.module) return;
    try {
      args.module.remove();
        return await message.success("SLASH_COMMAND_HANDLE_SUCCESS");
    } catch {
      return await message.error("ERROR_CONTACT_SUPPORT");
    }
  }
}
