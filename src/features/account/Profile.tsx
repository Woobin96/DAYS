import { useDaysToast } from "@/components/DaysToast";
import { useState, useEffect } from "react";
import { Platform, View } from "react-native";
import { AppButton, AppText, AppTextInput, Row } from "@/components";
import { useSession } from "../auth/Session";
import { TextAction, useRequest } from "../auth/Form";
import { changeEmail, editProfile } from "@/services/account/repository";
import { pickPhoto } from "@/services/dday/images";
import { Avatar, Hint } from "./Parts";

async function thumbnail() {
  const photo = await pickPhoto(240);
  if (!photo) return;
  if (Platform.OS !== "web") {
    const { deleteAsync } = await import("expo-file-system/legacy");
    await deleteAsync(photo.uri, { idempotent: true });
  }
  let raw = "";
  for (const n of new Uint8Array(photo.bytes)) raw += String.fromCharCode(n);
  if (raw.length > 120000) throw Error("image");
  return "data:image/jpeg;base64," + btoa(raw);
}
export function Profile() {
  const toast = useDaysToast();
  const { state, drafts, updateProfile } = useSession(),
    account = state.account!;
  const { busy, error, run } = useRequest();
  const [value, render] = useState(
    () =>
      (drafts.get("myProfile") as {
        nickname: string;
        avatar: string | null;
        job?: Promise<string | undefined>;
      }) ?? { nickname: account.nickname, avatar: account.avatar_url },
  );
  const [email, type] = useState(""),
    [notice, tell] = useState("");
  const [problem, warn] = useState(false);
  function patch(part: Partial<typeof value>) {
    const next = { ...value, ...part };
    drafts.set("myProfile", next);
    render(next);
    tell("");
    warn(false);
  }
  useEffect(() => {
    const job = value.job;
    if (!job) return;
    let live = true;
    job.then(
      (uri) => {
        if (live) patch({ job: undefined, avatar: uri ?? value.avatar });
      },
      () => {
        if (live) {
          patch({ job: undefined });
          warn(true);
        }
      },
    );
    return () => {
      live = false;
    };
  }, [value.job]);
  function pick() {
    const job = thumbnail();
    void job.catch(() => {});
    patch({ job });
  }
  const locked = busy || !!value.job;
  return (
    <>
      <View style={{ alignItems: "center", gap: 8 }}>
        <Avatar uri={value.avatar} name={value.nickname} size={96} />
        <Row style={{ flexWrap: "wrap", justifyContent: "center" }}>
          <TextAction label="사진 변경" onPress={locked ? undefined : pick} />
          {value.avatar && (
            <TextAction
              muted
              label="사진 지우기"
              onPress={locked ? undefined : () => patch({ avatar: null })}
            />
          )}
        </Row>
      </View>
      {problem && (
        <Hint error>
          사진을 열지 못했어요. 사진 접근 권한과 파일 크기를 확인해 주세요.
        </Hint>
      )}
      <View style={{ gap: 8 }}>
        <AppText variant="large">DAYS 닉네임</AppText>
        <AppTextInput
          accessibilityLabel="닉네임"
          editable={!locked}
          maxLength={50}
          value={value.nickname}
          onChangeText={(nickname) => patch({ nickname })}
        />
        <Hint>DAYS에서 사용하는 이름과 사진만 바뀝니다.</Hint>
        <AppButton
          label="프로필 저장"
          onPress={
            locked || !value.nickname.trim()
              ? undefined
              : () =>
                  void run(async () => {
                    tell("");
                    const profile = await editProfile(
                      account.id,
                      value.nickname,
                      value.avatar,
                    ).catch((error) => {
                      toast.error("프로필을 저장하지 못했습니다.");
                      throw error;
                    });
                    updateProfile(account.id, profile);
                    drafts.delete("myProfile");
                    toast.success("프로필이 저장되었습니다.");
                  })
          }
        />
      </View>
      {!!(error || notice) && (
        <Hint error={!!error}>
          {error
            ? "처리하지 못했어요. 연결과 입력값을 확인하고 다시 시도해 주세요."
            : notice}
        </Hint>
      )}
      <View style={{ gap: 10 }}>
        <AppText variant="large">{account.provider} 로그인</AppText>
        <AppText>{account.email}</AppText>
        {account.provider === "Google" ? (
          <Hint>
            연결된 이메일은 Google 계정에서 관리합니다. Google Calendar 권한은
            별개입니다.
          </Hint>
        ) : (
          <>
            <Hint>
              현재 주소와 새 주소로 받은 확인 메일의 안내를 따라 주세요. 인증을
              마친 후 계정 정보가 바뀝니다.
            </Hint>
            <AppTextInput
              accessibilityLabel="새 이메일"
              placeholder="새 이메일"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={type}
            />
            <AppButton
              label="이메일 변경 요청"
              onPress={
                locked ||
                email.trim() === account.email ||
                !/^\S+@\S+\.\S+$/.test(email.trim())
                  ? undefined
                  : () =>
                      void run(async () => {
                        tell("");
                        await changeEmail(account.id, email);
                        type("");
                        tell(
                          "확인 메일을 확인해 주세요. 인증 전에는 변경이 완료되지 않습니다.",
                        );
                      })
              }
            />
          </>
        )}
      </View>
    </>
  );
}
