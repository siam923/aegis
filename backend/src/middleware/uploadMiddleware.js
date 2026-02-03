import multer from 'multer';
import multerS3 from 'multer-s3';
import { S3Client } from '@aws-sdk/client-s3';
import config from '../config.js';

const s3 = new S3Client({
    region: config.aws.region,
    credentials: {
        accessKeyId: config.aws.accessKeyId,
        secretAccessKey: config.aws.secretAccessKey,
    },
});

export const uploadScreenshot = multer({
    storage: multerS3({
        s3: s3,
        bucket: config.aws.s3.bucket,
        acl: 'public-read', // Or 'private' if using signed URLs
        contentType: multerS3.AUTO_CONTENT_TYPE,
        metadata: function (req, file, cb) {
            cb(null, { fieldName: file.fieldname });
        },
        key: function (req, file, cb) {
            const sessionId = req.params.sessionId || 'temp';
            const timestamp = Date.now();
            const filename = `screenshots/${sessionId}/${timestamp}-${file.originalname}`;
            cb(null, filename);
        },
    }),
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
});
