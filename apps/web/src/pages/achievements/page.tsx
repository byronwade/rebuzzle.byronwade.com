import Layout from "@/components/Layout";
import { PageHeader } from "@/components/PageHeader";
import { usePageData } from "@/lib/page-data";
import type { achievementsData } from "@/server/page-data";
import { Medals, MedalsUnavailable } from "./achievements-client";

export default function AchievementsPage() {
  const { player, progression } = usePageData<Awaited<ReturnType<typeof achievementsData>>>();
  return (
    <Layout>
      <div className="medals mx-auto max-w-4xl px-4 py-12 md:px-6 md:py-16">
        <PageHeader
          description="Your rank, your medals and what’s closest."
          eyebrow="Levels and achievements"
          title="Medals."
        />
        {progression ? <Medals player={player} progression={progression} /> : <MedalsUnavailable />}
      </div>
    </Layout>
  );
}
