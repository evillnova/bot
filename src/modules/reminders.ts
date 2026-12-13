// Sends due reminders from the database (the hosted backend used to do this).
import { FireUser } from "@fire/lib/extensions/user";
import { constants } from "@fire/lib/util/constants";
import { Module } from "@fire/lib/util/module";
import { Snowflake } from "discord-api-types/globals";
import {
  Formatters,
  MessageActionRow,
  MessageButton,
  MessageEmbed,
  SnowflakeUtil,
} from "discord.js";

const { regexes } = constants;
const PLACEHOLDER_ID = "0".repeat(15);
const SET_AT_QUERY = "?setAt=";
const MAX_ATTEMPTS = 5;

type Row = { uid: Snowflake; forwhen: Date; reminder: string; link: string };

export default class Reminders extends Module {
  private task: NodeJS.Timeout;
  private running = false;
  private attempts: Map<string, number> = new Map();

  constructor() {
    super("reminders");
  }

  async init() {
    await this.client.waitUntilReady();
    if (this.task) clearInterval(this.task);
    this.task = setInterval(() => this.sendDue(), 15_000);
    await this.sendDue();
  }

  async unload() {
    if (this.task) clearInterval(this.task);
  }

  async sendDue() {
    if (this.running || !this.client.db || this.client.db.closed) return;
    this.running = true;
    try {
      const rows: Row[] = [];
      const result = await this.client.db.query<Row>(
        "SELECT uid, forwhen, reminder, link FROM remind WHERE forwhen <= $1 ORDER BY forwhen LIMIT 25;",
        [new Date()]
      );
      for await (const row of result) rows.push(row);
      for (const row of rows) await this.send(row);
    } catch (e) {
      this.console.error(`Failed to send reminders\n${e.stack}`);
    } finally {
      this.running = false;
    }
  }

  private async discard(row: Row) {
    await this.client.db.query(
      "DELETE FROM remind WHERE uid=$1 AND date_trunc('milliseconds', forwhen)=$2;",
      [row.uid, row.forwhen]
    );
    this.attempts.delete(`${row.uid}:${+row.forwhen}`);
  }

  private async send(row: Row) {
    const user = (await this.client.users
      .fetch(row.uid, { cache: false })
      .catch(() => {})) as FireUser;
    if (!user) return this.fail(row, "unknown user");

    let link = row.link ?? "";
    const snowflake = regexes.discord.message.exec(link)?.groups
      ?.message_id as Snowflake;
    let setAt = snowflake
      ? SnowflakeUtil.deconstruct(snowflake).date
      : undefined;
    if (link.includes(SET_AT_QUERY)) {
      const [url, time] = link.split(SET_AT_QUERY);
      setAt = new Date(parseInt(time));
      link = url;
    }
    if (link.includes(PLACEHOLDER_ID)) link = "";

    const buttons = [
      new MessageButton()
        .setCustomId("!complete_reminder")
        .setStyle("SUCCESS")
        .setLabel(user.language.get("REMINDER_COMPLETE_BUTTON")),
      new MessageButton()
        .setCustomId(`!snooze:${user.id}:${+row.forwhen}`)
        .setStyle("SECONDARY")
        .setLabel(user.language.get("REMINDER_SNOOZE_BUTTON")),
    ];
    if (link)
      buttons.push(
        new MessageButton()
          .setStyle("LINK")
          .setURL(link)
          .setLabel(user.language.get("REMINDER_LINK_BUTTON"))
      );
    const components = [new MessageActionRow().addComponents(buttons)];

    const time = setAt ? Formatters.time(setAt, "R") : undefined;
    const text = row.reminder ?? "";
    const header = user.language.get(
      setAt
        ? "REMINDER_MESSAGE_BODY_WITH_TIME_NO_TEXT"
        : "REMINDER_MESSAGE_BODY_NO_TIME_OR_TEXT",
      { time }
    );
    // long reminders go in an embed
    const needsEmbed = text.length >= 2000 - header.length - 2;
    const content = needsEmbed
      ? header
      : user.language.get(
          setAt
            ? "REMINDER_MESSAGE_BODY_WITH_TIME_AND_TEXT"
            : "REMINDER_MESSAGE_BODY_NO_TIME_WITH_TEXT",
          { time, text }
        );

    try {
      await user.send({
        content,
        embeds: needsEmbed
          ? [new MessageEmbed().setDescription(text).setColor("#2ECC71")]
          : [],
        components,
      });
      await this.discard(row);
    } catch (e) {
      // closed DMs or no shared server: retrying won't help
      if (e.code == 50007 || e.code == 50278) await this.discard(row);
      else await this.fail(row, e.message);
    }
  }

  private async fail(row: Row, reason: string) {
    const key = `${row.uid}:${+row.forwhen}`;
    const attempts = (this.attempts.get(key) ?? 0) + 1;
    this.attempts.set(key, attempts);
    this.console.error(
      `Failed to send reminder to ${row.uid} (attempt ${attempts}): ${reason}`
    );
    if (attempts >= MAX_ATTEMPTS) await this.discard(row);
  }
}
