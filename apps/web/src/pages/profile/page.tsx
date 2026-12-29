"use client";

import { useAuth } from "@/components/AuthProvider";
import Layout from "@/components/Layout";
import { PageHeader } from "@/components/PageHeader";
import { ContentPageSkeleton } from "@/components/page-skeletons";
import { StartCard } from "@/components/progression/rank-card-client";
import { rankForLevel } from "@/lib/progression/levels";
import { Profile } from "./profile-client";

export default function ProfilePage() {
  const { user, isLoading } = useAuth();
  return (
    <Layout>
      {isLoading ? (
        <ContentPageSkeleton />
      ) : (
        <div className="medals mx-auto max-w-4xl px-4 py-12 md:px-6 md:py-16">
          {user ? (
            <Profile key={user.id} user={user} />
          ) : (
            <>
              <PageHeader
                description="Once you’ve played, your rank, streak and history live here."
                eyebrow="Profile"
                title="Your profile."
              />
              <StartCard rank={rankForLevel(1)} />
            </>
          )}
        </div>
      )}
    </Layout>
  );
}
