"use client";

import { useState, useCallback, useRef } from "react";

interface UploadedFile {
  file: File;
  objectName: string;
  status: "pending" | "uploading" | "done" | "error";
}

export default function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const filesRef = useRef<UploadedFile[]>([]);

  const updateFiles = useCallback(
    (updater: (prev: UploadedFile[]) => UploadedFile[]) => {
      filesRef.current = updater(filesRef.current);
      setFiles(filesRef.current);
    },
    [],
  );

  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  const uploadFile = async (file: File, index: number): Promise<void> => {
    if (file.size > 10 * 1024 * 1024) {
      updateFiles((prev) =>
        prev.map((item, idx) =>
          idx === index ? { ...item, status: "error" as const } : item,
        ),
      );
      return;
    }

    updateFiles((prev) =>
      prev.map((item, idx) =>
        idx === index ? { ...item, status: "uploading" as const } : item,
      ),
    );

    try {
      // Step 1: Get signed URL
      const urlRes = await fetch("/api/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: file.name,
          contentType: file.type,
          fileSize: file.size,
        }),
      });

      if (!urlRes.ok) {
        const err = await urlRes.json();
        throw new Error(err.error || "Failed to get upload URL");
      }

      const { signedUrl, objectName } = await urlRes.json();

      // Step 2: Upload directly to GCS
      const uploadRes = await fetch(signedUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });

      if (!uploadRes.ok) {
        throw new Error("Failed to upload file to storage");
      }

      updateFiles((prev) =>
        prev.map((item, idx) =>
          idx === index
            ? { ...item, objectName, status: "done" as const }
            : item,
        ),
      );
    } catch {
      updateFiles((prev) =>
        prev.map((item, idx) =>
          idx === index ? { ...item, status: "error" as const } : item,
        ),
      );
    }
  };

  const removeFile = useCallback(
    (index: number) => {
      updateFiles((prev) => prev.filter((_, i) => i !== index));
    },
    [updateFiles],
  );

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const selected = e.target.files;
      if (!selected) return;
      const selectedArray = Array.from(selected);
      const startIndex = filesRef.current.length;

      const newFiles: UploadedFile[] = selectedArray.map((f) => ({
        file: f,
        objectName: "",
        status: "pending" as const,
      }));

      updateFiles((prev) => [...prev, ...newFiles]);

      // Kick off uploads (outside state updater to avoid React strict mode duplication)
      selectedArray.forEach((f, i) => {
        uploadFile(f, startIndex + i);
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setResult(null);

    try {
      // Ensure all files have finished uploading
      const hasIncomplete = files.some(
        (f) => f.status === "uploading" || f.status === "pending",
      );
      if (hasIncomplete) {
        setResult({
          success: false,
          message: "Please wait for all files to finish uploading.",
        });
        setSubmitting(false);
        return;
      }

      const hasError = files.some((f) => f.status === "error");
      if (hasError) {
        setResult({
          success: false,
          message:
            "Some files failed to upload. Please remove them and try again.",
        });
        setSubmitting(false);
        return;
      }

      const uploadedNames = files.map((f) => f.objectName);

      // Submit the contact form
      const contactRes = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          message,
          attachments: uploadedNames,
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
        updateFiles(() => []);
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

  return (
    <div className="flex flex-col flex-1 items-center bg-zinc-50 font-sans dark:bg-black">
      <main className="w-full max-w-2xl px-6 py-16">
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 mb-2">
          Contact Us
        </h1>
        <p className="text-zinc-600 dark:text-zinc-400 mb-8">
          Please fill out the form below. You can also attach files.
        </p>

        {result && (
          <div
            className={`mb-6 rounded-lg p-4 text-sm ${
              result.success
                ? "bg-green-50 text-green-800 dark:bg-green-900/30 dark:text-green-300"
                : "bg-red-50 text-red-800 dark:bg-red-900/30 dark:text-red-300"
            }`}
          >
            {result.message}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Name */}
          <div>
            <label
              htmlFor="name"
              className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1"
            >
              Name <span className="text-red-500">*</span>
            </label>
            <input
              id="name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 px-4 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
              placeholder="John Doe"
            />
          </div>

          {/* Email */}
          <div>
            <label
              htmlFor="email"
              className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1"
            >
              Email <span className="text-red-500">*</span>
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 px-4 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
              placeholder="taro@example.com"
            />
          </div>

          {/* Message */}
          <div>
            <label
              htmlFor="message"
              className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1"
            >
              Message <span className="text-red-500">*</span>
            </label>
            <textarea
              id="message"
              required
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 px-4 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
              placeholder="Enter your message here"
            />
          </div>

          {/* File Upload */}
          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Attachments
            </label>
            <div className="flex items-center gap-3">
              <label className="cursor-pointer rounded-lg border border-zinc-300 px-4 py-2 text-sm text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800">
                Choose Files
                <input
                  type="file"
                  multiple
                  onChange={handleFileChange}
                  className="hidden"
                  accept=".png,.jpg,.jpeg,.gif,.webp,.pdf,.doc,.docx,.xls,.xlsx,.txt"
                />
              </label>
              <span className="text-xs text-zinc-500">
                Max 10MB / PNG, JPG, PDF, Word, Excel, TXT
              </span>
            </div>

            {files.length > 0 && (
              <ul className="mt-3 space-y-2">
                {files.map((f, i) => (
                  <li
                    key={i}
                    className="flex items-center justify-between rounded-lg border border-zinc-200 px-3 py-2 text-sm dark:border-zinc-700"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="truncate text-zinc-700 dark:text-zinc-300">
                        {f.file.name}
                      </span>
                      <span className="shrink-0 text-xs text-zinc-400">
                        ({(f.file.size / 1024).toFixed(0)} KB)
                      </span>
                      {f.status === "uploading" && (
                        <span className="shrink-0 text-xs text-blue-500">
                          Uploading...
                        </span>
                      )}
                      {f.status === "done" && (
                        <span className="shrink-0 text-xs text-green-500">
                          Done
                        </span>
                      )}
                      {f.status === "error" && (
                        <span className="shrink-0 text-xs text-red-500">
                          Error
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFile(i)}
                      className="shrink-0 ml-2 text-zinc-400 hover:text-red-500"
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-zinc-900 px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            {submitting ? "Submitting..." : "Submit"}
          </button>
        </form>
      </main>
    </div>
  );
}
