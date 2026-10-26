import AdminNav from "@/components/admin-nav";
import { ImageCard, UploadForm } from "@/components/image-manager";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { requireSuperadmin } from "@/lib/auth";
import { getProfiles } from "@/lib/admin-data";
import { getImages } from "@/lib/platform-data";
import { displayName } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ImagesPage() {
  const { profile } = await requireSuperadmin();
  const [images, profiles] = await Promise.all([getImages(), getProfiles()]);

  const owners = new Map(profiles.map((row) => [row.id, displayName(row)]));
  const totalKb = images.reduce((sum, image) => sum + (image.size ?? 0), 0) / 1024;

  return (
    <>
      <AdminNav profile={profile} />
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="Images"
          title="Avatar bucket"
          description="Every file in the public `avatars` bucket — the profile photos members upload."
        />

        <Card
          title={`${images.length} files · ${Math.round(totalKb)} KB`}
          hint="Uploads land in a folder named after the uploading account, which is the convention the storage policies enforce."
          className="mb-6"
        >
          <UploadForm />
        </Card>

        {images.length === 0 ? (
          <EmptyState>No images in the bucket yet.</EmptyState>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {images.map((image) => (
              <ImageCard
                key={image.path}
                image={image}
                owner={
                  (image.owner && owners.get(image.owner)) ??
                  image.owner ??
                  "unknown"
                }
              />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
