
// Page title + "Add Ticket" (only admins can create tickets).
function TicketHeader({ canCreate, onAdd }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="crm-title">Tickets</h1>

        <p className="crm-subtitle">Manage customer support tickets</p>
      </div>

      {canCreate && (
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex h-12 items-center justify-center rounded-xl bg-green-500 px-6 text-sm font-semibold text-white transition hover:bg-green-600"
        >
          + Add Ticket
        </button>
      )}
    </div>
  );
}

export default TicketHeader;
