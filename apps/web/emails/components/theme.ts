/**
 * The game's look (globals.css) in the plain styles mail apps understand. Raised edges are thick
 * bottom borders, because many of them drop shadows.
 */

export const colors = {
  /** `--background` */
  canvas: "#f7f4ee",
  /** `--card` */
  paper: "#ffffff",
  ink: "#171717",
  /** `--play-outline` */
  outline: "#252a3c",
  /** `--play-blue`, and the edge under it */
  blue: "#264fc5",
  blueEdge: "#142976",
  /** `--play-tint` */
  tint: "#ecf0ff",
  muted: "#5f5f5f",
  line: "#e6e1d6",
  dangerBg: "#fff1f1",
  dangerInk: "#b30000",
} as const;

export const fonts = {
  display: '"Arial Rounded MT Bold", Inter, ui-sans-serif, system-ui, -apple-system, sans-serif',
  sans: 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace',
} as const;

export function appBaseUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL || "https://rebuzzle.byronwade.com";
}

export const styles = {
  body: {
    backgroundColor: colors.canvas,
    fontFamily: fonts.sans,
    margin: "0",
    padding: "0",
    color: colors.ink,
    WebkitFontSmoothing: "antialiased" as const,
  },
  outer: {
    backgroundColor: colors.canvas,
    padding: "32px 16px",
  },
  container: {
    backgroundColor: colors.paper,
    margin: "0 auto",
    maxWidth: "560px",
    borderRadius: "20px",
    border: `2px solid ${colors.outline}`,
    borderBottomWidth: "6px",
    overflow: "hidden" as const,
  },
  content: {
    padding: "28px 28px 24px",
  },
  h1: {
    margin: "0 0 14px",
    fontFamily: fonts.display,
    fontSize: "32px",
    fontWeight: "800" as const,
    lineHeight: "1.12",
    letterSpacing: "-0.035em",
    color: colors.ink,
  },
  h2: {
    margin: "0 0 8px",
    fontSize: "16px",
    fontWeight: "600" as const,
    lineHeight: "1.4",
    color: colors.ink,
  },
  p: {
    margin: "0 0 16px",
    fontSize: "16px",
    lineHeight: "1.6",
    color: colors.muted,
  },
  pSmall: {
    margin: "0 0 10px",
    fontSize: "14px",
    lineHeight: "1.6",
    color: colors.muted,
  },
  ctaWrap: {
    margin: "24px 0 12px",
  },
  /** The site's `.play-cta` */
  cta: {
    backgroundColor: colors.blue,
    color: colors.paper,
    padding: "14px 26px 12px",
    borderRadius: "14px",
    borderBottom: `4px solid ${colors.blueEdge}`,
    textDecoration: "none",
    fontWeight: "600" as const,
    fontSize: "16px",
    display: "inline-block",
    lineHeight: "1.25",
  },
  panel: {
    backgroundColor: colors.canvas,
    borderRadius: "14px",
    padding: "16px 20px",
    margin: "20px 0",
  },
  panelDanger: {
    backgroundColor: colors.dangerBg,
    borderRadius: "14px",
    padding: "16px 20px",
    margin: "20px 0",
  },
  link: {
    color: colors.blue,
    textDecoration: "underline",
    textUnderlineOffset: "2px",
  },
} as const;
