"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useUploadCourse } from "@/lib/hooks/useTeacherApi";

export default function CourseUploadForm() {
  const router = useRouter();
  const { mutate, isPending, isError, error } = useUploadCourse();
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (!title.trim()) {
      setValidationError("Title is required");
      return;
    }

    const formData = new FormData();
    formData.append("title", title);
    if (file) {
      formData.append("file", file);
    }

    mutate(formData, {
      onSuccess: (data) => {
        router.push(`/teacher/courses/${data.draftId}`);
      },
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 max-w-lg">
      <div>
        <label htmlFor="course-title" className="block text-sm font-medium mb-1">
          Title
        </label>
        <input
          id="course-title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Course title"
          className="w-full border rounded px-3 py-2"
        />
        {validationError && (
          <p className="text-sm text-red-600 mt-1">{validationError}</p>
        )}
      </div>

      <div>
        <label htmlFor="course-file" className="block text-sm font-medium mb-1">
          File
        </label>
        <input
          id="course-file"
          type="file"
          accept=".pdf,.md,.txt"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="w-full"
        />
      </div>

      {isError && (
        <p className="text-sm text-red-600">
          Upload failed: {(error as Error)?.message}
        </p>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/90 disabled:opacity-50"
      >
        {isPending ? "Uploading..." : "Upload"}
      </button>
    </form>
  );
}
