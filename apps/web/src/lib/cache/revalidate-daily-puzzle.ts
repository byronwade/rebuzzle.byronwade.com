import { invalidateActiveBoard } from "@/server/active-board-cache";
import { revalidateTag } from "@/server/cache";
export function revalidateDailyPuzzle(dateString?: string): void {
  revalidateTag("daily-puzzle");
  invalidateActiveBoard(dateString);
  if (dateString) revalidateTag(`daily-puzzle-${dateString}`);
}
