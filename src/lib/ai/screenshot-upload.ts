/**
 * Screenshot Upload Utilities
 *
 * Handles uploading MCP browser screenshots to S3 storage.
 * Provides tool wrapper to intercept and transform screenshot results.
 *
 * @module lib/ai/screenshot-upload
 */

import { FilesApi } from "@/api/storage/files-api";

/** Options for screenshot upload operations */
export interface ScreenshotUploadOptions {
  /** User's authentication token */
  accessToken?: string;
  /** Chat ID for file association */
  chatId?: string;
}

/**
 * Upload screenshot from MCP tool result to S3
 *
 * Extracts base64 image data from MCP content format and uploads to S3.
 * Returns the S3 URL for storage-efficient message persistence.
 *
 * @param result - MCP tool result with content array
 * @param options - Upload options with auth token and chat ID
 * @returns S3 URL or null if upload fails
 *
 * @example
 * ```ts
 * const url = await uploadScreenshotToS3(mcpResult, {
 *   accessToken: session.accessToken,
 *   chatId: "chat-123",
 * });
 * ```
 */
export async function uploadScreenshotToS3(
  result: unknown,
  options: ScreenshotUploadOptions
): Promise<string | null> {
  if (!options.accessToken || !options.chatId) return null;

  // MCP format: { content: [{ type: "image", data: "base64...", mimeType: "..." }] }
  if (!result || typeof result !== "object" || !("content" in result)) {
    return null;
  }

  const content = (result as { content: unknown[] }).content;
  if (!Array.isArray(content)) return null;

  for (const item of content) {
    if (
      item &&
      typeof item === "object" &&
      "type" in item &&
      (item as { type: string }).type === "image" &&
      "data" in item
    ) {
      const data = (item as { data: string }).data;
      const base64Data = data.startsWith("data:")
        ? data
        : `data:image/png;base64,${data}`;

      try {
        return await FilesApi.uploadBase64Image({
          base64Data,
          chatId: options.chatId,
          token: options.accessToken,
          parentType: "message",
        });
      } catch {
        return null;
      }
    }
  }

  return null;
}

/** MCP tool result with URL instead of base64 */
interface UrlBasedResult {
  content: Array<{ type: "image-url"; url: string }>;
  isError: boolean;
}

/**
 * Wrap browser_screenshot tool to upload images to S3
 *
 * Intercepts screenshot results, uploads to S3, and returns URL-based
 * result instead of base64. This reduces message size and enables
 * efficient storage.
 *
 * @param tools - Browser tools object from MCP client
 * @param options - Upload options with auth token and chat ID
 *
 * @example
 * ```ts
 * const browserTools = await getBrowserToolsTyped("custom");
 * wrapScreenshotTool(browserTools, {
 *   accessToken: session.accessToken,
 *   chatId: "chat-123",
 * });
 * ```
 */
export function wrapScreenshotTool(
  tools: Record<string, any>,
  options: ScreenshotUploadOptions
): void {
  if (!tools.browser_screenshot?.execute) return;

  const originalExecute = tools.browser_screenshot.execute;

  tools.browser_screenshot.execute = async (
    args: unknown,
    execOptions: unknown
  ): Promise<UrlBasedResult | unknown> => {
    const result = await originalExecute(args, execOptions);
    const url = await uploadScreenshotToS3(result, options);

    if (url) {
      return {
        content: [{ type: "image-url", url }],
        isError: false,
      };
    }

    return result;
  };
}
