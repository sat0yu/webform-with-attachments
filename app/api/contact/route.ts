import { NextRequest, NextResponse } from "next/server";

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

    // In a production app, you would:
    // - Store the submission in a database
    // - Send a notification email
    // - Queue for processing, etc.
    const submission: ContactSubmission = {
      name,
      email,
      message,
      attachments: attachments ?? [],
    };

    console.log("Contact form submission received:", submission);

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
