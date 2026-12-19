import { MessageSquareText, Sparkles } from 'lucide-react';
import { EmptyState, PageHeader } from '@/components/common';
import { useAuth } from '@/hooks/useAuth';
import { AskCrmChat } from './AskCrmChat';

/** Ask Your CRM, full page. The same chat is also available from the floating button (AskCrmWidget). */
export default function AskCrmPage() {
  const { aiOn } = useAuth();
  if (!aiOn('ASK_CRM')) {
    return (
      <>
        <PageHeader title="Ask Your CRM" />
        <EmptyState
          className="card"
          icon={<MessageSquareText className="h-6 w-6" />}
          title="Ask Your CRM is turned off"
          description="An organization admin can turn it on in Settings → AI."
        />
      </>
    );
  }
  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-brand-600" /> Ask Your CRM
          </span>
        }
        description="Ask questions about the leads, contacts, deals, tasks and activity you can see. Answers come from your CRM data; the assistant cannot change anything."
      />
      <AskCrmChat />
    </>
  );
}
