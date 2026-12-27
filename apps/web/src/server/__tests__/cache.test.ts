import { cachedPublicData, revalidateTag } from "../cache";

it("reads a newly published value immediately after a cache miss", async () => {
  const load = jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "published" });
  expect(await cachedPublicData("publication-test", 30, ["publication"], load)).toBeNull();
  expect(await cachedPublicData("publication-test", 30, ["publication"], load)).toEqual({
    id: "published",
  });
  expect(load).toHaveBeenCalledTimes(2);
});

it("clones cached data and invalidates settled values by tag", async () => {
  const load = jest.fn().mockResolvedValue({ title: "original" });
  const first = await cachedPublicData("clone-test", 30, ["clone"], load);
  first.title = "caller mutation";
  expect(await cachedPublicData("clone-test", 30, ["clone"], load)).toEqual({ title: "original" });
  expect(load).toHaveBeenCalledTimes(1);
  revalidateTag("clone");
  await cachedPublicData("clone-test", 30, ["clone"], load);
  expect(load).toHaveBeenCalledTimes(2);
});
