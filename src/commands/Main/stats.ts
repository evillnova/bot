import { FireMessage } from "@fire/lib/extensions/message";
import { ClusterStats } from "@fire/lib/interfaces/stats";
import { humanFileSize } from "@fire/lib/util/clientutil";
import { Command } from "@fire/lib/util/command";
import { Language } from "@fire/lib/util/language";
import { PermissionFlagsBits } from "discord-api-types/v9";
import { Formatters, MessageEmbed, version as djsver } from "discord.js";
import { totalmem } from "os";

export default class Stats extends Command {
  constructor() {
    super("stats", {
      description: (language: Language) =>
        language.get("STATS_COMMAND_DESCRIPTION"),
      clientPermissions: [
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.EmbedLinks,
      ],
      restrictTo: "all",
      enableSlashCommand: true,
    });
  }

  async exec(message: FireMessage) {
    return await this.singularStats(message);
  }

  async singularStats(message: FireMessage) {
    const stats = await this.client.util.getClusterStats();
    const embed = new MessageEmbed()
      .setColor(message.member?.displayColor || "#FFFFFF")
      .setAuthor({
        name: this.client.user.username,
        iconURL: (message.guild?.members.me.avatar
          ? message.guild.members.me
          : this.client.user
        ).displayAvatarURL({
          size: 2048,
          format: "png",
        }),
      })
      .setTitle(
        message.language.get("STATS_TITLE", {
          name: stats.name,
          version: stats.version,
        })
      )
      .setTimestamp()
      .setFooter({
        text: message.language.get("STATS_FOOTER", {
          pid: process.pid,
          cluster: this.client.manager.id,
          shard: message.shard,
        }),
      })
      .addFields([
        {
          name: message.language.get("GUILDS"),
          value: `${stats.guilds.toLocaleString(message.language.id)}`,
          inline: true,
        },
        {
          name: message.language.get("USERS"),
          value: `${stats.users.toLocaleString(message.language.id)}`,
          inline: true,
        },
        {
          name: message.language.get("STATS_MEMORY_USAGE"),
          value: `${humanFileSize(
            process.memoryUsage().heapUsed
          )}/${humanFileSize(totalmem())}`,
          inline: true,
        },
        {
          name: message.language.get("STATS_DJS_VER"),
          value: djsver,
          inline: true,
        },
        {
          name: message.language.get("STATS_NODE_VER"),
          value: process.version.slice(1),
          inline: true,
        },
        {
          name: message.language.get("STATS_UPTIME"),
          value: Formatters.time(new Date(this.client.launchTime), "R"),
          inline: true,
        },
        {
          name: message.language.get("STATS_COMMANDS"),
          value: stats.commands.toLocaleString(message.language.id),
          inline: true,
        },
      ]);
    return await message.channel.send({ embeds: [embed] });
  }
}
