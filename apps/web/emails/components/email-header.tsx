import { Img, Link, Section } from "@react-email/components";
import { appBaseUrl, colors, fonts } from "./theme";

/** Eve and the name, as in the site's header. */
export function EmailHeader() {
  const baseUrl = appBaseUrl();

  return (
    <Section style={headerStyle}>
      <Link href={baseUrl} style={linkStyle}>
        <Img alt="" height="36" src={`${baseUrl}/icon-192x192.png`} style={eveStyle} width="36" />
        <span style={nameStyle}>Rebuzzle</span>
      </Link>
    </Section>
  );
}

const headerStyle = {
  padding: "24px 28px 0",
};

const linkStyle = {
  textDecoration: "none",
  color: colors.ink,
};

const eveStyle = {
  display: "inline-block",
  verticalAlign: "middle" as const,
};

const nameStyle = {
  paddingLeft: "10px",
  verticalAlign: "middle" as const,
  fontFamily: fonts.display,
  fontSize: "20px",
  fontWeight: "800" as const,
  letterSpacing: "-0.03em",
  color: colors.ink,
};
