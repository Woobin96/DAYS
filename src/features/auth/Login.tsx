import { BrandMark } from "@/components/BrandMark";
import { PublicDocuments } from "../account/Documents";
import { View, Image, Pressable } from "react-native";
import { useRouter } from "expo-router";
import brand from "@/constants/brand.json";
import { AppScreen, AppText, Row, AppDivider } from "@/components";
import { useTheme } from "@/theme";
import { light } from "@/theme/tokens";
import { configured, insecureContext } from "@/services/auth/client";
import { google, login } from "@/services/auth/actions";
import { insecureWeb, setup } from "@/services/auth/policy";
import { Form, TextAction, useRequest } from "./Form";
import { useSession } from "./Session";
export default function Login() {
  const { colors } = useTheme();
  const router = useRouter();
  const { enterPreview, state } = useSession();
  const request = useRequest();
  const { busy } = request;
  return (
    <AppScreen full>
      <View
        style={{
          maxWidth: 416,
          width: "100%",
          alignSelf: "center",
          justifyContent: "center",
          flexGrow: 1,
          gap: 16,
        }}
      >
        <View style={{ gap: 8, marginBottom: 16 }}>
          <Row style={{ gap: 8 }}>
            <BrandMark size={52} light={colors === light} />
            <AppText variant="display" style={{ letterSpacing: -1 }}>
              {brand.name}
              <AppText variant="display" style={{ color: colors.primary }}>
                .
              </AppText>
            </AppText>
          </Row>
          <AppText style={{ color: colors.muted }}>A Better Everyday</AppText>
        </View>
        <View style={{ gap: 4, marginBottom: 8 }}>
          <AppText accessibilityRole="header" variant="h2">
            로그인
          </AppText>
        </View>
        {state.notice && (
          <AppText accessibilityRole="alert" style={{ color: colors.error }}>
            {state.notice}
          </AppText>
        )}
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() =>
            void request.run(async () => {
              const params = await google();
              if (params)
                router.replace({
                  pathname: "/auth/callback",
                  params,
                });
            })
          }
          style={{
            backgroundColor: light.surface,
            borderWidth: 1,
            borderColor: light.border,
            borderRadius: 12,
            paddingHorizontal: 12,
            minHeight: 52,
            justifyContent: "center",
          }}
        >
          <Row style={{ justifyContent: "center" }}>
            <Image
              source={require("../../../assets/google.png")}
              style={{ width: 20, height: 20 }}
            />
            <AppText
              variant="large"
              style={{ color: light.text, flexShrink: 1 }}
            >
              Google로 계속하기
            </AppText>
          </Row>
        </Pressable>
        <Row>
          <View style={{ flex: 1 }}>
            <AppDivider />
          </View>
          <AppText variant="caption" style={{ color: colors.muted }}>
            또는
          </AppText>
          <View style={{ flex: 1 }}>
            <AppDivider />
          </View>
        </Row>
        <Form kind="login" label="로그인" submit={login} request={request} />
        <Row
          style={{ flexWrap: "wrap", justifyContent: "space-between", gap: 4 }}
        >
          <TextAction
            muted
            label="비밀번호를 잊으셨나요?"
            onPress={busy ? undefined : () => router.push("/forgot-password")}
          />
          <TextAction
            label="회원가입"
            onPress={busy ? undefined : () => router.push("/signup")}
          />
        </Row>
        <PublicDocuments />
        {!configured && (
          <AppText
            variant="caption"
            style={{ textAlign: "center", color: colors.muted }}
          >
            {insecureContext
              ? insecureWeb
              : __DEV__
                ? setup
                : "현재 로그인 서비스를 준비하고 있습니다."}
          </AppText>
        )}
        {__DEV__ && !configured && (
          <TextAction
            label="Preview Mode 시작"
            onPress={busy ? undefined : enterPreview}
          />
        )}
      </View>
    </AppScreen>
  );
}
