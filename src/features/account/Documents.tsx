import {AppModal} from "@/components/Motion";
import { useState } from "react";
import { View } from "react-native";
import { TextAction } from "../auth/Form";
import {
  AppText,
  AppButton,
  AppScreen,
  Row,
  AppIconButton,
} from "@/components";
import { useSession } from "../auth/Session";
import { useRequest } from "../auth/Form";
import { Group, Item, Hint } from "./Parts";
import { markRead } from "@/services/account/repository";
import legal from "@/services/account/legal.json";
import packages from "@/services/account/licenses.json";
export function Document({ kind }: { kind: keyof typeof legal }) {
  const { state } = useSession();
  const doc = legal[kind];
  const [saved, done] = useState(false);
  const { busy, error, run } = useRequest();
  return (
    <>
      <Hint>
        법률 검토 전 초안 · {doc.version}
        {"\n"}시행일 미정
      </Hint>
      {doc.sections.map(([title, body], i) => (
        <View key={title} style={{ gap: 8 }}>
          <AppText variant="large">
            {i + 1}. {title}
          </AppText>
          <AppText selectable style={{ lineHeight: 23 }}>
            {body}
          </AppText>
        </View>
      ))}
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
                    await markRead(state.account!.id, kind, doc.version);
                    done(true);
                  })
          }
        />
      )}
      {error && (
        <Hint error>
          기록하지 못했습니다. 연결과 서버 설정을 확인하고 다시 시도해 주세요.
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
  const [kind, set] = useState<keyof typeof legal>();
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
          <AppScreen full>
            <Row>
              <AppIconButton
                icon="arrow-left"
                label="로그인으로 돌아가기"
                onPress={close}
              />
              <AppText variant="h2" style={{ flex: 1 }}>
                {legal[kind].title}
              </AppText>
            </Row>
            <Document kind={kind} />
          </AppScreen>
        </AppModal>
      )}
    </Row>
  );
}
