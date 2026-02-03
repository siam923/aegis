/**
 * Conversation management helper for chat sessions
 * Handles chat creation, message retrieval, and persistence via backend API
 */

// import { anthropic } from "@ai-sdk/anthropic";
import { google } from "@ai-sdk/google";
import { generateText } from "ai";
// import { DEFAULT_TITLE_MODEL } from "@/lib/ai/models";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

interface ChatSession {
  id: string;
  title: string;
  userId?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface MessagePart {
  type: string;
  text?: string;
  [key: string]: unknown;
}

interface Message {
  id: string;
  role: "user" | "assistant" | "system";
  content?: string;
  parts?: MessagePart[];
  chatId?: string;
  createdAt?: Date | string;
}

interface PrepareConversationOptions {
  chatId: string;
  accessToken?: string;
  userMessage?: Message;
}

interface PrepareConversationResult {
  chat: ChatSession | null;
  previousMessages: Message[];
  isNewChat: boolean;
}

/**
 * Extract text content from message parts
 */
function getTextFromParts(parts?: MessagePart[]): string {
  if (!parts) return "";
  return parts
    .filter((p) => p.type === "text" && p.text)
    .map((p) => p.text)
    .join(" ");
}

/**
 * Generate a chat title using Haiku model
 * Exported so it can be called in parallel from the route
 */
export async function generateTitleFromMessage(message?: Message): Promise<string> {
  if (!message) return "New Chat";

  const text =
    typeof message.content === "string"
      ? message.content
      : getTextFromParts(message.parts);

  if (!text) return "New Chat";

  try {
    const { text: title } = await generateText({
      model: google("gemini-2.5-flash"),
      system: `You will generate a short title based on the first message a user begins a conversation with.
- Ensure it is not more than 80 characters long
- The title should be a summary of the user's message
- Do not use quotes or colons
- Return only the title text, nothing else`,
      prompt: text,
      temperature: 0.7,
      maxOutputTokens: 50,
    });

    return title.trim() || "New Chat";
  } catch (error) {
    console.error("[Conversation] Error generating title:", error);
    // Fallback to simple truncation
    const maxLen = 50;
    const cleaned = text.trim().replace(/\n/g, " ");
    return cleaned.length > maxLen
      ? cleaned.substring(0, maxLen) + "..."
      : cleaned;
  }
}

/**
 * Prepare a conversation session
 * - Gets or creates the chat
 * - Retrieves previous messages
 * - Returns everything needed for the AI call
 */
export async function prepareConversation(
  options: PrepareConversationOptions
): Promise<PrepareConversationResult> {
  const { chatId, accessToken, userMessage } = options;

  if (!chatId || !accessToken) {
    return {
      chat: null,
      previousMessages: [],
      isNewChat: true,
    };
  }

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${accessToken}`,
  };

  try {
    // Try to get existing chat and messages
    const messagesRes = await fetch(
      `${API_URL}/api/history/message/chat/${chatId}`,
      { headers, cache: "no-store" }
    );

    if (messagesRes.ok) {
      const data = await messagesRes.json();
      const chat = data.chat as ChatSession | null;
      const messages = (data.messages || []) as Message[];

      // Chat exists, return previous messages
      if (chat && chat.id) {
        return {
          chat,
          previousMessages: messages,
          isNewChat: false,
        };
      }
    }

    // Chat doesn't exist - create it with placeholder title
    // Title will be generated in parallel by the route and updated later
    const createRes = await fetch(`${API_URL}/api/history/chat`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        id: chatId,
        title: "New Chat",
      }),
    });

    let chat: ChatSession | null = null;
    if (createRes.ok) {
      const createData = await createRes.json();
      chat = createData.data as ChatSession;
    }

    return {
      chat,
      previousMessages: [],
      isNewChat: true,
    };
  } catch (error) {
    console.error("[Conversation] Error preparing conversation:", error);
    return {
      chat: null,
      previousMessages: [],
      isNewChat: true,
    };
  }
}

/**
 * Save a user message to the conversation
 */
export async function saveUserMessage(options: {
  chatId: string;
  message: Message;
  accessToken: string;
}): Promise<void> {
  const { chatId, message, accessToken } = options;

  try {
    await fetch(`${API_URL}/api/history/message`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        messages: [
          {
            id: message.id || crypto.randomUUID(),
            role: message.role,
            content:
              typeof message.content === "string"
                ? message.content
                : getTextFromParts(message.parts),
            parts: message.parts,
            chatId,
            createdAt: message.createdAt || new Date(),
          },
        ],
      }),
    });
  } catch (error) {
    console.error("[Conversation] Error saving user message:", error);
  }
}

/**
 * Update a chat's title
 */
export async function updateChatTitle(options: {
  chatId: string;
  title: string;
  accessToken: string;
}): Promise<void> {
  const { chatId, title, accessToken } = options;

  try {
    await fetch(`${API_URL}/api/history/chat/${chatId}/rename`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ title }),
    });
  } catch (error) {
    console.error("[Conversation] Error updating chat title:", error);
  }
}

/**
 * Save an assistant response to the conversation
 * Uses upsert to handle AI SDK v6 tool completion flow:
 * - First call: inserts the message
 * - Subsequent calls (with tool outputs): updates the same message
 */
export async function saveAssistantResponse(options: {
  chatId: string;
  messageId?: string; // Use SDK-provided ID for consistency
  text?: string;
  parts: MessagePart[];
  accessToken: string;
}): Promise<void> {
  const { chatId, messageId, text, parts, accessToken } = options;

  try {
    await fetch(`${API_URL}/api/history/message`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        upsert: true, // Insert or update existing message by ID
        messages: [
          {
            id: messageId || crypto.randomUUID(),
            role: "assistant",
            content: text || "",
            parts,
            chatId,
            createdAt: new Date(),
          },
        ],
      }),
    });
  } catch (error) {
    console.error("[Conversation] Error saving assistant response:", error);
  }
}

/**
 * Update an existing message's parts (for tool output updates)
 * Used when client provides tool outputs via addToolOutput
 */
export async function updateMessageParts(options: {
  messageId: string;
  parts: MessagePart[];
  accessToken: string;
}): Promise<void> {
  const { messageId, parts, accessToken } = options;

  try {
    await fetch(`${API_URL}/api/history/message/${messageId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ parts }),
    });
  } catch (error) {
    console.error("[Conversation] Error updating message parts:", error);
  }
}
