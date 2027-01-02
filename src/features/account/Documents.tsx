import { AppModal } from "@/components/Motion";
import { useState } from "react";
import { View } from "react-native";
import { TextAction, useRequest } from "../auth/Form";
import {
  AppText,
  AppButton,
  AppScreen,
  Row,
  AppIconButton,
} from "@/components";
import { useSession } from "../auth/Session";
import { Group, Item, Hint } from "./Parts";
import { markRead } from "@/services/account/repository";
import { supportEmail } from "@/services/account/contact";
import { openGooglePolicy } from "@/services/account/support";
import {
  documents,
  effective,
  googlePolicy,
  version,
} from "@/services/account/documents";
import packages from "@/services/account/licenses.json";
type Kind = "privacy" | "terms";
export function Document({ kind }: { kind: Kind }) {
  const { state } = useSession();
  const [linkFailed, setLinkFailed] = useState(false);
  const doc = documents[kind];
  const [saved, done] = useState(false);
  const { busy, error, run } = useRequest();
  return (
    <>
      <Hint>
        시행일 · {effective}
        {"\n"}문서 버전 · {version}
      </Hint>
      {doc.sections.map(([title, body], i) => (
        <View key={title} style={{ gap: 8 }}>
          <AppText variant="h3" accessibilityRole="header">
            {kind === "terms" ? `제${i + 1}조` : `${i + 1}.`} {title}
          </AppText>
          <AppText selectable style={{ lineHeight: 25 }}>
            {body}
          </AppText>
          {body.includes("Limited Use") && (
            linkFailed ? (
              <AppText selectable>{googlePolicy}</AppText>
            ) : (
              <TextAction
                label="Google API 서비스 사용자 데이터 정책"
                onPress={() => void openGooglePolicy().catch(() => setLinkFailed(true))}
              />
            )
          )}
        </View>
      ))}
      <AppText selectable>개발자 문의 · {supportEmail}</AppText>
      {state.account && (
        <Hint>
          읽음 기록은 선택 사항입니다. 동의 효력이 없으며 기록하지 않아도
          서비스를 이용할 수 있습니다.
        </Hint>
      )}
      {state.account && (
        <AppButton
          label={saved ? "읽음으로 기록했어요" : "읽음 기록 남기기"}
          onPress={
            busy || saved
              ? undefined
              : () =>
                  void run(async () => {
                    await markRead(state.account!.id, kind, version);
                    done(true);
                  })
          }
        />
      )}
      {!!error && (
        <Hint error>
          읽음 기록을 저장하지 못했어요. 문서는 계속 읽을 수 있어요.
        </Hint>
      )}
    </>
  );
}
export function Licenses() {
  const [selected, choose] = useState<number>();
  return (
    <Group title="직접 사용하는 라이브러리와 글꼴">
      {packages.map((p, i) => (
        <View key={p.name}>
          <Item
            label={p.name + " " + p.version}
            value={p.license}
            onPress={() => choose(i === selected ? undefined : i)}
          />
          {selected === i && (
            <AppText selectable variant="caption" style={{ paddingBottom: 16 }}>
              {p.text}
            </AppText>
          )}
        </View>
      ))}
    </Group>
  );
}
export function PublicDocuments() {
  const [kind, set] = useState<Kind>();
  const close = () => set(undefined);
  return (
    <Row style={{ justifyContent: "center", flexWrap: "wrap", gap: 8 }}>
      <TextAction muted label="서비스 이용약관" onPress={() => set("terms")} />
      <TextAction
        muted
        label="개인정보 처리방침"
        onPress={() => set("privacy")}
      />
      {kind && (
        <AppModal visible onRequestClose={close}>
          <AppScreen
            full
            header={
              <Row>
                <AppIconButton
                  icon="arrow-left"
                  label="로그인으로 돌아가기"
                  onPress={close}
                />
                <AppText variant="h2" accessibilityRole="header" style={{ flex: 1 }}>
                  {documents[kind].title}
                </AppText>
              </Row>
            }
          >
            <Document kind={kind} />
          </AppScreen>
        </AppModal>
      )}
    </Row>
  );
}
