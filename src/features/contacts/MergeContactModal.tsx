import { useState } from 'react';
import toast from 'react-hot-toast';
import { Button, Modal } from '@/components/common';
import { errorMessage } from '@/services/api';
import { contactsApi } from '@/services/crm';
import type { Contact } from '@/types';
import { fullName } from '@/utils/format';
import { ContactPicker, type PickedContact } from '../deals/ContactPicker';

export function MergeContactModal({ contact, onClose, onMerged }: { contact: Contact; onClose: () => void; onMerged: () => void }) {
  const [dup, setDup] = useState<PickedContact | null>(null);
  const [busy, setBusy] = useState(false);
  const same = dup?.id === contact.id;
  const merge = async () => {
    if (!dup) return;
    setBusy(true);
    try {
      await contactsApi.merge(contact.id, dup.id);
      toast.success('Contacts merged');
      onMerged();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      busy={busy}
      title="Merge a duplicate"
      description={`${fullName(contact)} is kept.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={merge} loading={busy} disabled={!dup || same}>
            Merge
          </Button>
        </>
      }
    >
      <div className="min-h-72 space-y-4">
        <ContactPicker label="Duplicate contact" value={dup} onChange={setDup} error={same ? 'Choose a different contact' : undefined} />
        <p className="text-[13px] text-muted">
          Its deals, leads, tasks, notes, files and activity move to {fullName(contact)}. Empty fields are filled in. The duplicate goes to the recycle bin; restoring it later does not move the records back.
        </p>
      </div>
    </Modal>
  );
}
