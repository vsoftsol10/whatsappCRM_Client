import { create } from "zustand";
import {
  getConversations,
  getConversationById,
  createConversation,
  updateConversationStatus,
  toggleConversationBot,
  markConversationAsRead,
  markConversationAsUnread,
  clearConversationMessages,
  deleteConversation,
} from "../api/conversationApi";

// Id of the newest fetchConversations() call (older answers are ignored)
let latestListFetchId = 0;

// How many chats one page holds, and the most a background refresh reloads
const CONVERSATION_PAGE_SIZE = 30;
const CONVERSATION_REFRESH_MAX = 200;

// Turns the page's list settings into API parameters
const buildListParams = (query, extra = {}) => ({
  limit: CONVERSATION_PAGE_SIZE,
  channel: query.channel || undefined,
  search: query.search || undefined,
  unread: query.unread ? "true" : undefined,
  ...extra,
});

// Keeps the "unread chats" number in step with local changes
const unreadDelta = (state, delta) =>
  state.unreadTotal === null || state.unreadTotal === undefined
    ? {}
    : { unreadTotal: Math.max(0, state.unreadTotal + delta) };

const useConversationStore = create((set, get) => ({
  conversations: [],
  conversation: null,
  loading: false,

  // PAGING
  // listQuery = what the open page asked for ({ channel, search, unread }).
  // null = load every conversation (Facebook / Instagram inbox).
  // undefined = no page has asked for the list yet (nothing to refresh)
  listQuery: undefined,
  hasMore: false,
  nextCursor: null,
  loadingMore: false,
  total: 0,
  unreadTotal: null,

  // ADD THESE
  selectedConversation: null,

  setSelectedConversation: (conversation) => {
    set({
      selectedConversation: conversation,
    });
  },

  loading: false,


  // GET CONVERSATIONS
  //   fetchConversations({ channel, search, unread }) -> first page of that list
  //   fetchConversations(null)                        -> every conversation
  //   fetchConversations()                            -> refresh the current list
  //                                                      (keeps what is already loaded)
  fetchConversations: async (query) => {
    // No page is showing the list yet, so there is nothing to refresh
    if (query === undefined && get().listQuery === undefined) return;

    const requestId = ++latestListFetchId;

    try {
      // A list given by the page replaces the saved one
      if (query !== undefined) {
        set({ listQuery: query });
      }

      const activeQuery = query === undefined ? get().listQuery : query;

      set({ loading: true });

      let params = {};

      if (activeQuery) {
        // A refresh reloads as many chats as are already shown, so
        // "Load more" is never lost when a new message arrives.
        const shown = query === undefined ? get().conversations.length : 0;

        params = buildListParams(activeQuery, {
          limit: Math.min(
            Math.max(CONVERSATION_PAGE_SIZE, shown),
            CONVERSATION_REFRESH_MAX
          ),
        });
      }

      const data = await getConversations(params);

      // A newer request was started meanwhile - ignore this old answer
      if (requestId !== latestListFetchId) return;

      const paging = data.pagination;

      set({
        conversations: data.conversations,
        hasMore: paging?.hasMore ?? false,
        nextCursor: paging?.nextCursor ?? null,
        total: paging?.total ?? data.conversations.length,
        unreadTotal: paging?.unreadTotal ?? null,
        loadingMore: false,
        loading: false,
      });
    } catch (error) {
      console.error(error);
      if (requestId === latestListFetchId) set({ loading: false });
    }
  },

  // LOAD MORE (next page of older chats)
  fetchMoreConversations: async () => {
    const { listQuery, hasMore, nextCursor, loadingMore } = get();

    if (!listQuery || !hasMore || !nextCursor || loadingMore) return;

    // If the list is refreshed meanwhile, this answer is out of date
    const requestId = latestListFetchId;

    set({ loadingMore: true });

    try {
      const data = await getConversations(
        buildListParams(listQuery, {
          beforeUpdatedAt: nextCursor.updatedAt,
          beforeId: nextCursor.id,
        })
      );

      if (requestId !== latestListFetchId) {
        set({ loadingMore: false });
        return;
      }

      set((state) => {
        const have = new Set(state.conversations.map((item) => item.id));
        const older = data.conversations.filter((item) => !have.has(item.id));

        return {
          conversations: [...state.conversations, ...older],
          hasMore: data.pagination?.hasMore ?? false,
          nextCursor: data.pagination?.nextCursor ?? null,
          loadingMore: false,
        };
      });
    } catch (error) {
      console.error(error);
      set({ loadingMore: false });
    }
  },

  // REAL-TIME: a message arrived for a conversation we already have in the
  // list. Update that ONE row (preview, time, unread) and move it to the
  // top, instead of downloading the whole list again.
  // Returns false when the conversation is not in the list yet (new chat),
  // so the caller can load the list.
  applyIncomingMessage: (conversationId, message) => {
    let found = false;

    set((state) => {
      const existing = state.conversations.find(
        (conversation) => conversation.id === conversationId
      );

      if (!existing) return state;

      found = true;

      const isOpen = state.selectedConversation?.id === conversationId;

      const updated = {
        ...existing,
        lastMessage: message.content,
        updatedAt: message.createdAt || new Date().toISOString(),
        unreadCount:
          message.sender === "CUSTOMER" && !isOpen
            ? (existing.unreadCount || 0) + 1
            : existing.unreadCount,
      };

      const becameUnread =
        !(existing.unreadCount > 0) && updated.unreadCount > 0;

      return {
        conversations: [
          updated,
          ...state.conversations.filter(
            (conversation) => conversation.id !== conversationId
          ),
        ],
        ...(becameUnread ? unreadDelta(state, 1) : {}),
      };
    });

    return found;
  },

  // GET CONVERSATION BY ID
  fetchConversationById: async (id) => {
    try {
      set({ loading: true });

      const data = await getConversationById(id);

      set({
        conversation: data.conversation,
        loading: false,
      });
    } catch (error) {
      console.error(error);
      set({ loading: false });
    }
  },

  // CREATE CONVERSATION
  addConversation: async (conversationData) => {
    try {
      const data = await createConversation(conversationData);

      // set((state) => ({
      //   conversations: [...state.conversations, data.conversation],
      //}));
      return data.conversation;
    } catch (error) {
      console.error(error);
    }
  },

  // UPDATE STATUS
  editConversationStatus: async (id, status) => {
    try {
      await updateConversationStatus(id, status);

      set((state) => ({
        conversations: state.conversations.map((conversation) =>
          conversation.id === id
            ? { ...conversation, status }
            : conversation
        ),
      }));
    } catch (error) {
      console.error(error);
    }
  },

  // TOGGLE BOT (AI AUTO-REPLY)
  toggleBot: async (id, botEnabled) => {
    try {
      const data = await toggleConversationBot(id, botEnabled);

      set((state) => ({
        conversations: state.conversations.map((conversation) =>
          conversation.id === id
            ? { ...conversation, botEnabled }
            : conversation
        ),
        selectedConversation:
          state.selectedConversation?.id === id
            ? { ...state.selectedConversation, botEnabled }
            : state.selectedConversation,
      }));

      return data.conversation;
    } catch (error) {
      console.error(error);
    }
  },

  // MARK AS READ
  markAsRead: async (id) => {
    try {
      await markConversationAsRead(id);

      set((state) => {
        const before = state.conversations.find(
          (conversation) => conversation.id === id
        );

        return {
          conversations: state.conversations.map((conversation) =>
            conversation.id === id
              ? {
                  ...conversation,
                  unreadCount: 0,
                }
              : conversation
          ),
          ...(before?.unreadCount > 0 ? unreadDelta(state, -1) : {}),
        };
      });
    } catch (error) {
      console.error(error);
    }
  },

  // MARK AS UNREAD
  markAsUnread: async (id) => {
    try {
      await markConversationAsUnread(id);

      set((state) => {
        const before = state.conversations.find(
          (conversation) => conversation.id === id
        );

        return {
          conversations: state.conversations.map((conversation) =>
            conversation.id === id
              ? {
                  ...conversation,
                  unreadCount: 1,
                }
              : conversation
          ),
          ...(before && !(before.unreadCount > 0) ? unreadDelta(state, 1) : {}),
        };
      });
    } catch (error) {
      console.error(error);
    }
  },

  // CLEAR CHAT
  clearChat: async (id) => {
    try {
      await clearConversationMessages(id);

      set((state) => ({
        conversations: state.conversations.map((conversation) =>
          conversation.id === id
            ? { ...conversation, lastMessage: "" }
            : conversation
        ),
      }));
    } catch (error) {
      console.error(error);
    }
  },

  // DELETE
  removeConversation: async (id) => {
    try {
      await deleteConversation(id);

      set((state) => {
        const before = state.conversations.find(
          (conversation) => conversation.id === id
        );

        return {
          conversations: state.conversations.filter(
            (conversation) => conversation.id !== id
          ),
          total: Math.max(0, (state.total || 0) - (before ? 1 : 0)),
          ...(before?.unreadCount > 0 ? unreadDelta(state, -1) : {}),
        };
      });
    } catch (error) {
      console.error(error);
    }
  },
}));

export default useConversationStore;