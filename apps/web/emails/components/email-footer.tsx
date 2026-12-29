import { Link, Section, Text } from "@react-email/components";
import { Fragment } from "react";
import { appBaseUrl, colors } from "./theme";

/** Some mail apps drop margins on links, so real spaces keep them apart. */
const GAP = "\u00a0\u00a0\u00a0 ";

export function EmailFooter({ unsubscribeUrl }: { unsubscribeUrl?: string }) {
  const baseUrl = appBaseUrl();
  const links = [
    { label: "Play", href: baseUrl },
    { label: "Settings", href: `${baseUrl}/settings` },
    { label: "Privacy", href: `${baseUrl}/privacy` },
    { label: "Terms", href: `${baseUrl}/terms` },
    ...(unsubscribeUrl ? [{ label: "Unsubscribe", href: unsubscribeUrl }] : []),
  ];

  return (
    <Section style={footerStyle}>
      <Text style={textStyle}>One puzzle a day, at midnight where you are.</Text>
      <Text style={{ ...textStyle, marginTop: "6px" }}>
        {links.map(({ label, href }, index) => (
          <Fragment key={label}>
            {index > 0 ? GAP : null}
            <Link href={href} style={linkStyle}>
              {label}
            </Link>
          </Fragment>
        ))}
      </Text>
    </Section>
  );
}

const footerStyle = {
  backgroundColor: colors.canvas,
  borderTop: `2px solid ${colors.line}`,
  padding: "18px 28px 20px",
};

const textStyle = {
  margin: "0",
  fontSize: "13px",
  lineHeight: "1.7",
  color: colors.muted,
};

const linkStyle = {
  color: colors.muted,
  textDecoration: "underline",
  textUnderlineOffset: "2px",
};
