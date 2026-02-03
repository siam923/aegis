/**
 * Image Processing Library
 *
 * Provides optimized image compression for screenshots while maintaining
 * AI readability. Uses sharp for efficient processing.
 */

import sharp from 'sharp';

/**
 * Image optimization presets for different use cases
 */
export const ImagePresets = {
    // Thumbnail for timeline UI (small, fast loading)
    thumbnail: {
        width: 320,
        height: 180,
        quality: 60,
        format: 'jpeg',
    },
    // Preview for step details (medium quality)
    preview: {
        width: 800,
        height: 450,
        quality: 70,
        format: 'jpeg',
    },
    // AI analysis (maintains readability for vision models)
    aiReadable: {
        width: 1280,
        height: 720,
        quality: 75,
        format: 'jpeg',
    },
    // Full quality (minimal compression)
    full: {
        width: 1920,
        height: 1080,
        quality: 85,
        format: 'jpeg',
    },
};

/**
 * Optimize an image buffer with the specified preset
 *
 * @param {Buffer} buffer - Input image buffer
 * @param {keyof typeof ImagePresets | Object} preset - Preset name or custom options
 * @returns {Promise<Buffer>} - Optimized image buffer
 */
export async function optimizeImage(buffer, preset = 'aiReadable') {
    const options = typeof preset === 'string' ? ImagePresets[preset] : preset;

    if (!options) {
        throw new Error(`Unknown preset: ${preset}`);
    }

    const { width, height, quality, format } = options;

    let pipeline = sharp(buffer).resize(width, height, {
        fit: 'inside',
        withoutEnlargement: true,
    });

    if (format === 'jpeg') {
        pipeline = pipeline.jpeg({ quality, mozjpeg: true });
    } else if (format === 'webp') {
        pipeline = pipeline.webp({ quality });
    } else if (format === 'png') {
        pipeline = pipeline.png({ compressionLevel: 9 });
    }

    return pipeline.toBuffer();
}

/**
 * Optimize image and return as base64
 *
 * @param {Buffer} buffer - Input image buffer
 * @param {keyof typeof ImagePresets | Object} preset - Preset name or custom options
 * @returns {Promise<string>} - Base64 encoded string
 */
export async function optimizeToBase64(buffer, preset = 'aiReadable') {
    const optimized = await optimizeImage(buffer, preset);
    return optimized.toString('base64');
}

/**
 * Process screenshot for QA step storage
 * Returns both thumbnail (for UI) and AI-readable version
 *
 * @param {Buffer} screenshotBuffer - Raw screenshot buffer from Playwright
 * @returns {Promise<{thumbnail: string, full: string, metadata: Object}>}
 */
export async function processScreenshot(screenshotBuffer) {
    const [thumbnail, full, metadata] = await Promise.all([
        optimizeToBase64(screenshotBuffer, 'thumbnail'),
        optimizeToBase64(screenshotBuffer, 'aiReadable'),
        sharp(screenshotBuffer).metadata(),
    ]);

    return {
        thumbnail,
        full,
        metadata: {
            originalWidth: metadata.width,
            originalHeight: metadata.height,
            originalSize: screenshotBuffer.length,
            thumbnailSize: Buffer.from(thumbnail, 'base64').length,
            fullSize: Buffer.from(full, 'base64').length,
            compressionRatio: (
                (1 - Buffer.from(full, 'base64').length / screenshotBuffer.length) *
                100
            ).toFixed(1),
        },
    };
}

/**
 * Get estimated storage savings for a batch of screenshots
 *
 * @param {number} originalSize - Original total size in bytes
 * @param {number} optimizedSize - Optimized total size in bytes
 * @returns {Object} - Savings statistics
 */
export function calculateSavings(originalSize, optimizedSize) {
    const saved = originalSize - optimizedSize;
    const percentage = ((saved / originalSize) * 100).toFixed(1);

    return {
        originalSize,
        optimizedSize,
        saved,
        percentage: `${percentage}%`,
        humanReadable: {
            original: formatBytes(originalSize),
            optimized: formatBytes(optimizedSize),
            saved: formatBytes(saved),
        },
    };
}

function formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export default {
    ImagePresets,
    optimizeImage,
    optimizeToBase64,
    processScreenshot,
    calculateSavings,
};
