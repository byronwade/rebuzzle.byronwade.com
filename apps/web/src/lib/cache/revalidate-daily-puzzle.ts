import { revalidateTag } from "@/server/cache";
export function revalidateDailyPuzzle(dateString?: string): void {
  revalidateTag("daily-puzzle");
  if (dateString) revalidateTag(`daily-puzzle-${dateString}`);
}
