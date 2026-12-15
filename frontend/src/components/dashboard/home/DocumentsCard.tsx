import { useRef, useState } from "react";
import { FileText, Upload, X, FileCode } from "lucide-react";
import { motion } from "motion/react";
import { useTranslation } from "react-i18next";

type DocumentsCardProps = {
  objective: File[] | null;
  setObjective: React.Dispatch<React.SetStateAction<File[] | null>>;
};

const MAX_RESUME_BYTES = 5 * 1024 * 1024;
const MAX_RESUME_FILES = 3;
const ALLOWED_EXTENSIONS = /\.(pdf|docx)$/i;
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const DocumentsCard = ({ objective, setObjective }: DocumentsCardProps) => {
  const { t, i18n } = useTranslation();
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleClickClickToUpload = () => {
    fileInputRef.current?.click();
  };

  const processFiles = (selectedFiles: File[]) => {
    if (selectedFiles.length === 0) return;

    const currentFiles = objective ?? [];
    if (currentFiles.length + selectedFiles.length > MAX_RESUME_FILES) {
      setFileError(t("documents.limit_reached", { count: MAX_RESUME_FILES }));
      return;
    }

    const hasInvalidFile = selectedFiles.some((file) => {
      const hasValidExt = ALLOWED_EXTENSIONS.test(file.name);
      const hasValidMime = !file.type || ALLOWED_MIME_TYPES.has(file.type);
      return !hasValidExt || !hasValidMime;
    });
    if (hasInvalidFile) {
      setFileError(t("documents.invalid_file"));
      return;
    }

    if (selectedFiles.some((file) => file.size > MAX_RESUME_BYTES)) {
      setFileError(t("documents.file_too_large"));
      return;
    }

    setFileError(null);
    setObjective([...currentFiles, ...selectedFiles]);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    processFiles(files);
  };

  const handleDragOver = (e: React.DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setIsDragging(false);
    processFiles(Array.from(e.dataTransfer.files ?? []));
  };

  const handleDelete = (index: number) => {
    setFileError(null);
    setObjective((prev: File[] | null) => {
      if (prev === null) {
        return null;
      }

      const updatedFiles = prev.filter((_, i) => i !== index);

      return updatedFiles.length > 0 ? updatedFiles : null;
    });

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const normalizedLang = (i18n.resolvedLanguage || i18n.language || "ko").split("-")[0];
  const dateLocale =
    normalizedLang === "ko" ? "ko-KR" : normalizedLang === "vi" ? "vi-VN" : "en-US";

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, y: 0 }}
      className="self-start bg-[#191c1f] rounded-[22px_18px_22px_14px] p-5 sm:p-6 border border-white/[0.07] flex flex-col"
    >
      <div className="flex items-center gap-3 mb-5">
        <div className="size-9 bg-[#7bd0ff]/10 rounded-xl flex items-center justify-center">
          <FileText size={18} className="text-[#7bd0ff]" aria-hidden="true" />
        </div>
        <h3 className="text-lg font-semibold tracking-tight text-[#e1e2e7]">
          {t("documents.title")}
        </h3>
      </div>

      <div className="flex flex-col">
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          className="hidden"
          id="resume-file"
          accept=".pdf,.docx"
          multiple
        />

        <button
          type="button"
          onClick={handleClickClickToUpload}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          aria-describedby={fileError ? "resume-upload-help resume-upload-error" : "resume-upload-help"}
          aria-invalid={Boolean(fileError)}
          className={`mt-1 w-full border border-dashed rounded-[18px_14px_18px_14px] p-5 sm:p-6 flex flex-col items-center justify-center text-center transition-colors cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#191c1f] ${
            isDragging
              ? "border-[#cebdff]/70 bg-[#cebdff]/[0.06]"
              : "border-white/15 hover:border-[#cebdff]/45 hover:bg-white/[0.02]"
          }`}
        >
          <div className="size-12 rounded-xl bg-[#cebdff]/10 flex items-center justify-center mb-3 pointer-events-none">
            <Upload size={22} className="text-[#cebdff]" aria-hidden="true" />
          </div>
          <span className="text-[#e1e2e7] font-semibold mb-1 pointer-events-none text-sm">
            {t("documents.drop_here")}
          </span>
          <span
            id="resume-upload-help"
            className="text-[#cbc3d7]/75 text-sm max-w-[260px] pointer-events-none"
          >
            {t("documents.upload_hint")}
          </span>
        </button>

        {fileError && (
          <p id="resume-upload-error" role="alert" aria-live="polite" className="text-sm font-medium text-red-300 mt-3">
            {fileError}
          </p>
        )}

        {objective !== null && objective?.length > 0 && (
          <div className="space-y-3 mt-5">
            <p className="text-sm text-[#cbc3d7] font-medium">
              {t("documents.uploaded_files")}
            </p>

            {objective?.map((file, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, x: 0 }}
                className="flex items-center justify-between gap-3 p-3.5 bg-[#0c0e12] rounded-xl border border-white/[0.07] group hover:border-[#cebdff]/25 transition-colors"
              >
                <div className="flex items-center gap-4 overflow-hidden">
                  <div className="size-10 bg-[#7bd0ff]/10 rounded-[8px_10px_8px_6px] flex items-center justify-center shrink-0">
                    <FileCode size={18} className="text-[#7bd0ff]" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 overflow-hidden">
                    <p className="text-sm font-bold text-[#e1e2e7] truncate w-40 sm:w-48">
                      {file.name}
                    </p>
                    <p className="text-xs text-[#cbc3d7]/70 mt-1">
                      {formatFileSize(file.size)} • {new Date(file.lastModified).toLocaleDateString(dateLocale)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(index)}
                  aria-label={t("documents.remove_file", { fileName: file.name })}
                  className="size-10 inline-flex items-center justify-center text-[#cbc3d7]/65 hover:text-red-300 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]/60 shrink-0 cursor-pointer"
                >
                  <X size={17} aria-hidden="true" />
                </button>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
};

export default DocumentsCard;
