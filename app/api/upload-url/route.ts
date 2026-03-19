import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { bucket, bucketName } from "@/lib/gcs";

const ALLOWED_CONTENT_TYPES = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
];

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const URL_EXPIRATION_MS = 15 * 60 * 1000; // 15 minutes

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { fileName, contentType, fileSize } = body as {
      fileName?: string;
      contentType?: string;
      fileSize?: number;
    };

    if (!fileName || !contentType || typeof fileSize !== "number") {
      return NextResponse.json(
        { error: "fileName, contentType, and fileSize are required" },
        { status: 400 }
      );
    }

    if (fileSize > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: `File size exceeds the ${MAX_FILE_SIZE / 1024 / 1024}MB limit` },
        { status: 400 }
      );
    }

    if (!ALLOWED_CONTENT_TYPES.includes(contentType)) {
      return NextResponse.json(
        { error: `Content type "${contentType}" is not allowed` },
        { status: 400 }
      );
    }

    // Generate a unique object name to prevent collisions
    const extension = fileName.split(".").pop() ?? "";
    const objectName = `uploads/${Date.now()}-${randomUUID()}${extension ? `.${extension}` : ""}`;

    const file = bucket.file(objectName);

    const [signedUrl] = await file.getSignedUrl({
      version: "v4",
      action: "write",
      expires: Date.now() + URL_EXPIRATION_MS,
      contentType,
      extensionHeaders: {
        "Content-Length": fileSize.toString(),
      },
    });

    const publicUrl = `https://storage.googleapis.com/${bucketName}/${objectName}`;

    return NextResponse.json({
      signedUrl,
      objectName,
      publicUrl,
    });
  } catch (error) {
    console.error("Failed to generate signed URL:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
