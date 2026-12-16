import { readFileSync, writeFileSync, readdirSync } from "node:fs";
const read = (file) => readFileSync(file, "utf8");
const packages = Object.keys(JSON.parse(read("package.json")).dependencies);
const entries = packages.map((name) => {
  const dir = "node_modules/" + name + "/";
  const { version, license } = JSON.parse(read(dir + "package.json"));
  const file = readdirSync(dir).find((f) => /^licen[cs]e(\.txt)?$/i.test(f));
  const text = file
    ? read(dir + file)
    : name === "expo-router"
      ? read("node_modules/expo/LICENSE")
      : null;
  if (!text) throw Error("Missing license for " + name);
  return { name, version, license, text: text.trim() };
});
entries.push({
  name: "Pretendard",
  version: "",
  license: "OFL-1.1",
  text: read("assets/LICENSE.txt").trim(),
});
writeFileSync(
  "src/services/account/licenses.json",
  JSON.stringify(entries, null, 2) + "\n",
);
