export const friends = {
  momo: ["모모", "고양이", "느긋한 자유주의자", "#E99A55"],
  dubu: ["두부", "강아지", "활발한 긍정주의자", "#C89A70"],
  bini: ["비니", "토끼", "부지런한 계획형", "#E9B8D1"],
  bam: ["밤이", "곰", "든든한 현실주의자", "#A97853"],
  pipi: ["삐삐", "병아리", "호기심 많은 탐험가", "#F5CE4E"],
  peng: ["펭이", "펭귄", "차분한 완벽주의자", "#596B88"],
  foxy: ["폭시", "여우", "영리한 전략가", "#E87A40"],
  mung: ["뭉이", "슬라임", "말랑한 낙천주의자", "#8FCDA6"],
  bit: ["비트", "로봇", "정확한 일정 관리자", "#91A9C6"],
  phoenix: ["피닉스", "아기 불사조", "다시 일어나는 긍정주의자", "#EE8750"],
  draco: ["드라코", "아기 드래곤", "꾸준히 성장하는 모험가", "#80BCA0"],
  ghosty: ["고스티", "꼬마 유령", "자유롭고 신비로운 낙천주의자", "#E5DFF7"],
} as const;
export const secrets = {
  phoenix: {
    threshold: 10,
    rarity: "RARE",
    message: "실패해도 다시 시작할 수 있어!",
  },
  draco: {
    threshold: 30,
    rarity: "EPIC",
    message: "작은 목표부터 하나씩 정복하자!",
  },
  ghosty: {
    threshold: 50,
    rarity: "LEGENDARY",
    message: "미루고 싶은 마음은 내가 데려갈게!",
  },
} as const;
export type SecretId = keyof typeof secrets;
export const secretIds = Object.keys(secrets) as SecretId[];
export function secret(id: string): id is SecretId {
  return Object.hasOwn(secrets, id);
}
export type FriendId = keyof typeof friends;
export const ids = Object.keys(friends) as FriendId[];
export const poses = [
  "IDLE",
  "MORNING",
  "BUSY",
  "UPCOMING",
  "HAPPY",
  "COMPLETE",
  "DDAY",
  "SLEEP",
  "EMPTY",
  "LOADING",
  "OFFLINE",
  "ERROR",
] as const;
export type Pose = (typeof poses)[number];
