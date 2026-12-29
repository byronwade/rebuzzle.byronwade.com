import { Body, Container, Head, Html, Preview, Section } from "@react-email/components";
import type { ReactNode } from "react";
import { EmailFooter } from "./email-footer";
import { EmailHeader } from "./email-header";
import { styles } from "./theme";

interface BaseEmailProps {
  children: ReactNode;
  /** The line an inbox shows after the subject. */
  preview: string;
  /** Leave it out of account mail, which can't be turned off. */
  unsubscribeUrl?: string;
}

const FONT_HREF =
  "https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&display=swap";

export function BaseEmail({ children, preview, unsubscribeUrl }: BaseEmailProps) {
  return (
    <Html lang="en">
      <Head>
        <link href={FONT_HREF} rel="stylesheet" />
      </Head>
      <Preview>{preview}</Preview>
      <Body style={styles.body}>
        <Section style={styles.outer}>
          <Container style={styles.container}>
            <EmailHeader />
            <Section style={styles.content}>{children}</Section>
            <EmailFooter unsubscribeUrl={unsubscribeUrl} />
          </Container>
        </Section>
      </Body>
    </Html>
  );
}
