import { useLoaderData } from "@tanstack/react-router";
export function usePageData<T>() {
  const data: unknown = useLoaderData({ strict: false });
  return data as T;
}
