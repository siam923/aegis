// api/history/history.api.js
import { BaseApi } from "../api-factory";

/**
 * Chat history API - extends BaseApi for standard CRUD
 * Backend routes: /api/history/chat
 */
class HistoryApiClass extends BaseApi {
  constructor() {
    // entity = "chat", basePath = "/api/history" → baseUrl = "/api/history/chat"
    super("chat", { basePath: "/api/history" });
  }

  /**
   * GET /api/history/chat - Get all chats (uses BaseApi.getAll)
   */
  async getChats({ token, search, limit = 20, page = 1, sort = "-createdAt" }) {
    const params = { limit, page, sort };
    if (search) params.search = search;

    return this.getAll({ token, params });
  }

  /**
   * DELETE /api/history/chat/:id - Delete chat (uses BaseApi.delete)
   */
  async deleteChat({ id, token }) {
    return this.delete({ id, token });
  }

  /**
   * PATCH /api/history/chat/:id/rename - Rename chat (custom endpoint)
   */
  async renameChat({ id, title, token }) {
    return this.request("PATCH", `${this.baseUrl}/${id}/rename`, {
      token,
      data: { title },
    });
  }
}

export const HistoryApi = new HistoryApiClass();

