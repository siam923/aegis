/**
 * Browser Tools - Type Definitions
 */

/** Browser provider types supported by the MCP server */
export type BrowserProvider = "custom" | "playwright" | "default";

/** Options for browser tool initialization */
export interface BrowserToolOptions {
  accessToken?: string;
  chatId?: string;
}

/** Navigate result */
export interface NavigateResult {
  url: string;
  title: string;
}

/** Snapshot element */
export interface SnapshotElement {
  ref: string;
  role: string;
  text: string;
  type?: string;
  name?: string;
  value?: string;
  checked?: boolean;
}

/** Snapshot result */
export interface SnapshotResult {
  title: string;
  url: string;
  elements: SnapshotElement[];
}

/** Click result */
export interface ClickResult {
  clicked: string;
  text: string;
}

/** Type result */
export interface TypeResult {
  filled: string;
  text: string;
}

/** Scroll result */
export interface ScrollResult {
  direction: string;
  pixels: number;
  scrollX?: number;
  scrollY?: number;
}

/** Press key result */
export interface PressKeyResult {
  key: string;
}

/** Close result */
export interface CloseResult {
  closed: boolean;
}

/** AI SDK v6 ToolResultOutput for multi-modal content */
export type ToolResultOutput =
  | { type: "text"; value: string }
  | { type: "json"; value: unknown }
  | {
      type: "content";
      value: Array<
        | { type: "text"; text: string }
        | { type: "image-data"; data: string; mediaType: string }
        | { type: "image-url"; url: string }
        | { type: "file-data"; data: string; mediaType: string; filename?: string }
        | { type: "file-url"; url: string }
      >;
    };
