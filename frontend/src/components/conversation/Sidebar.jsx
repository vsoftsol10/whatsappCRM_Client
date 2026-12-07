import { useEffect, useMemo, useRef, useState } from "react";
import { FaWhatsapp } from "react-icons/fa";
import ConversationCard from "./ConversationCard";
import SearchBar from "./SearchBar";
import { getConversationName } from "../../utils/conversationDisplay";

const pillBase =
  "whitespace-nowrap rounded-full px-5 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E]/60";

const pillState = (active) =>
  active
    ? "bg-[#22C55E] text-white"
    : "bg-[#DCFCE7] text-[#0F7A3A] hover:bg-[#BBF7D0]";

// The chat list (left column)
//
// Optional paging props (without them the list works as before):
//   totalCount / unreadTotal -> numbers for ALL matching chats on the server
//   hasMore, loadingMore, onLoadMore -> "Load more" for older chats
//   onQueryChange({ search, unread }) -> search / unread filter on the server
function Sidebar({
  title = "Chats",
  conversations = [],
  selectedConversation,
  setSelectedConversation,
  totalCount = null,
  unreadTotal = null,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  onQueryChange,
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [filter, setFilter] = useState("ALL");

  // Ask the server when the search or the Unread filter changes, so chats
  // that are not loaded yet are found too (waits until typing pauses).
  const firstRun = useRef(true);

  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return undefined;
    }

    if (!onQueryChange) return undefined;

    const timer = setTimeout(() => {
      onQueryChange({
        search: searchTerm.trim(),
        unread: filter === "UNREAD",
      });
    }, 350);

    return () => clearTimeout(timer);
  }, [searchTerm, filter, onQueryChange]);

  const localUnreadChats = useMemo(
    () => conversations.filter((c) => c.unreadCount > 0).length,
    [conversations]
  );

  const unreadChats = unreadTotal ?? localUnreadChats;

  const filteredConversations = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    return conversations.filter((conversation) => {
      if (filter === "UNREAD" && !(conversation.unreadCount > 0)) return false;
      if (!term) return true;

      // Search the name and the phone number
      return (
        getConversationName(conversation).toLowerCase().includes(term) ||
        String(conversation.phone || "").toLowerCase().includes(term) ||
        String(conversation.customer?.phone || "").toLowerCase().includes(term)
      );
    });
  }, [conversations, searchTerm, filter]);

  const count = totalCount ?? filteredConversations.length;

  // Load the next page of chats when the list is scrolled near its end
  const handleListScroll = (event) => {
    if (!hasMore || loadingMore || !onLoadMore) return;

    const el = event.currentTarget;

    if (el.scrollHeight - el.scrollTop - el.clientHeight < 200) {
      onLoadMore();
    }
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 px-4 pb-4 pt-5">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">{title}</h2>
          <p className="mt-1 text-sm text-gray-600">
            {count} Conversation{count !== 1 ? "s" : ""}
          </p>
        </div>

        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-100 text-[#22C55E]"
          aria-hidden="true"
        >
          <FaWhatsapp size={22} />
        </span>
      </div>

      <SearchBar searchTerm={searchTerm} setSearchTerm={setSearchTerm} />

      {/* Filters */}
      <div className="flex gap-3 overflow-x-auto border-b border-gray-200 px-4 pb-4">
        <button
          type="button"
          aria-pressed={filter === "ALL"}
          onClick={() => setFilter("ALL")}
          className={`${pillBase} ${pillState(filter === "ALL")}`}
        >
          All
        </button>

        <button
          type="button"
          aria-pressed={filter === "UNREAD"}
          onClick={() => setFilter("UNREAD")}
          className={`${pillBase} ${pillState(filter === "UNREAD")}`}
        >
          Unread{unreadChats > 0 ? ` ${unreadChats}` : ""}
        </button>
      </div>

      {/* Conversation list */}
      <div
        className="min-h-0 flex-1 overflow-y-auto"
        onScroll={handleListScroll}
      >
        {filteredConversations.length > 0 ? (
          filteredConversations.map((conversation) => (
            <ConversationCard
              key={conversation.id}
              conversation={conversation}
              isSelected={selectedConversation?.id === conversation.id}
              onSelect={setSelectedConversation}
            />
          ))
        ) : (
          <div className="flex h-full items-center justify-center p-6">
            <p className="text-center text-sm text-gray-500">
              {conversations.length === 0
                ? "No conversations yet. New chats will appear here."
                : "No chats match your search."}
            </p>
          </div>
        )}

        {/* Older chats (next page) */}
        {hasMore && onLoadMore && (
          <div className="flex justify-center p-3">
            <button
              type="button"
              onClick={onLoadMore}
              disabled={loadingMore}
              className="rounded-full bg-[#DCFCE7] px-5 py-2 text-sm font-semibold text-[#0F7A3A] transition hover:bg-[#BBF7D0] disabled:opacity-60"
            >
              {loadingMore ? "Loading..." : "Load more chats"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default Sidebar;