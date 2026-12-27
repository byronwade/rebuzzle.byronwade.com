import type { ImgHTMLAttributes } from "react";

type Props = ImgHTMLAttributes<HTMLImageElement> & {
  fill?: boolean;
  priority?: boolean;
  unoptimized?: boolean;
};

export default function Image({
  fill,
  priority,
  unoptimized: _unoptimized,
  style,
  alt,
  ...props
}: Props) {
  return (
    <img
      {...props}
      alt={alt ?? ""}
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
      loading={priority ? "eager" : "lazy"}
      style={
        fill ? { position: "absolute", width: "100%", height: "100%", inset: 0, ...style } : style
      }
    />
  );
}
