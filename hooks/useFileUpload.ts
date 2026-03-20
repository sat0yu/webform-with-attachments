"use client";

import { useState, useCallback, useRef } from "react";

export interface UploadedFile {
  file: File;
  objectName: string;
  status: "pending" | "uploading" | "done" | "error";
}

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

export function useFileUpload() {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const filesRef = useRef<UploadedFile[]>([]);

  const updateFiles = useCallback(
    (updater: (prev: UploadedFile[]) => UploadedFile[]) => {
      filesRef.current = updater(filesRef.current);
      setFiles(filesRef.current);
    },
    [],
  );

  const uploadFile = async (file: File, index: number): Promise<void> => {
    if (file.size > MAX_FILE_SIZE) {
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

      selectedArray.forEach((f, i) => {
        uploadFile(f, startIndex + i);
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const resetFiles = useCallback(() => {
    updateFiles(() => []);
  }, [updateFiles]);

  const hasIncomplete = files.some(
    (f) => f.status === "uploading" || f.status === "pending",
  );
  const hasError = files.some((f) => f.status === "error");
  const objectNames = files.map((f) => f.objectName);

  return {
    files,
    handleFileChange,
    removeFile,
    resetFiles,
    hasIncomplete,
    hasError,
    objectNames,
  };
}
