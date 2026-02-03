import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { formatISO } from "date-fns";
import type {
  AssistantModelMessage,
  ToolModelMessage,
  UIMessage,
  UIMessagePart,
} from "ai";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getLocalStorage(key: string) {
  if (typeof window !== "undefined") {
    return JSON.parse(localStorage.getItem(key) || "[]");
  }
  return [];
}

export function generateUUID(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

type ResponseMessageWithoutId = ToolModelMessage | AssistantModelMessage;
type ResponseMessage = ResponseMessageWithoutId & { id: string };

export function getMostRecentUserMessage(messages: UIMessage[]) {
  const userMessages = messages.filter((message) => message.role === "user");
  return userMessages.at(-1);
}

export function getTrailingMessageId({
  messages,
}: {
  messages: ResponseMessage[];
}): string | null {
  const trailingMessage = messages.at(-1);

  if (!trailingMessage) {
    return null;
  }

  return trailingMessage.id;
}

export function sanitizeText(text: string) {
  return text.replace("<has_function_call>", "");
}

// export function convertToUIMessages(messages: DBMessage[]): ChatMessage[] {
//   return messages.map((message) => ({
//     id: message.id,
//     role: message.role as "user" | "assistant" | "system",
//     parts: message.parts as UIMessagePart<CustomUIDataTypes, ChatTools>[],
//     metadata: {
//       createdAt: formatISO(message.createdAt),
//     },
//   }));
// }

// export function getTextFromMessage(message: ChatMessage | UIMessage): string {
//   return message.parts
//     .filter((part) => part.type === "text")
//     .map((part) => (part as { type: "text"; text: string }).text)
//     .join("");
// }
