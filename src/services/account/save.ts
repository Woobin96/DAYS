import type { Format } from "./export";
export async function saveFile(text: string, format: Format, _owner: string) {
  const url = URL.createObjectURL(
    new Blob([text], {
      type:
        (format === "json" ? "application/json" : "text/csv") +
        ";charset=utf-8",
    }),
  );
  const link = document.createElement("a");
  link.download =
    "DAYS-" + new Date().toISOString().slice(0, 10) + "." + format;
  link.href = url;
  document.body.appendChild(link);
  try {
    link.click();
    return true;
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}
