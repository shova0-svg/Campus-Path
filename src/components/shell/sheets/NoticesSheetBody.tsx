import { NoticeView } from "@/components/sohoj/NoticeView";
import type { Notice } from "@/lib/notices";

interface Props {
  notices: Notice[];
  loading: boolean;
  error: string;
  onRefresh: () => void;
}

/**
 * The body of the notices sheet.
 *
 * It reuses the existing `NoticeView`, so the content and its logic are
 * unchanged — only the place it lives is different.
 */
export function NoticesSheetBody({ notices, loading, error, onRefresh }: Props) {
  return <NoticeView notices={notices} loading={loading} error={error} onRefresh={onRefresh} />;
}
