/**
 * File System Utilities
 * ======================
 * Common utilities for file and directory management.
 * Used across video-processor, HLS processor, and other modules.
 */

import fs from 'fs';
import fsPromises from 'fs/promises';
import path from 'path';

/**
 * Remove a file if it exists
 * @param {string} filePath - Path to the file
 * @returns {boolean} True if file was removed, false if it didn't exist
 */
export function removeFile(filePath) {
  if (fs.existsSync(filePath)) {
    fs.rmSync(filePath, { force: true });
    console.log(`[FS] Removed file: ${filePath}`);
    return true;
  }
  return false;
}

/**
 * Remove a file if it exists (async)
 * @param {string} filePath - Path to the file
 * @returns {Promise<boolean>} True if file was removed, false if it didn't exist
 */
export async function removeFileAsync(filePath) {
  try {
    await fsPromises.access(filePath);
    await fsPromises.rm(filePath, { force: true });
    console.log(`[FS] Removed file: ${filePath}`);
    return true;
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error(`[FS] Error removing file ${filePath}:`, error.message);
    }
    return false;
  }
}

/**
 * Remove a folder/directory if it exists
 * @param {string} folderPath - Path to the folder
 * @returns {boolean} True if folder was removed, false if it didn't exist
 */
export function removeFolder(folderPath) {
  if (fs.existsSync(folderPath)) {
    fs.rmSync(folderPath, { recursive: true, force: true });
    console.log(`[FS] Removed folder: ${folderPath}`);
    return true;
  }
  return false;
}

/**
 * Remove a folder/directory if it exists (async)
 * @param {string} folderPath - Path to the folder
 * @returns {Promise<boolean>} True if folder was removed, false if it didn't exist
 */
export async function removeFolderAsync(folderPath) {
  try {
    await fsPromises.access(folderPath);
    await fsPromises.rm(folderPath, { recursive: true, force: true });
    console.log(`[FS] Removed folder: ${folderPath}`);
    return true;
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error(`[FS] Error removing folder ${folderPath}:`, error.message);
    }
    return false;
  }
}

/**
 * Remove multiple files
 * @param {string[]} filePaths - Array of file paths
 * @returns {number} Number of files removed
 */
export function removeFiles(filePaths) {
  let removedCount = 0;
  for (const filePath of filePaths) {
    if (removeFile(filePath)) {
      removedCount++;
    }
  }
  return removedCount;
}

/**
 * Remove multiple files (async)
 * @param {string[]} filePaths - Array of file paths
 * @returns {Promise<number>} Number of files removed
 */
export async function removeFilesAsync(filePaths) {
  let removedCount = 0;
  for (const filePath of filePaths) {
    if (await removeFileAsync(filePath)) {
      removedCount++;
    }
  }
  return removedCount;
}

/**
 * Ensure a directory exists, create if it doesn't
 * @param {string} dirPath - Path to the directory
 * @returns {boolean} True if directory was created, false if already existed
 */
export function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
    console.log(`[FS] Created directory: ${dirPath}`);
    return true;
  }
  return false;
}

/**
 * Ensure a directory exists, create if it doesn't (async)
 * @param {string} dirPath - Path to the directory
 * @returns {Promise<boolean>} True if directory was created, false if already existed
 */
export async function ensureDirAsync(dirPath) {
  try {
    await fsPromises.access(dirPath);
    return false;
  } catch {
    await fsPromises.mkdir(dirPath, { recursive: true });
    console.log(`[FS] Created directory: ${dirPath}`);
    return true;
  }
}

/**
 * Get file size in bytes
 * @param {string} filePath - Path to the file
 * @returns {number|null} File size in bytes, or null if file doesn't exist
 */
export function getFileSize(filePath) {
  try {
    const stats = fs.statSync(filePath);
    return stats.size;
  } catch {
    return null;
  }
}

/**
 * Get file size in bytes (async)
 * @param {string} filePath - Path to the file
 * @returns {Promise<number|null>} File size in bytes, or null if file doesn't exist
 */
export async function getFileSizeAsync(filePath) {
  try {
    const stats = await fsPromises.stat(filePath);
    return stats.size;
  } catch {
    return null;
  }
}

/**
 * Check if a path is a file
 * @param {string} filePath - Path to check
 * @returns {boolean} True if path is a file, false otherwise
 */
export function isFile(filePath) {
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

/**
 * Check if a path is a directory
 * @param {string} dirPath - Path to check
 * @returns {boolean} True if path is a directory, false otherwise
 */
export function isDirectory(dirPath) {
  try {
    return fs.statSync(dirPath).isDirectory();
  } catch {
    return false;
  }
}

/**
 * List all files in a directory recursively
 * @param {string} dirPath - Path to the directory
 * @param {Object} options - Options
 * @param {boolean} options.recursive - Recursively list files (default: true)
 * @param {RegExp|Function} options.filter - Filter function or regex pattern
 * @returns {string[]} Array of file paths
 */
export function listFiles(dirPath, options = {}) {
  const { recursive = true, filter = null } = options;
  const files = [];

  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);

      if (entry.isDirectory() && recursive) {
        files.push(...listFiles(fullPath, options));
      } else if (entry.isFile()) {
        if (!filter || (typeof filter === 'function' ? filter(fullPath) : filter.test(fullPath))) {
          files.push(fullPath);
        }
      }
    }
  } catch (error) {
    console.error(`[FS] Error listing files in ${dirPath}:`, error.message);
  }

  return files;
}

/**
 * List all files in a directory recursively (async)
 * @param {string} dirPath - Path to the directory
 * @param {Object} options - Options
 * @param {boolean} options.recursive - Recursively list files (default: true)
 * @param {RegExp|Function} options.filter - Filter function or regex pattern
 * @returns {Promise<string[]>} Array of file paths
 */
export async function listFilesAsync(dirPath, options = {}) {
  const { recursive = true, filter = null } = options;
  const files = [];

  try {
    const entries = await fsPromises.readdir(dirPath, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);

      if (entry.isDirectory() && recursive) {
        files.push(...await listFilesAsync(fullPath, options));
      } else if (entry.isFile()) {
        if (!filter || (typeof filter === 'function' ? filter(fullPath) : filter.test(fullPath))) {
          files.push(fullPath);
        }
      }
    }
  } catch (error) {
    console.error(`[FS] Error listing files in ${dirPath}:`, error.message);
  }

  return files;
}

/**
 * Clean up temporary files and directories
 * Useful for cleaning up after video processing, HLS generation, etc.
 *
 * @param {Object} options - Cleanup options
 * @param {string[]} options.files - Array of file paths to remove
 * @param {string[]} options.folders - Array of folder paths to remove
 * @param {boolean} options.silent - Suppress console output (default: false)
 * @returns {Object} Cleanup result with counts
 */
export function cleanup(options = {}) {
  const { files = [], folders = [], silent = false } = options;

  const result = {
    filesRemoved: 0,
    foldersRemoved: 0,
    errors: [],
  };

  // Remove files
  for (const filePath of files) {
    try {
      if (fs.existsSync(filePath)) {
        fs.rmSync(filePath, { force: true });
        result.filesRemoved++;
        if (!silent) console.log(`[FS] Removed file: ${filePath}`);
      }
    } catch (error) {
      result.errors.push({ path: filePath, error: error.message });
      if (!silent) console.error(`[FS] Error removing file ${filePath}:`, error.message);
    }
  }

  // Remove folders
  for (const folderPath of folders) {
    try {
      if (fs.existsSync(folderPath)) {
        fs.rmSync(folderPath, { recursive: true, force: true });
        result.foldersRemoved++;
        if (!silent) console.log(`[FS] Removed folder: ${folderPath}`);
      }
    } catch (error) {
      result.errors.push({ path: folderPath, error: error.message });
      if (!silent) console.error(`[FS] Error removing folder ${folderPath}:`, error.message);
    }
  }

  if (!silent && (result.filesRemoved > 0 || result.foldersRemoved > 0)) {
    console.log(`[FS] Cleanup complete: ${result.filesRemoved} files, ${result.foldersRemoved} folders removed`);
  }

  return result;
}

/**
 * Clean up temporary files and directories (async)
 *
 * @param {Object} options - Cleanup options
 * @param {string[]} options.files - Array of file paths to remove
 * @param {string[]} options.folders - Array of folder paths to remove
 * @param {boolean} options.silent - Suppress console output (default: false)
 * @returns {Promise<Object>} Cleanup result with counts
 */
export async function cleanupAsync(options = {}) {
  const { files = [], folders = [], silent = false } = options;

  const result = {
    filesRemoved: 0,
    foldersRemoved: 0,
    errors: [],
  };

  // Remove files
  for (const filePath of files) {
    try {
      await fsPromises.access(filePath);
      await fsPromises.rm(filePath, { force: true });
      result.filesRemoved++;
      if (!silent) console.log(`[FS] Removed file: ${filePath}`);
    } catch (error) {
      if (error.code !== 'ENOENT') {
        result.errors.push({ path: filePath, error: error.message });
        if (!silent) console.error(`[FS] Error removing file ${filePath}:`, error.message);
      }
    }
  }

  // Remove folders
  for (const folderPath of folders) {
    try {
      await fsPromises.access(folderPath);
      await fsPromises.rm(folderPath, { recursive: true, force: true });
      result.foldersRemoved++;
      if (!silent) console.log(`[FS] Removed folder: ${folderPath}`);
    } catch (error) {
      if (error.code !== 'ENOENT') {
        result.errors.push({ path: folderPath, error: error.message });
        if (!silent) console.error(`[FS] Error removing folder ${folderPath}:`, error.message);
      }
    }
  }

  if (!silent && (result.filesRemoved > 0 || result.foldersRemoved > 0)) {
    console.log(`[FS] Cleanup complete: ${result.filesRemoved} files, ${result.foldersRemoved} folders removed`);
  }

  return result;
}

export default {
  removeFile,
  removeFileAsync,
  removeFolder,
  removeFolderAsync,
  removeFiles,
  removeFilesAsync,
  ensureDir,
  ensureDirAsync,
  getFileSize,
  getFileSizeAsync,
  isFile,
  isDirectory,
  listFiles,
  listFilesAsync,
  cleanup,
  cleanupAsync,
};
