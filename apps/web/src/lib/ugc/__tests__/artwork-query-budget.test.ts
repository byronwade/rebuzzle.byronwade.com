import { listOriginalPictogramCandidates } from "@/ai/puzzle-agent/visual/original-pictograms";
import { getCollection } from "@/db/mongodb";
import { listApprovedOriginalArtwork } from "../original-artwork-catalog";

jest.mock("@/db/mongodb", () => ({ getCollection: jest.fn() }));

it("uses one bounded lookup for the entire Studio picker and skips reviews without approvals", async () => {
  const findOne = jest.fn().mockResolvedValue(null);
  const find = jest.fn(() => ({ toArray: async () => [] }));
  const collections: string[] = [];
  jest.mocked(getCollection).mockImplementation((name: string) => {
    collections.push(name);
    return { find, findOne } as never;
  });

  await expect(listApprovedOriginalArtwork()).resolves.toEqual([]);
  expect(findOne.mock.calls.length + find.mock.calls.length).toBe(1);
  expect(collections).toEqual(["originalArtworkPromotions"]);
  expect(find).toHaveBeenCalledWith(
    expect.objectContaining({
      _id: { $in: listOriginalPictogramCandidates().map((asset) => asset.assetId) },
      status: "approved",
    }),
    { projection: { auditHistory: 0 } }
  );
});
