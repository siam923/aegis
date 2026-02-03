// api/agents/api.js
import { BaseApi } from "../api-factory";

export const artifactKinds = ['text', 'code', 'image', 'social-media'];
export const PLATFORMS = ['twitter', 'facebook', 'linkedin', 'instagram', 'reddit', 'tiktok', 'youtube', 'x'];
/**
 * API class for agents-related operations
 */
class DocumentApiClass extends BaseApi {
  constructor() {
    super("/api/history/document");
  } 

  async updateById({token, id, data}) {
    const url = `${this.entity}/documentId/${id}`;
    return this.request("PATCH", url, {
      token,
      data,
    });
  }

}

// Create and export a singleton instance of the API class
export const DocumentApi = new DocumentApiClass();

