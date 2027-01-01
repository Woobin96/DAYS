import { useRef, useState, type ReactNode } from "react";
import { View, Pressable } from "react-native";
import { useRouter } from "expo-router";
import {
  AppButton,
  AppText,
  AppTextInput,
  AppIconButton,
  AppScreen,
  Row,
  ErrorState,
} from "@/components";
import { useTheme } from "@/theme";
import {
  message,
  validate,
  type Fields,
  type FormKind,
} from "@/services/auth/policy";
export function AuthScreen({
  title,
  subtitle,
  children,
  back = true,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  back?: boolean;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <AppScreen full>
      <View
        style={{
          maxWidth: 416,
          width: "100%",
          alignSelf: "center",
          flexGrow: 1,
          justifyContent: "center",
          gap: 16,
        }}
      >
        {back && (
          <View style={{ alignSelf: "flex-start", marginLeft: -12 }}>
            <AppIconButton
              icon="arrow-left"
              label="로그인 화면으로"
              onPress={() => router.replace("/login")}
            />
          </View>
        )}
        <View style={{ gap: 8 }}>
          <AppText variant="h1" accessibilityRole="header">
            {title}
          </AppText>
          {subtitle && (
            <AppText style={{ color: colors.muted }}>{subtitle}</AppText>
          )}
        </View>
        {children}
      </View>
    </AppScreen>
  );
}
export function TextAction({
  label,
  onPress,
  muted = false,
}: {
  label: string;
  onPress?: () => void;
  muted?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={!onPress}
      onPress={onPress}
      style={{ minHeight: 48, alignItems: "center", justifyContent: "center" }}
    >
      <AppText
        style={{
          color: muted || !onPress ? colors.muted : colors.primary,
          textAlign: "center",
        }}
      >
        {label}
      </AppText>
    </Pressable>
  );
}
export function useRequest() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(operation: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await operation();
    } catch (e) {
      setError(message(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { busy, error, run };
}
const labels = {
  nickname: "닉네임",
  email: "이메일",
  password: "비밀번호",
  confirm: "비밀번호 확인",
};
const order: Record<FormKind, (keyof Fields)[]> = {
  signup: ["nickname", "email", "password", "confirm"],
  login: ["email", "password"],
  forgot: ["email"],
  reset: ["password", "confirm"],
};
export function Form({
  kind,
  label,
  submit,
  request = undefined,
}: {
  kind: FormKind;
  label: string;
  submit: (values: Fields) => Promise<void>;
  request?: ReturnType<typeof useRequest>;
}) {
  const { colors } = useTheme();
  const local = useRequest();
  const { busy, error, run } = request ?? local;
  const [focused, focus] = useState<string>();
  const [fields, set] = useState<Fields>({
    nickname: "",
    email: "",
    password: "",
    confirm: "",
  });
  const [errors, show] = useState<Partial<Fields>>({});
  const [visible, reveal] = useState<Partial<Record<keyof Fields, boolean>>>(
    {},
  );
  function send() {
    const problems = validate(kind, fields);
    show(problems);
    if (!Object.keys(problems).length) void run(() => submit(fields));
  }
  return (
    <View style={{ gap: 16 }}>
      {order[kind].map((field) => {
        const secret = field === "password" || field === "confirm";
        const title =
          kind === "reset" && field === "password"
            ? "새 비밀번호"
            : labels[field];
        return (
          <View key={field} style={{ gap: 4 }}>
            <AppText>{title}</AppText>
            <Row
              style={{
                borderWidth: 1,
                borderRadius: 12,
                borderColor: errors[field]
                  ? colors.error
                  : focused === field
                    ? colors.primary
                    : colors.border,
                backgroundColor: colors.surface,
                gap: 0,
              }}
            >
              <AppTextInput
                onFocus={() => focus(field)}
                onBlur={() => focus(undefined)}
                editable={!busy}
                accessibilityLabel={title}
                style={{ flex: 1, minWidth: 0, borderColor: "transparent" }}
                autoCorrect={false}
                autoCapitalize="none"
                keyboardType={field === "email" ? "email-address" : "default"}
                autoComplete={
                  field === "email"
                    ? "email"
                    : field === "nickname"
                      ? "nickname"
                      : kind === "login"
                        ? "current-password"
                        : "new-password"
                }
                secureTextEntry={secret && !visible[field]}
                maxLength={field === "nickname" ? 50 : undefined}
                placeholder={
                  field === "email"
                    ? "name@example.com"
                    : secret && kind !== "login" && field === "password"
                      ? "8자 이상"
                      : title + " 입력"
                }
                value={fields[field]}
                onChangeText={(v) => {
                  set({ ...fields, [field]: v });
                  show({ ...errors, [field]: undefined });
                }}
                onSubmitEditing={
                  field === order[kind].at(-1) ? send : undefined
                }
              />
              {secret && (
                <AppIconButton
                  icon={visible[field] ? "eye-off" : "eye"}
                  label={title + (visible[field] ? " 숨기기" : " 표시")}
                  onPress={() =>
                    reveal({ ...visible, [field]: !visible[field] })
                  }
                />
              )}
            </Row>
            {errors[field] && <ErrorState message={errors[field]} />}
          </View>
        );
      })}
      {!!error && <ErrorState message={error} />}
      <AppButton
        label={busy ? "처리 중…" : label}
        onPress={busy ? undefined : send}
      />
    </View>
  );
}
