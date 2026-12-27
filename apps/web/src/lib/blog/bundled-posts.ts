/** Vite embeds every merged post in the Worker; no runtime filesystem. */
export const bundledPosts = import.meta.glob("../../../content/blog-posts/**/*.json", {
  eager: true,
  import: "default",
});
