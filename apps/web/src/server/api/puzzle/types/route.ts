import { getAllPuzzleTypeConfigs, listPuzzleTypes } from "@/ai/config/puzzle-types";
import { buildCacheControl } from "@/lib/http/cache-headers";
import { HttpResponse } from "@/lib/http/response";

/**
 * API endpoint to list all available puzzle types
 *
 * Usage: GET /api/puzzle/types
 */
export async function GET() {
  try {
    const types = listPuzzleTypes();
    const configs = getAllPuzzleTypeConfigs();

    // Return types with their metadata
    const typesWithInfo = types.map((typeId) => {
      const config = configs[typeId];
      if (!config) {
        return {
          id: typeId,
          name: typeId,
          description: "Unknown puzzle type",
        };
      }
      return {
        id: typeId,
        name: config.name,
        description: config.description,
      };
    });

    return HttpResponse.json(
      {
        success: true,
        types: typesWithInfo,
        defaultType: process.env.DEFAULT_PUZZLE_TYPE || "rebus",
      },
      {
        headers: {
          "Cache-Control": buildCacheControl({
            public: true,
            maxAge: 3600,
            sMaxAge: 86400,
            staleWhileRevalidate: 3600,
          }),
        },
      }
    );
  } catch (error) {
    console.error("Error listing puzzle types:", error);
    return HttpResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
    );
  }
}
