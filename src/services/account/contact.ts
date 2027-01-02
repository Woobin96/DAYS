export const supportEmail = "hmy1219@naver.com";

export function mailto(version: string, device?: { os: string; model: string }) {
  const subject = device ? "[DAYS] 오류 신고" : "[DAYS] 서비스 문의";
  const lines = device
    ? [
        `앱 버전: ${version}`,
        `OS 및 OS 버전: ${device.os}`,
        `기기 모델: ${device.model}`,
        "",
        "발생 화면:",
        "발생 현상:",
        "재현 절차:",
        "기대 결과:",
        "추가 참고 사항:",
      ]
    : ["문의 유형:", "문의 내용:", "", `앱 버전: ${version}`];
  return `mailto:${supportEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\r\n"))}`;
}
