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
} as const;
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
