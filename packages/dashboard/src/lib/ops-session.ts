export function hasOpsSession(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(
    localStorage.getItem("ops_token") || localStorage.getItem("token"),
  );
}

export function clearOpsSession(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem("ops_token");
  localStorage.removeItem("token");
}