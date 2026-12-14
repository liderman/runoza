import { ConversationDraftProvider } from "./conversation-drafts.tsx";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
export function createDataClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 10000, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });
}

// Per-tab CAPTCHA overrides scoped to one AppDataProvider lifetime.
// Cleared when the provider unmounts (user switch / logout). Not persisted.
export type BypassMap = {
  get(tabKey: string): boolean | undefined;
  set(tabKey: string, value: boolean): void;
};

const BypassContext = createContext<BypassMap | null>(null);

const NOOP_BYPASS: BypassMap = {
  get: () => undefined,
  set: () => {},
};

export function useBypassMap(): BypassMap {
  const ctx = useContext(BypassContext);
  return ctx ?? NOOP_BYPASS;
}

// Mount with an authentication-scope key. No cache persistence across accounts.
export function AppDataProvider({ children }: { children: ReactNode }) {
  const [client] = useState(createDataClient);
  const bypassStore = useRef(new Map<string, boolean>());
  const bypassMap: BypassMap = useRef({
    get: (id: string) => bypassStore.current.get(id),
    set: (id: string, value: boolean) => {
      bypassStore.current.set(id, value);
    },
  }).current;
  useEffect(
    () => () => {
      void client.cancelQueries();
      client.clear();
      bypassStore.current.clear();
    },
    [client],
  );
  return (
    <QueryClientProvider client={client}>
      <BypassContext.Provider value={bypassMap}>
        <ConversationDraftProvider>{children}</ConversationDraftProvider>
      </BypassContext.Provider>
    </QueryClientProvider>
  );
}

// Root navigation observers survive login, so their keys must include scope.
// Page observers instead live inside a keyed AppDataProvider and get a new client.
export function useScopedDataClient(scope: string) {
  const [client] = useState(createDataClient);
  useEffect(
    () => () => {
      const predicate = (query: { queryKey: readonly unknown[] }) =>
        query.queryKey[0] === scope;
      void client.cancelQueries({ predicate });
      client.removeQueries({ predicate });
    },
    [client, scope],
  );
  return client;
}
