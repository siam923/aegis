import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";

// Initialize S3 Client with user-provided environment variables
const s3Client = new S3Client({
  region: process.env.REGION || "us-east-1",
  credentials: {
    // Map custom env names to standard SDK expectations
    accessKeyId: process.env.AWS_SECRET_KEY_ID || "",
    secretAccessKey: process.env.AWS_SECRET_KEY_VAL || "",
  },
});

export async function uploadImage(
  buffer: Buffer,
  filename: string,
  contentType: string = "image/png",
): Promise<string> {
  const bucketName = process.env.S3_BUCKET_NAME;
  const bucketPath = process.env.S3_BUCKET_PATH || "";

  if (!bucketName) {
    throw new Error("S3_BUCKET_NAME environment variable is not set");
  }

  // Compress image using sharp
  // Resize to max 1920 width to ensure reasonable size, quality 80 for good balance
  const compressedBuffer = await sharp(buffer)
    .resize(1920, 1080, { fit: "inside", withoutEnlargement: true })
    .png({ quality: 80, compressionLevel: 9 })
    .toBuffer();

  const key = `${bucketPath}${filename}`;

  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: key,
    Body: compressedBuffer,
    ContentType: contentType,
  });

  await s3Client.send(command);

  // Return the public URL
  return `https://${bucketName}.s3.${process.env.REGION || "us-east-1"}.amazonaws.com/${key}`;
}
