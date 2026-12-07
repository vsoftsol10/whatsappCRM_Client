import { Fragment, useLayoutEffect, useRef } from "react";
import MessageBubble from "./MessageBubble";
import useMessageStore from "../../store/messageStore";

const DAY_MS = 24 * 60 * 60 * 1000;

// Midnight (local time) of the day a date falls on
const startOfDay = (date) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

// WhatsApp style label: Today / Yesterday / Sunday / 12 Sep 2026
const getDayLabel = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const daysAgo = Math.round(
    (startOfDay(new Date()) - startOfDay(date)) / DAY_MS
  );

  if (daysAgo <= 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  if (daysAgo < 7) {
    return date.toLocaleDateString([], { weekday: "long" });
  }

  return date.toLocaleDateString([], {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

function DateSeparator({ label }) {
  return (
    <div className="my-2 flex justify-center">
      <span className="rounded-lg bg-white/90 px-3 py-1 text-xs font-medium text-gray-600 shadow-sm">
        {label}
      </span>
    </div>
  );
}

function MessageList({ messages, loading = false }) {
  const bottomRef = useRef(null);
  const containerRef = useRef(null);

  // Older messages (loaded on request, newest ones are loaded first)
  const hasMore = useMessageStore((state) => state.hasMore);
  const loadingOlder = useMessageStore((state) => state.loadingOlder);
  const messagesConversationId = useMessageStore(
    (state) => state.messagesConversationId
  );
  const fetchOlderMessages = useMessageStore(
    (state) => state.fetchOlderMessages
  );

  // What the list looked like after the last update
  const lastView = useRef({ first: null, last: null, length: 0, height: 0 });

  const handleLoadOlder = () => {
    // Remember how tall the list is, to keep the reader's place afterwards
    lastView.current.height = containerRef.current?.scrollHeight || 0;
    fetchOlderMessages(messagesConversationId);
  };

  useLayoutEffect(() => {
    const el = containerRef.current;
    const first = messages?.[0]?.id ?? null;
    const last = messages?.[messages.length - 1]?.id ?? null;
    const before = lastView.current;

    // Older messages were added at the TOP of the same chat:
    // stay where the reader was instead of jumping to the bottom.
    const olderAdded =
      !!el &&
      before.first !== null &&
      first !== before.first &&
      last === before.last &&
      (messages?.length || 0) > before.length;

    if (olderAdded) {
      el.scrollTop += el.scrollHeight - before.height;
    } else {
      // Auto-scroll to latest message
      bottomRef.current?.scrollIntoView({
        behavior: "smooth",
      });
    }

    lastView.current = {
      first,
      last,
      length: messages?.length || 0,
      height: el?.scrollHeight || 0,
    };
  }, [messages]);


  // Show a spinner while the chat loads (instead of flashing "No messages yet")
  if (loading && (!messages || messages.length === 0)) {
    return (
      <div className="flex h-full flex-1 items-center justify-center bg-[#efeae2]">
        <div
          role="status"
          aria-label="Loading messages"
          className="h-8 w-8 animate-spin rounded-full border-4 border-white border-t-[#22C55E]"
        />
      </div>
    );
  }

  if (!messages || messages.length === 0) {
    return (
      <div className="flex h-full flex-1 items-center justify-center bg-[#efeae2] px-4">
        <div className="rounded-xl bg-white px-5 py-3 shadow-sm">
          <p className="text-center text-sm text-gray-500">
            No messages yet
          </p>
        </div>
      </div>
    );
  }

  let lastDayKey = null;

  return (
    <div
      ref={containerRef}
      className="
        flex
        h-full
        flex-col
        gap-2
        overflow-y-auto
        bg-[#efeae2]
        px-2
        py-3
        sm:px-4
        sm:py-6
      "
    >
      {/* Older messages */}
      {hasMore && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={handleLoadOlder}
            disabled={loadingOlder}
            className="rounded-full bg-white/90 px-4 py-1.5 text-xs font-semibold text-gray-600 shadow-sm transition hover:bg-white disabled:opacity-60"
          >
            {loadingOlder ? "Loading..." : "Load older messages"}
          </button>
        </div>
      )}

      {messages.map((message) => {
        const dayKey = startOfDay(message.createdAt);
        const showSeparator = dayKey !== lastDayKey && !Number.isNaN(dayKey);
        lastDayKey = dayKey;

        return (
          <Fragment key={message.id}>
            {showSeparator && (
              <DateSeparator label={getDayLabel(message.createdAt)} />
            )}
            <MessageBubble message={message} />
          </Fragment>
        );
      })}

      {/* Auto-scroll target */}
      <div ref={bottomRef} />
    </div>
  );
}

export default MessageList;