import { AsyncLocalStorage } from "node:async_hooks";
import type { Db, MongoClient } from "mongodb";
export type RequestScope = {
  client?: MongoClient;
  db?: Db;
  connectionPromise?: Promise<MongoClient>;
  indexesInitialized?: boolean;
  pending: Promise<unknown>[];
};
export const requestScope = new AsyncLocalStorage<RequestScope>();
export function after(task: () => void | Promise<void>) {
  const scope = requestScope.getStore();
  if (!scope) throw new Error("Background work requires a request scope");
  scope.pending.push(
    Promise.resolve()
      .then(task)
      .catch((error) => console.error("[background task]", error))
  );
}
