import { ApplicationCommandMessage } from "@fire/lib/extensions/appcommandmessage";
import { ContextCommandMessage } from "@fire/lib/extensions/contextcommandmessage";
import { FireMember } from "@fire/lib/extensions/guildmember";
import { FireMessage } from "@fire/lib/extensions/message";
import { MessageContextMenuInteraction } from "@fire/lib/extensions/messagecontextmenuinteraction";
import { FireUser } from "@fire/lib/extensions/user";
import {
  MessageLinkMatch,
  PartialQuoteDestination,
} from "@fire/lib/interfaces/messages";
import { Command } from "@fire/lib/util/command";
import { GuildTextChannel } from "@fire/lib/util/constants";
import { messageConverter } from "@fire/lib/util/converters";
import { Language } from "@fire/lib/util/language";
import { Constants as AkairoConstants } from "discord-akairo";
import { Snowflake } from "discord-api-types/globals";
import { PermissionFlagsBits } from "discord-api-types/v9";
import {
  Collection,
  Constants,
  GuildChannelResolvable,
  GuildTextBasedChannel,
  MessageActionRow,
  MessageButton,
  ThreadChannel,
  WebhookClient,
} from "discord.js";

const { CommandHandlerEvents } = AkairoConstants;

type CrossClusterQuoteContext = {
  id: Snowflake;
  author: {
    id: Snowflake;
    toString(): string;
  };
  guildId?: Snowflake;
  shard: number;
  source: string;
};

export default class Quote extends Command {
  savedQuotes: Collection<string, FireMessage>;

  constructor() {
    super("quote", {
      description: (language: Language) =>
        language.get("QUOTE_COMMAND_DESCRIPTION"),
      args: [
        {
          id: "quote",
          type: "message",
          required: true,
          default: null,
        },
        {
          id: "debug",
          match: "flag",
          flag: "--debug",
          default: false,
        },
      ],
      context: ["save to quote"],
      restrictTo: "all", // required for context cmd
      ephemeral: true, // context only
      slashOnly: true,
      hidden: true,
    });

    this.savedQuotes = new Collection();
    setInterval(() => {
      this.savedQuotes.sweep(
        (quote) => quote.quoteSavedAt < +new Date() - 60000
      );
    }, 30000);
  }

  async handleLocalQuote(
    message: FireMessage,
    match: MessageLinkMatch,
    debug = false
  ) {
    const convertedMessage = await messageConverter(
      message,
      null,
      !debug,
      match
    ).catch(() => {});
    if (!convertedMessage) return;
    else if (
      convertedMessage.reference?.type ==
        Constants.MessageReferenceType.FORWARD &&
      convertedMessage.reference?.guildId
    ) {
      const { reference } = convertedMessage;
      const channel = await this.client.channels
        .fetch(reference.channelId, {
          allowUnknownGuild: true,
        })
        .catch(() => {});
      if (!channel) {
        // we likely don't have access to it, so we'll quote the converted message
        // and we'll just use the snapshot as our content
        await this.quoteWithCommandEvents(
          message,
          convertedMessage,
          message.channel as GuildTextBasedChannel,
          message.member ?? message.author,
          undefined,
          debug ? [] : undefined
        );
      } else if ("messages" in channel) {
        const referencedMessage = (await channel.messages
          .fetch(reference.messageId)
          .catch(() => {})) as FireMessage;
        if (!referencedMessage)
          await this.quoteWithCommandEvents(
            message,
            convertedMessage,
            message.channel as GuildTextBasedChannel,
            message.member ?? message.author,
            undefined,
            debug ? [] : undefined
          );
        else
          await this.quoteWithCommandEvents(
            message,
            referencedMessage,
            message.channel as GuildTextBasedChannel,
            message.member ?? message.author,
            undefined,
            debug ? [] : undefined
          );
      }
    } else if (
      convertedMessage.reference?.type != Constants.MessageReferenceType.FORWARD
    ) {
      await this.quoteWithCommandEvents(
        message,
        convertedMessage,
        message.channel as GuildTextBasedChannel,
        message.member ?? message.author,
        undefined,
        debug ? [] : undefined
      );
      if (match.iteratedMessages?.length)
        for (const iterated of match.iteratedMessages) {
          await this.quoteWithCommandEvents(
            message,
            iterated,
            message.channel as GuildTextBasedChannel,
            message.member ?? message.author,
            undefined,
            debug ? [] : undefined
          );
        }
    }
  }

  async quoteWithCommandEvents(
    context: FireMessage | CrossClusterQuoteContext,
    message: FireMessage,
    destination: GuildTextBasedChannel | PartialQuoteDestination,
    quoter: FireMember | FireUser,
    webhook?: WebhookClient,
    debug?: string[]
  ) {
    const args = {
      message: `${message.isSavedToQuote ? message.savedQuoteData.guildId : (message.guildId ?? "@me")}/${message.channelId}/${message.id}`,
    };
    this.client.commandHandler.emit(
      CommandHandlerEvents.COMMAND_STARTED,
      context,
      this,
      args
    );
    await message
      .quote(destination, quoter, webhook, debug)
      .then((returnVal: unknown) => {
        this.client.commandHandler.emit(
          CommandHandlerEvents.COMMAND_FINISHED,
          context,
          this,
          args,
          returnVal
        );
      })
      .catch((error: Error) =>
        this.client.commandHandler.emit(
          "commandError",
          context,
          this,
          args,
          error
        )
      );
  }

  // Slash & Context commands will always try Command#run first
  // so we can use that to have a separate context handler as quote is not a slash command
  async run(
    command: ContextCommandMessage | FireMessage | ApplicationCommandMessage
  ) {
    if (!(command instanceof ContextCommandMessage))
      if (
        command instanceof FireMessage ||
        command instanceof ApplicationCommandMessage
      )
        return await command.error("COMMAND_ERROR_INVALID_CONTEXT");
      else return;
    command.flags = 64;

    if (
      command.guild &&
      command.channel.real &&
      command.guild.members.me
        .permissionsIn(command.channel.real as GuildChannelResolvable)
        .has(PermissionFlagsBits.ViewChannel)
    )
      return await command.error("QUOTE_SAVE_NOT_NEEDED");

    const interaction = command.contextCommand as MessageContextMenuInteraction,
      messageToSave = command.getMessage() as FireMessage;

    // Currently, we need either content, embeds or attachments for a message to be quoted
    if (
      !messageToSave.content &&
      !messageToSave.embeds.length &&
      !messageToSave.attachments.size &&
      !messageToSave.components.length &&
      !messageToSave.messageSnapshots.some(
        (snapshot) =>
          !!(
            snapshot.content ||
            snapshot.embeds.length ||
            snapshot.attachments.size ||
            snapshot.components.length
          )
      )
    )
      return await command.error("QUOTE_NO_CONTENT_TO_SAVE");

    const currenlySaved = this.savedQuotes.filter(
      (q) => q.savedToQuoteBy == command.author.id
    );
    if (currenlySaved.size > 5 && !command.author.premium) {
      const sortedByDate = currenlySaved
        .sort((a, b) => a.quoteSavedAt - b.quoteSavedAt)
        .map((q) => q.id);
      this.savedQuotes.sweep(
        (q) =>
          sortedByDate.indexOf(q.id) < sortedByDate.length - 5 &&
          q.savedToQuoteBy == command.author.id
      );
    } else if (currenlySaved.size > 10 && !command.author.isSuperuser()) {
      const sortedByDate = currenlySaved
        .sort((a, b) => a.quoteSavedAt - b.quoteSavedAt)
        .map((q) => q.id);
      this.savedQuotes.sweep(
        (q) =>
          sortedByDate.indexOf(q.id) < sortedByDate.length - 10 &&
          q.savedToQuoteBy == command.author.id
      );
    }

    const rawChannel = interaction.rawChannel;
    const channelType = Constants.ChannelTypes[rawChannel.type];

    messageToSave.isSavedToQuote = true; // used to identify a saved message
    messageToSave.savedToQuoteBy = command.author.id; // used to identify who saved the message
    messageToSave.quoteSavedAt = +new Date();
    messageToSave.savedQuoteData = {
      nsfw: "nsfw" in rawChannel ? rawChannel.nsfw : false,
      name: "name" in rawChannel ? rawChannel.name : "Unknown",
      guildId: command.guildId,
    };

    this.savedQuotes.set(
      `${
        channelType == "DM" || channelType == "GROUP_DM"
          ? "@me"
          : command.guildId
      }/${messageToSave.channelId}/${messageToSave.id}`,
      messageToSave
    );

    return await command.success("QUOTE_SAVED_SUCCESS", {
      components: [
        new MessageActionRow().addComponents(
          new MessageButton()
            .setStyle("LINK")
            .setLabel(command.language.get("QUOTE_SAVE_BUTTON_LABEL"))
            .setURL(
              `https://discord.com/channels/${
                channelType == "DM" || channelType == "GROUP_DM"
                  ? "@me"
                  : command.guildId
              }/${messageToSave.channelId}/${messageToSave.id}`
            )
        ),
      ],
    });
  }
}
