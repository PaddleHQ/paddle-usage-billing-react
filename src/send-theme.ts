import { MessageType, PROTOCOL_VERSION, type HostToEmbedMessage, type ThemePayload } from "@paddle/usage-billing-js";

/** Sends `theme` to a ready embed, so a theme change restyles it instead of remounting it. */
export function sendTheme(embed: { send: (message: HostToEmbedMessage) => void } | undefined, theme: ThemePayload | undefined) {
  if (embed && theme) embed.send({ type: MessageType.Theme, version: PROTOCOL_VERSION, payload: theme });
}
