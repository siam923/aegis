import fs from 'fs';
import fsPromises from "fs/promises";



function generateUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function chunkArray(array, chunkSize) {
  const chunks = [];
  for (let i = 0; i < array.length; i += chunkSize) {
    chunks.push(array.slice(i, i + chunkSize));
  }
  return chunks;
}

const removeFolder = (folderPath) => {
  if (fs.existsSync(folderPath)) {
    fs.rmSync(folderPath, { recursive: true, force: true });
    console.log(`Removed folder: ${folderPath}`);
  }
};

const getFileContent = (filePath) => {
  if (fs.existsSync(filePath)) {
    return fs.readFileSync(filePath, "utf8");
  }
  throw new Error(`File not found: ${filePath}`);
};


/**
 * Automatically cleanup a directory after a specified delay
 * @param {string} dirPath - Path to the directory to cleanup
 * @param {number} deleteDelayMinutes - Delay in minutes before cleanup (default: 20)
 */
const scheduleAutoCleanup = (dirPath, deleteDelayMinutes = 20) => {
  const deleteDelayMs = deleteDelayMinutes * 60 * 1000; // Convert minutes to milliseconds
  // Schedule the deletion
  setTimeout(async () => {
    try {
      // Check if the directory still exists before attempting to delete
      const exists = await fsPromises.access(dirPath).then(() => true).catch(() => false);
      
      if (exists) {
        await fsPromises.rm(dirPath, { recursive: true, force: true });
      } 
    } catch (deleteError) {
      console.error(`Auto-cleanup: Failed to delete directory ${dirPath}: ${deleteError.message}`);
    }
  }, deleteDelayMs);
};


export { chunkArray, removeFolder, getFileContent, generateUUID, scheduleAutoCleanup };
