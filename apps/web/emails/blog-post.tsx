import { Button, Heading, Img, Section, Text } from "@react-email/components";
import { BaseEmail } from "./components/base-email";
import { styles } from "./components/theme";

interface BlogPostEmailProps {
  username?: string;
  postTitle: string;
  postExcerpt: string;
  postUrl: string;
  authorName?: string;
  featuredImageUrl?: string;
  unsubscribeUrl?: string;
}

export function BlogPostEmail({
  username,
  postTitle,
  postExcerpt,
  postUrl,
  authorName,
  featuredImageUrl,
  unsubscribeUrl,
}: BlogPostEmailProps) {
  return (
    <BaseEmail preview={postExcerpt || postTitle} unsubscribeUrl={unsubscribeUrl}>
      <Heading style={styles.h1}>{postTitle}</Heading>

      <Text style={styles.p}>
        {username ? `${username}, there’s` : "There’s"} a new post
        {authorName ? ` from ${authorName}` : ""} on the Rebuzzle blog.
      </Text>

      {featuredImageUrl ? (
        <Img alt="" src={featuredImageUrl} style={imageStyle} width="504" />
      ) : null}

      {postExcerpt ? <Text style={styles.p}>{postExcerpt}</Text> : null}

      <Section style={styles.ctaWrap}>
        <Button href={postUrl} style={styles.cta}>
          Read the post
        </Button>
      </Section>
    </BaseEmail>
  );
}

const imageStyle = {
  maxWidth: "100%",
  height: "auto",
  margin: "0 0 16px",
  borderRadius: "14px",
};
