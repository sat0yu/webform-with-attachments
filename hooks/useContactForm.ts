"use client";

import { useState } from "react";
import { useFileUpload } from "./useFileUpload";

export function useContactForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  const fileUpload = useFileUpload();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setResult(null);

    try {
      if (fileUpload.hasIncomplete) {
        setResult({
          success: false,
          message: "Please wait for all files to finish uploading.",
        });
        setSubmitting(false);
        return;
      }

      if (fileUpload.hasError) {
        setResult({
          success: false,
          message:
            "Some files failed to upload. Please remove them and try again.",
        });
        setSubmitting(false);
        return;
      }

      const contactRes = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          message,
          attachments: fileUpload.objectNames,
        }),
      });

      const data = await contactRes.json();

      if (!contactRes.ok) {
        setResult({ success: false, message: data.error });
      } else {
        setResult({ success: true, message: data.message });
        setName("");
        setEmail("");
        setMessage("");
        fileUpload.resetFiles();
      }
    } catch (err) {
      setResult({
        success: false,
        message: err instanceof Error ? err.message : "An error occurred",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return {
    name,
    setName,
    email,
    setEmail,
    message,
    setMessage,
    submitting,
    result,
    handleSubmit,
    fileUpload,
  };
}
