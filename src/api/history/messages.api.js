// api/agents/api.js
import { BaseApi } from "../api-factory";

/**
 * API class for agents-related operations
 */
class MessagesApiClass extends BaseApi {
  constructor() {
    super("/api/history/message");
  } 

  async getMessagesByChat({chatId, token, useServerBase = false}) {
    const endpoint = `${this.entity}/chat/${chatId}`;
    const requestOptions = useServerBase ? { baseUrl: false } : {};
    return this.request("GET", endpoint, {token, options: requestOptions})
  }

  async getMessageById({messageId, token, useServerBase = false}) {
    const endpoint = `${this.entity}/messageId/${messageId}`;
    const requestOptions = useServerBase ? { baseUrl: false } : {};
    return this.request("GET", endpoint, {token, options: requestOptions})
  }

  async deleteMessagesByChatIdAfterTimestamp({chatId, timestamp, token, useServerBase = false}) {
    const endpoint = `${this.entity}/delete/after`;
    const requestOptions = useServerBase ? { baseUrl: false } : {};
    return this.request("DELETE", endpoint, {token, data: {chatId, timestamp}, options: requestOptions})
  }

}

// Create and export a singleton instance of the API class
export const MessagesApi = new MessagesApiClass();


