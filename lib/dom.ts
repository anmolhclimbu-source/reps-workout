export function setDocumentTitle(title: string): void {
  if (typeof document === "undefined") return;
  document.title = title;
}
