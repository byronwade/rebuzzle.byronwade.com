import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
export const sessionLoader = createServerFn({ method: "GET" }).handler(async () => {
  const { getServerSession } = await import("@/lib/auth/get-server-session");
  return getServerSession();
});
export const homeLoader = createServerFn({ method: "GET" })
  .validator(
    z.object({
      params: z.record(z.string(), z.string().max(500)),
      search: z.record(z.string(), z.string().max(2000)),
    })
  )
  .handler(async ({ data }) => {
    const module = await import("@/server/page-data");
    return module.homeData(data);
  });
export const blogLoader = createServerFn({ method: "GET" })
  .validator(
    z.object({
      params: z.record(z.string(), z.string().max(500)),
      search: z.record(z.string(), z.string().max(2000)),
    })
  )
  .handler(async ({ data }) => {
    const module = await import("@/server/page-data");
    return module.blogData(data);
  });
export const blogPostLoader = createServerFn({ method: "GET" })
  .validator(
    z.object({
      params: z.record(z.string(), z.string().max(500)),
      search: z.record(z.string(), z.string().max(2000)),
    })
  )
  .handler(async ({ data }) => {
    const module = await import("@/server/page-data");
    return module.blogPostData(data);
  });
export const puzzleTypeLoader = createServerFn({ method: "GET" })
  .validator(
    z.object({
      params: z.record(z.string(), z.string().max(500)),
      search: z.record(z.string(), z.string().max(2000)),
    })
  )
  .handler(async ({ data }) => {
    const module = await import("@/server/page-data");
    return module.puzzleTypeData(data);
  });
export const communityLoader = createServerFn({ method: "GET" })
  .validator(
    z.object({
      params: z.record(z.string(), z.string().max(500)),
      search: z.record(z.string(), z.string().max(2000)),
    })
  )
  .handler(async ({ data }) => {
    const module = await import("@/server/page-data");
    return module.communityData(data);
  });
export const communityPuzzleLoader = createServerFn({ method: "GET" })
  .validator(
    z.object({
      params: z.record(z.string(), z.string().max(500)),
      search: z.record(z.string(), z.string().max(2000)),
    })
  )
  .handler(async ({ data }) => {
    const module = await import("@/server/page-data");
    return module.communityPuzzleData(data);
  });
export const creatorLoader = createServerFn({ method: "GET" })
  .validator(
    z.object({
      params: z.record(z.string(), z.string().max(500)),
      search: z.record(z.string(), z.string().max(2000)),
    })
  )
  .handler(async ({ data }) => {
    const module = await import("@/server/page-data");
    return module.creatorData(data);
  });
export const leaderboardLoader = createServerFn({ method: "GET" })
  .validator(
    z.object({
      params: z.record(z.string(), z.string().max(500)),
      search: z.record(z.string(), z.string().max(2000)),
    })
  )
  .handler(async ({ data }) => {
    const module = await import("@/server/page-data");
    return module.leaderboardData(data);
  });
export const gameOverLoader = createServerFn({ method: "GET" })
  .validator(
    z.object({
      params: z.record(z.string(), z.string().max(500)),
      search: z.record(z.string(), z.string().max(2000)),
    })
  )
  .handler(async ({ data }) => {
    const module = await import("@/server/page-data");
    return module.gameOverData(data);
  });
export const unsubscribeLoader = createServerFn({ method: "GET" })
  .validator(
    z.object({
      params: z.record(z.string(), z.string().max(500)),
      search: z.record(z.string(), z.string().max(2000)),
    })
  )
  .handler(async ({ data }) => {
    const module = await import("@/server/page-data");
    return module.unsubscribeData(data);
  });
