import React, { useRef, useState } from 'react';
import { BookOpen, Database, FileText, Plus, RefreshCw, Trash2, Upload } from 'lucide-react';
import type { KnowledgeDoc } from '../../shared/types';

interface KnowledgeViewProps {
  docs: KnowledgeDoc[];
  onRefresh: () => Promise<void>;
}

export const KnowledgeView: React.FC<KnowledgeViewProps> = ({ docs, onRefresh }) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Engineering Policy');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [embeddingAll, setEmbeddingAll] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfSuccess, setPdfSuccess] = useState<string | null>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const readFileAsBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        resolve(result.split(',')[1] || '');
      };
      reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
      reader.readAsDataURL(file);
    });

  const handlePdfUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingPdf(true);
    setPdfError(null);
    setPdfSuccess(null);
    try {
      const fileArray = Array.from(files);
      for (const file of fileArray) {
        const pdfBase64 = await readFileAsBase64(file);
        const res = await fetch('/api/knowledge/upload-pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filename: file.name,
            pdfBase64,
            title: fileArray.length === 1 && title.trim() ? title.trim() : undefined,
            category: category.trim() || 'PDF Document',
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || `Failed to upload ${file.name}`);
        }
      }
      if (fileArray.length === 1 && title.trim()) {
        setTitle('');
      }
      setPdfSuccess(
        fileArray.length === 1
          ? `Stored "${fileArray[0].name}" in Knowledge Vector Store.`
          : `Stored ${fileArray.length} PDFs in Knowledge Vector Store.`
      );
      await onRefresh();
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : String(err));
    } finally {
      setUploadingPdf(false);
      if (pdfInputRef.current) pdfInputRef.current.value = '';
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/knowledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, category, content }),
      });
      if (res.ok) {
        setTitle('');
        setContent('');
        await onRefresh();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/knowledge/${id}`, { method: 'DELETE' });
    await onRefresh();
  };

  const handleEmbedAll = async () => {
    setEmbeddingAll(true);
    try {
      await fetch('/api/knowledge/embed-all', { method: 'POST' });
      await onRefresh();
    } finally {
      setEmbeddingAll(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#E5C07B]" />
            <h2 className="text-[16px] font-semibold text-[#F5F2EB]">
              Semantic RAG Vector Store (gemini-embedding-001 · 3072-d)
            </h2>
          </div>
          <p className="text-[12.5px] text-[#A8A095]">
            Queried ONLY when the Complexity Estimator detects internal knowledge dependency.
          </p>
        </div>

        <button
          onClick={handleEmbedAll}
          disabled={embeddingAll}
          className="inline-flex items-center gap-2 rounded-full border border-[#E5C07B]/35 bg-[#1E1B18] px-4 py-2 text-[12.5px] font-medium text-[#E5C07B] transition hover:bg-[#282420] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${embeddingAll ? 'animate-spin' : ''}`} />
          {embeddingAll ? 'Embedding Vectors...' : 'Pre-Embed All Docs'}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.25fr_0.9fr]">
        {/* Document List */}
        <div className="space-y-3">
          {docs.map((doc) => (
            <div
              key={doc.id}
              className="rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-4 transition hover:border-[#E5C07B]/30"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[13.5px] font-semibold text-[#F5F2EB]">{doc.title}</h3>
                    <span className="rounded-full border border-[rgba(255,245,230,0.08)] bg-[#080706] px-2 py-0.5 font-mono text-[10px] text-[#A8A095]">
                      {doc.category}
                    </span>
                    {doc.sourceType === 'pdf' && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#D19A66]/35 bg-[#D19A66]/15 px-2 py-0.5 font-mono text-[10px] text-[#D19A66]">
                        <FileText className="h-2.5 w-2.5" />
                        PDF{doc.chunkCount && doc.chunkCount > 1 ? ` · ${doc.chunkCount} chunks` : ''}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] ${doc.embedded
                      ? 'border border-[#7EC699]/30 bg-[#7EC699]/15 text-[#7EC699]'
                      : 'border border-[rgba(255,245,230,0.08)] bg-[#1E1B18] text-[#A8A095]'
                      }`}
                  >
                    <Database className="h-2.5 w-2.5" />
                    {doc.embedded ? 'EMBEDDED' : 'LAZY'}
                  </span>
                  <button
                    onClick={() => handleDelete(doc.id)}
                    className="rounded-lg p-1.5 text-[#6B645C] transition hover:bg-[#E06C75]/15 hover:text-[#E06C75]"
                    title="Delete document"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap text-[12px] leading-relaxed text-[#A8A095]">
                {doc.content}
              </p>
            </div>
          ))}
        </div>

        {/* Add Custom Document */}
        <form
          onSubmit={handleAdd}
          className="h-fit space-y-3.5 rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-5"
        >
          <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#F5F2EB]">
            <Plus className="h-4 w-4 text-[#E5C07B]" />
            Add Live Knowledge Document
          </div>
          <p className="text-[11.5px] text-[#6B645C]">
            Upload a PDF or paste text below. New documents are immediately embedded via Gemini
            Embedding 001 and discoverable by the RAG node.
          </p>

          <input
            ref={pdfInputRef}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            className="hidden"
            onChange={(e) => handlePdfUpload(e.target.files)}
          />

          <button
            type="button"
            onClick={() => pdfInputRef.current?.click()}
            disabled={uploadingPdf}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#D19A66]/45 bg-[#D19A66]/10 px-3 py-2.5 text-[12.5px] font-medium text-[#D19A66] transition hover:border-[#E5C07B]/60 hover:bg-[#D19A66]/18 disabled:opacity-50"
          >
            <Upload className={`h-3.5 w-3.5 ${uploadingPdf ? 'animate-bounce' : ''}`} />
            {uploadingPdf ? 'Extracting & Embedding PDF...' : 'Upload PDF(s) to Knowledge'}
          </button>

          {pdfError && (
            <div className="rounded-xl border border-[#E06C75]/35 bg-[#E06C75]/10 px-3 py-2 text-[11.5px] text-[#E06C75]">
              {pdfError}
            </div>
          )}

          {pdfSuccess && (
            <div className="rounded-xl border border-[#7EC699]/35 bg-[#7EC699]/10 px-3 py-2 text-[11.5px] text-[#7EC699]">
              {pdfSuccess}
            </div>
          )}

          <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase text-[#6B645C]">
            <span className="h-px flex-1 bg-[rgba(255,245,230,0.08)]" />
            <span>or paste text</span>
            <span className="h-px flex-1 bg-[rgba(255,245,230,0.08)]" />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11.5px] text-[#A8A095]">Title</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Q4 Cloud Failover SLA"
              className="w-full rounded-xl border border-[rgba(255,245,230,0.09)] bg-[#080706] px-3 py-2 text-[12.5px] text-[#F5F2EB] placeholder-[#6B645C] outline-none focus:border-[#E5C07B]/55"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11.5px] text-[#A8A095]">Category</label>
            <input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-[rgba(255,245,230,0.09)] bg-[#080706] px-3 py-2 text-[12.5px] text-[#F5F2EB] outline-none focus:border-[#E5C07B]/55"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11.5px] text-[#A8A095]">Knowledge Content</label>
            <textarea
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Paste internal policy, architecture specs, or factual rules..."
              className="w-full rounded-xl border border-[rgba(255,245,230,0.09)] bg-[#080706] px-3 py-2 text-[12.5px] text-[#F5F2EB] placeholder-[#6B645C] outline-none focus:border-[#E5C07B]/55"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !title.trim() || !content.trim()}
            className="btn-champagne w-full rounded-full py-2.5 text-[12.5px] disabled:opacity-50"
          >
            {submitting ? 'Embedding & Indexing...' : 'Embed & Add to Vector Store'}
          </button>
        </form>
      </div>
    </div>
  );
};
