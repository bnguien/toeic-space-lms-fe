import { KeyRound, RefreshCw } from "lucide-react";
import { BarActions, BarTitle, SpacePage } from "@/shared/components/Space";
import { Button, ButtonLink, EmptyState } from "@/shared/components/ui";
import { useCurrentUser } from "@/modules/auth";
import {
  getProfileErrorMessage,
  ProfileForm,
  ProfileInfoCard,
  ProfileSkeleton,
  useAvatarUpload,
  useProfile,
  useUpdateProfile,
  type UpdateUserProfileRequest,
} from "@/modules/profile";
import { TeacherGoogleMeetCard } from "../components/TeacherGoogleMeetCard";
import styles from "./TeacherProfilePage.module.css";

export function TeacherProfilePage() {
  const user = useCurrentUser();
  const profile = useProfile();
  const update = useUpdateProfile();
  const { uploadAvatar, uploadState, previewUrl } = useAvatarUpload();
  const save = async (payload: UpdateUserProfileRequest) => {
    await update.mutateAsync(payload);
  };
  const head = (
    <>
      <BarTitle title="Hồ sơ" context="Tài khoản, hồ sơ giảng dạy và Google Meet" />
      <BarActions>
        <ButtonLink to="/teacher/change-password" icon={<KeyRound size={16} />}>
          Đổi mật khẩu
        </ButtonLink>
      </BarActions>
    </>
  );
  if (profile.isLoading)
    return (
      <SpacePage head={head}>
        <ProfileSkeleton />
      </SpacePage>
    );
  if (profile.isError || !profile.data)
    return (
      <SpacePage head={head}>
        <EmptyState
          title="Không thể tải hồ sơ"
          description={getProfileErrorMessage(profile.error)}
          action={
            <Button
              variant="primary"
              icon={<RefreshCw size={16} />}
              onClick={() => void profile.refetch()}
            >
              Thử lại
            </Button>
          }
        />
      </SpacePage>
    );
  return (
    <SpacePage head={head}>
      <div className={styles.page}>
        <div className={styles.content}>
          <ProfileInfoCard
            profile={profile.data}
            role={user?.role}
            previewUrl={previewUrl}
            uploadState={uploadState}
            onSelectAvatarFile={uploadAvatar}
            disabled={update.isPending}
            showLearningGoals={false}
          />
          <ProfileForm
            profile={profile.data}
            isSaving={update.isPending}
            saveError={update.error}
            onSave={save}
            showLearningGoals={false}
          />
        </div>
        <TeacherGoogleMeetCard />
      </div>
    </SpacePage>
  );
}
