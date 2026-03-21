import { NextRequest, NextResponse } from "next/server";
import sgMail from "@sendgrid/mail";

const SENDGRID_API_KEY = process.env.SENDGRID_API_KEY;
const NOTIFICATION_EMAIL_TO = process.env.NOTIFICATION_EMAIL_TO;
const NOTIFICATION_EMAIL_FROM = process.env.NOTIFICATION_EMAIL_FROM;
const GCS_BUCKET_NAME = process.env.GCS_BUCKET_NAME;

if (!SENDGRID_API_KEY || !NOTIFICATION_EMAIL_TO || !NOTIFICATION_EMAIL_FROM || !GCS_BUCKET_NAME) {
  throw new Error(
    "Missing required environment variables: SENDGRID_API_KEY, NOTIFICATION_EMAIL_TO, NOTIFICATION_EMAIL_FROM, GCS_BUCKET_NAME",
  );
}

sgMail.setApiKey(SENDGRID_API_KEY);

// Re-declare as narrowed constants after the runtime guard
const sendTo = NOTIFICATION_EMAIL_TO;
const sendFrom = NOTIFICATION_EMAIL_FROM;
const bucketName = GCS_BUCKET_NAME;

interface ContactSubmission {
  name: string;
  email: string;
  message: string;
  attachments?: string[]; // GCS object names
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Partial<ContactSubmission>;
    const { name, email, message, attachments } = body;

    if (!name || !email || !message) {
      return NextResponse.json(
        { error: "name, email, and message are required" },
        { status: 400 }
      );
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { error: "Invalid email address" },
        { status: 400 }
      );
    }

    const submission: ContactSubmission = {
      name,
      email,
      message,
      attachments: attachments ?? [],
    };

    console.log("Contact form submission received:", submission);

    // Send notification email via SendGrid
    const attachmentLinks = (submission.attachments ?? [])
      .map(
        (obj) =>
          `https://storage.cloud.google.com/${bucketName}/${obj}`,
      )
      .join("\n");

    await sgMail.send({
      to: sendTo,
      from: sendFrom,
      replyTo: email,
      subject: `[Contact Form] New inquiry from ${name}`,
      text: [
        `Name: ${name}`,
        `Email: ${email}`,
        ``,
        `Message:`,
        message,
        ``,
        ...(attachmentLinks
          ? [`Attachments:`, attachmentLinks]
          : []),
      ].join("\n"),
    });

    return NextResponse.json({
      success: true,
      message: "Your inquiry has been received.",
    });
  } catch (error) {
    console.error("Failed to process contact submission:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
