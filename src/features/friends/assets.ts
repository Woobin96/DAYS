import type { FriendId } from "@/services/friends/registry";
export const sprites = {
  momo: {
    static: require("../../../assets/friends/momo.png"),
    sheet: require("../../../assets/friends/momo-frames.png"),
  },
  dubu: {
    static: require("../../../assets/friends/dubu.png"),
    sheet: require("../../../assets/friends/dubu-frames.png"),
  },
  bini: {
    static: require("../../../assets/friends/bini.png"),
    sheet: require("../../../assets/friends/bini-frames.png"),
  },
  bam: {
    static: require("../../../assets/friends/bam.png"),
    sheet: require("../../../assets/friends/bam-frames.png"),
  },
  pipi: {
    static: require("../../../assets/friends/pipi.png"),
    sheet: require("../../../assets/friends/pipi-frames.png"),
  },
  peng: {
    static: require("../../../assets/friends/peng.png"),
    sheet: require("../../../assets/friends/peng-frames.png"),
  },
  foxy: {
    static: require("../../../assets/friends/foxy.png"),
    sheet: require("../../../assets/friends/foxy-frames.png"),
  },
  mung: {
    static: require("../../../assets/friends/mung.png"),
    sheet: require("../../../assets/friends/mung-frames.png"),
  },
  bit: {
    static: require("../../../assets/friends/bit.png"),
    sheet: require("../../../assets/friends/bit-frames.png"),
  },
  phoenix: {
    static: require("../../../assets/friends/phoenix.png"),
    sheet: require("../../../assets/friends/phoenix-frames.png"),
  },
  draco: {
    static: require("../../../assets/friends/draco.png"),
    sheet: require("../../../assets/friends/draco-frames.png"),
  },
  ghosty: {
    static: require("../../../assets/friends/ghosty.png"),
    sheet: require("../../../assets/friends/ghosty-frames.png"),
  },
} satisfies Record<FriendId, { static: number; sheet: number }>;
export const masks = {
  phoenix: require("../../../assets/friends/phoenix-locked.png"),
  draco: require("../../../assets/friends/draco-locked.png"),
  ghosty: require("../../../assets/friends/ghosty-locked.png"),
};
