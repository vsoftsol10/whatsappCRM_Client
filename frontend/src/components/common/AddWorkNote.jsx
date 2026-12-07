import { useState } from "react";
import { StickyNote } from "lucide-react";
import toast from "react-hot-toast";

export default function AddWorkNote({ entityId, addNote, onAdded }) {
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleAdd = async () => {
    if (!note.trim()) {
      toast.error("Note cannot be empty");
      return;
    }

    if (!entityId) return;

    try {
      setSubmitting(true);

      await addNote(entityId, note.trim());

      setNote("");

      toast.success("Work note added");

      if (onAdded) {
        await onAdded();
      }
    } catch (error) {
      console.error(error);

      toast.error(
        error?.response?.data?.message || "Failed to add work note"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <StickyNote size={16} className="text-[#128C7E]" />
        <h3 className="font-semibold text-gray-800">Work Note</h3>
      </div>

      <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
        <textarea
          rows="2"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Add Note..."
          className="w-full resize-none rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#25D366]"
        />

        <div className="mt-2 flex justify-end">
          <button
            type="button"
            disabled={submitting}
            onClick={handleAdd}
            className="crm-primary-button px-4 py-2 text-sm"
          >
            {submitting ? "Adding..." : "Add"}
          </button>
        </div>
      </div>
    </div>
  );
}