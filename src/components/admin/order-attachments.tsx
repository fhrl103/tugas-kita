import {
  Download,
  FileText,
  Image as ImageIcon,
  Paperclip,
} from "lucide-react";
import {
  attachmentLabel,
  formatFileSize,
} from "@/lib/attachments";
import type { OrderAttachment } from "@/lib/types";
import { focusRing } from "@/components/ui/styles";

function AttachmentIcon({ mime }: { mime: string }) {
  if (mime.startsWith("image/")) {
    return <ImageIcon className="h-4 w-4 shrink-0 text-slate-500" />;
  }
  if (mime === "application/pdf") {
    return <FileText className="h-4 w-4 shrink-0 text-rose-600" />;
  }
  return <FileText className="h-4 w-4 shrink-0 text-blue-600" />;
}

export function AdminOrderAttachments({
  orderId,
  attachments,
}: {
  orderId: string;
  attachments: OrderAttachment[];
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center gap-2">
        <Paperclip className="h-4 w-4 text-slate-500" />
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
          Lampiran
        </h2>
      </div>

      {attachments.length === 0 ? (
        <p className="mt-3 rounded-xl bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-500">
          Belum ada lampiran dari client.
        </p>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {attachments.map((attachment) => (
            <li
              key={attachment.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-3"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <AttachmentIcon mime={attachment.mime_type} />
                <div className="min-w-0">
                  <p
                    className="truncate text-sm font-medium text-slate-900"
                    title={attachment.name}
                  >
                    {attachment.name}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {attachmentLabel(attachment.mime_type)} ·{" "}
                    {formatFileSize(attachment.size)}
                  </p>
                </div>
              </div>

              <a
                href={`/admin/orders/${orderId}/attachments/${attachment.id}`}
                aria-label={`Unduh ${attachment.name}`}
                className={`inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${focusRing}`}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Unduh
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
