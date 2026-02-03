/**
 * Files Storage API
 *
 * Handles file upload operations to the backend storage service.
 * Supports direct file uploads and base64 image conversion for chat screenshots.
 *
 * @module api/storage/files-api
 */
import { BaseApi } from "../api-factory";
import { handleApiRequest } from "../api-handler";

/**
 * Files API client for storage operations
 *
 * Provides methods to upload files to S3 via the backend API.
 * Used primarily for chat message attachments and browser screenshots.
 */
class FilesApiClass extends BaseApi {
  constructor() {
    super("", { basePath: "/api/storage/files" });
  }

  /**
   * Upload a file directly to S3
   *
   * @param {Object} params - Upload parameters
   * @param {string} params.fileName - Name for the uploaded file
   * @param {File|Blob} params.file - File object to upload
   * @param {string} params.token - Authentication token
   * @returns {Promise<Object>} Upload response with file metadata
   */
  async uploadFileS3({ fileName, file, token }) {
    const formData = new FormData();
    formData.append("fileName", fileName);
    formData.append("file", file);

    return handleApiRequest("POST", "/api/storage/files/upload-s3", {
      token,
      body: formData,
    });
  }

  /**
   * Upload a base64-encoded image to S3
   *
   * Converts base64 data to a Blob and uploads to S3.
   * Used for browser screenshots in chat messages.
   *
   * @param {Object} params - Upload parameters
   * @param {string} params.base64Data - Base64 image data (with or without data: prefix)
   * @param {string} params.chatId - Chat ID to associate the file with
   * @param {string} params.token - Authentication token
   * @param {string} [params.parentType='message'] - Parent entity type for cleanup tracking
   * @returns {Promise<string|null>} S3 URL of uploaded file, or null on failure
   *
   * @example
   * const url = await FilesApi.uploadBase64Image({
   *   base64Data: 'data:image/png;base64,iVBORw0...',
   *   chatId: 'chat-123',
   *   token: 'auth-token',
   * });
   */
  async uploadBase64Image({
    base64Data,
    chatId,
    token,
    parentType = "message",
  }) {
    if (!token) return null;

    try {
      // Extract raw base64 content (remove data URL prefix if present)
      const base64Content = base64Data.includes(",")
        ? base64Data.split(",")[1]
        : base64Data;

      // Convert base64 to Blob
      const binaryString = atob(base64Content);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: "image/png" });

      // Build form data
      const formData = new FormData();
      formData.append("file", blob, `screenshot-${Date.now()}.png`);
      formData.append("chatId", chatId);
      formData.append("parentType", parentType);

      const response = await handleApiRequest("POST", "/api/files/upload", {
        token,
        body: formData,
      });

      // Backend returns fileUrl in the data object
      return response?.data?.fileUrl ?? null;
    } catch (error) {
      console.error("[FilesApi] Upload failed:", error);
      return null;
    }
  }
}

/** Singleton instance of FilesApi */
export const FilesApi = new FilesApiClass();
