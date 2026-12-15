import brand from "@/constants/brand.json";
export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}) {
  if (!path.includes("auth/callback") && !path.includes("auth/recovery"))
    return path;
  for (const route of ["auth/callback", "auth/recovery"]) {
    if (path.split("?")[0] === brand.scheme + "://" + route)
      return "/" + path.slice(brand.scheme.length + 3);
  }
  return "/login";
}
